#!/usr/bin/env bash
# Deploys the whole platform to the current kubectl context.
#
#   IMAGE_TAG=42-abc1234 IMAGE_PREFIX=myuser/ bash k8s/deploy.sh
#
# Environment:
#   NAMESPACE                (default soc-healthcare)
#   IMAGE_PREFIX             registry prefix ending in "/", empty = local images (default empty)
#   IMAGE_TAG                image tag built by the pipeline (default latest)
#   KEYCLOAK_ADMIN_PASSWORD  Keycloak admin password (default admin, as in docker-compose)
#   ROLLOUT_TIMEOUT          per deployment (default 300s)
#   ROLLBACK_ON_FAILURE      undo the rollout if a deployment does not become ready (default true)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NAMESPACE="${NAMESPACE:-soc-healthcare}"
IMAGE_PREFIX="${IMAGE_PREFIX:-}"
IMAGE_TAG="${IMAGE_TAG:-latest}"
ROLLOUT_TIMEOUT="${ROLLOUT_TIMEOUT:-300s}"
ROLLBACK_ON_FAILURE="${ROLLBACK_ON_FAILURE:-true}"

# Start order: infrastructure first, gateway and frontend last
INFRA=(config-server eureka-server keycloak)
APPS=(soap-service portail-rest graphql telemetrie orchestrateur gateway frontend)

k() { kubectl -n "$NAMESPACE" "$@"; }
apply_generated() { "$@" --dry-run=client -o yaml | kubectl apply -f -; }
hash_of() { cat "$@" | sha256sum | cut -c1-16; }

echo "==> Context: $(kubectl config current-context)  namespace: $NAMESPACE  images: ${IMAGE_PREFIX}soc-*:${IMAGE_TAG}"

apply_generated kubectl create namespace "$NAMESPACE"

# Config Server files and Keycloak realm come straight from the repository
apply_generated k create configmap config-repo --from-file="$ROOT/config-repo"
apply_generated k create configmap keycloak-realm --from-file="$ROOT/keycloak/realm-healthcare.json"
apply_generated k create secret generic keycloak-admin \
  --from-literal=username=admin \
  --from-literal=password="${KEYCLOAK_ADMIN_PASSWORD:-admin}"

CONFIG_HASH="$(hash_of "$ROOT"/config-repo/*)"
REALM_HASH="$(hash_of "$ROOT/keycloak/realm-healthcare.json")"

render() {
  sed -e "s|__IMAGE_PREFIX__|${IMAGE_PREFIX}|g" \
      -e "s|__IMAGE_TAG__|${IMAGE_TAG}|g" \
      -e "s|__CONFIG_HASH__|${CONFIG_HASH}|g" \
      -e "s|__REALM_HASH__|${REALM_HASH}|g" "$1"
}

{ render "$ROOT/k8s/infra.yaml"; echo "---"; render "$ROOT/k8s/apps.yaml"; } | k apply -f -

echo "==> Waiting for rollouts"
failed=()
for d in "${INFRA[@]}" "${APPS[@]}"; do
  k rollout status "deployment/$d" --timeout="$ROLLOUT_TIMEOUT" || failed+=("$d")
done

if ((${#failed[@]})); then
  echo "!! Not ready: ${failed[*]}"
  for d in "${failed[@]}"; do
    echo "---- $d"
    k get pods -l "app=$d" -o wide || true
    k logs "deployment/$d" --all-containers --tail=60 || true
  done
  if [[ "$ROLLBACK_ON_FAILURE" == "true" ]]; then
    for d in "${failed[@]}"; do
      echo "==> Rolling back $d"
      k rollout undo "deployment/$d" || echo "   (no previous revision for $d)"
    done
  fi
  exit 1
fi

echo "==> Deployed. Pods:"
k get pods -o wide
echo
echo "Frontend:       http://localhost:30000"
echo "gRPC sensors:   localhost:30051"
echo "Gateway:        kubectl -n $NAMESPACE port-forward svc/gateway 8080:8080"
echo "Eureka:         kubectl -n $NAMESPACE port-forward svc/eureka-server 8761:8761"
echo "Keycloak admin: kubectl -n $NAMESPACE port-forward svc/keycloak 8180:8080"
