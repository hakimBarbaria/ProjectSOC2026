#!/usr/bin/env bash
# Runs the Maven tests of every Spring service against a real Config Server.
# The services import their configuration from it at startup
# (spring.config.import=configserver:...), so their @SpringBootTest needs it.
#
# Usage: ci/spring-tests.sh            (from anywhere; used by the Jenkinsfile)
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MVN=(mvn -B -ntp)
# Extra Maven flags, e.g. MAVEN_ARGS="-Dmaven.repo.local=/cache/m2"
read -r -a EXTRA <<< "${MAVEN_ARGS:-}"
PORT=8888
SERVICES=(eureka-server PatientSOA portail-rest appGateway)

# Windows (Git Bash): Java needs C:/... paths, not /c/...
native_path() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else echo "$1"; fi; }

echo "==> Building config-server"
"${MVN[@]}" "${EXTRA[@]}" -q -f "$ROOT/config-server/pom.xml" package -DskipTests || exit 1

LOG="$ROOT/config-server/target/ci-config-server.log"
echo "==> Starting config-server on :$PORT (log: $LOG)"
CONFIG_REPO="file:$(native_path "$ROOT/config-repo")/" \
  java -jar "$(native_path "$ROOT/config-server/target/config-server.jar")" --server.port=$PORT >"$LOG" 2>&1 &
CONFIG_PID=$!
trap 'kill $CONFIG_PID 2>/dev/null || true' EXIT

for _ in $(seq 1 60); do
  curl -fs "http://localhost:$PORT/actuator/health" >/dev/null 2>&1 && break
  kill -0 $CONFIG_PID 2>/dev/null || break
  sleep 2
done
if ! curl -fs "http://localhost:$PORT/actuator/health" >/dev/null 2>&1; then
  echo "config-server did not start:"; cat "$LOG"; exit 1
fi

failed=()
for svc in "${SERVICES[@]}"; do
  echo "==> Testing $svc"
  "${MVN[@]}" "${EXTRA[@]}" -f "$ROOT/$svc/pom.xml" test -DCONFIG_SERVER_URL="http://localhost:$PORT" \
    || failed+=("$svc")
done

if ((${#failed[@]})); then
  echo "FAILED: ${failed[*]}"; exit 1
fi
echo "All Spring tests passed."
