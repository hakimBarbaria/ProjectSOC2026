# CI/CD — Jenkins + Kubernetes

Every push to `main` is tested, packaged as Docker images and deployed to Kubernetes.

```
 Checkout ─► Test ─────────────────────► Build images ─► Push images ─► Deploy ─────────► Smoke test
             ├ Spring services (mvn test    9 images in      only if        k8s/deploy.sh     gateway health,
             │  against a real config-server) parallel        IMAGE_PREFIX   waits for every   frontend, Keycloak
             ├ telemetrie-grpc (npm test)  (frontend image   is set         rollout, rolls    realm, from inside
             └ Node syntax check            = Angular build)                back on failure   the cluster
```

Images are tagged `<build number>-<commit>` (e.g. `soc-gateway:12-9d4cb30`), so every deployment
points at an exact commit and `kubectl rollout undo` goes back to the previous build.

## Files

| File | Role |
|---|---|
| `Jenkinsfile` | The pipeline |
| `ci/images.txt` | Build directory → image name (single list used by Jenkins and the scripts) |
| `ci/spring-tests.sh` | Starts config-server from `config-repo/`, runs `mvn test` on each Spring service |
| `ci/build-images.sh` | Builds/pushes all images without Jenkins |
| `k8s/infra.yaml` | config-server, eureka-server, Keycloak |
| `k8s/apps.yaml` | soap-service, portail-rest, gateway, graphql, telemetrie, orchestrateur, frontend |
| `k8s/deploy.sh` | Creates namespace, ConfigMaps (`config-repo/`, Keycloak realm), Secret, applies manifests, waits, rolls back on failure |
| `jenkins/` | Jenkins image with JDK 21, Maven, Node 22, Docker CLI, kubectl + `docker-compose.yml` to run it |

Kubernetes Service names are the same as the docker-compose service names, so
`config-repo/*-docker.properties` and `frontend/nginx.conf` work unchanged in the cluster.

## One-time setup (Docker Desktop on Windows)

### 1. Turn on Kubernetes

Docker Desktop → **Settings → Kubernetes → Enable Kubernetes**, cluster type **kubeadm**, Apply.
kubeadm uses the same Docker engine as Jenkins, so images built by Jenkins are visible to the
cluster without a registry. (With the **kind** cluster type you need a registry: see `IMAGE_PREFIX` below.)

```powershell
kubectl config use-context docker-desktop
```

```powershell
kubectl get nodes
```

### 2. Start Jenkins

```powershell
docker compose -f jenkins/docker-compose.yml up -d --build
```

Open http://localhost:8090. The unlock password:

```powershell
docker exec soc-jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

The plugins the pipeline needs are already in the image: choose **Select plugins to install → None**,
then create your admin user.

### 3. Add the credentials

**Manage Jenkins → Credentials → System → Global → Add Credentials**:

| ID | Kind | Value |
|---|---|---|
| `kubeconfig` | Secret file | `%USERPROFILE%\.kube\config` (Docker Desktop's points to `https://kubernetes.docker.internal:6443`, which the Jenkins container can reach) |
| `keycloak-admin-password` | Secret text | Password for the Keycloak `admin` user in the cluster |
| `registry-credentials` | Username with password | Only if you push to a registry (Docker Hub: your username + an access token) |

### 4. Create the job

**New Item → Pipeline** (name e.g. `soc2026`), then under **Pipeline**:

- Definition: **Pipeline script from SCM**
- SCM: **Git**, Repository URL `https://github.com/hakimBarbaria/ProjectSOC2026.git`, branch `*/main`
  (add a GitHub credential if the repository is private)
- Script Path: `Jenkinsfile`

Save, then **Build Now**. The first build also registers the parameters and the 5-minute
`pollSCM` trigger; from then on **Build with Parameters** shows:

- `IMAGE_PREFIX`: empty = local images. `myuser/` = Docker Hub, `ghcr.io/owner/` = GitHub registry.
- `DEPLOY`: untick to only test and build.

A **Multibranch Pipeline** job works too: every branch is tested and built, only `main` is deployed.

## Using the deployed platform

| What | Where |
|---|---|
| Web app | http://localhost:30000 |
| gRPC for the virtual sensors | `localhost:30051` |
| API gateway / Swagger | `kubectl -n soc-healthcare port-forward svc/gateway 8080:8080` → http://localhost:8080 |
| Eureka dashboard | `kubectl -n soc-healthcare port-forward svc/eureka-server 8761:8761` |
| Keycloak admin console | `kubectl -n soc-healthcare port-forward svc/keycloak 8180:8080` → http://localhost:8180 |

```powershell
kubectl -n soc-healthcare get pods
```

## Deploying without Jenkins

From Git Bash at the repository root:

```bash
IMAGE_TAG=dev bash ci/build-images.sh
IMAGE_TAG=dev bash k8s/deploy.sh
```

Run only the Spring tests: `bash ci/spring-tests.sh`.

## Notes

- **Configuration**: `config-repo/` becomes the `config-repo` ConfigMap. Changing a file there and
  deploying restarts config-server and the Spring services (checksum annotation).
- **Keycloak** runs in `start-dev` mode with the realm imported from `keycloak/realm-healthcare.json`
  at each start (in-memory database, as in docker-compose). The token issuer stays
  `http://localhost:8180/realms/healthcare`, which is what the gateway validates.
- **State**: telemetrie, orchestrateur and portail-rest (H2) keep data in memory: a redeploy resets it,
  and they run with 1 replica.
- **Not in the pipeline**: `healthcare_app_mobile` (Flutter). It needs a Flutter/Android build agent.
- **Disk**: each build leaves 9 tagged images on the Docker engine. Clean old ones with
  `docker image prune -a` when needed.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `ErrImagePull` / `ImagePullBackOff` with empty `IMAGE_PREFIX` | The cluster does not share Docker's images (kind, minikube, remote cluster): set `IMAGE_PREFIX` and `registry-credentials` |
| Deploy stage: `Unable to connect to the server` | The kubeconfig's server address is not reachable from the Jenkins container: use `https://kubernetes.docker.internal:6443` |
| Spring pod stuck in `Init:0/1` | It waits for config-server: `kubectl -n soc-healthcare logs deploy/config-server` |
| `permission denied ... docker.sock` | Jenkins must run as root in `jenkins/docker-compose.yml` (already set) |
