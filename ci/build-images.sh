#!/usr/bin/env bash
# Builds (and optionally pushes) every image listed in ci/images.txt, without Jenkins.
#
#   IMAGE_TAG=dev bash ci/build-images.sh                    # local images soc-*:dev
#   IMAGE_PREFIX=myuser/ IMAGE_TAG=dev PUSH=true bash ci/build-images.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE_PREFIX="${IMAGE_PREFIX:-}"
IMAGE_TAG="${IMAGE_TAG:-latest}"
PUSH="${PUSH:-false}"

grep -Ev '^\s*(#|$)' "$ROOT/ci/images.txt" | while read -r dir name; do
  image="${IMAGE_PREFIX}soc-${name}:${IMAGE_TAG}"
  echo "==> $image  ($dir)"
  docker build -t "$image" "$ROOT/$dir"
  if [[ "$PUSH" == "true" ]]; then docker push "$image"; fi
done
