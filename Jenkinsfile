// CI/CD for ProjectSOC2026
//   Checkout -> Test -> Build images -> Push images -> Deploy to Kubernetes -> Smoke test
//
// Agent tools: JDK 17+, Maven, Node 22, Docker CLI, kubectl (jenkins/Dockerfile has them all).
// Jenkins credentials (see docs/CI-CD.md):
//   kubeconfig               Secret file  - kubeconfig of the target cluster
//   keycloak-admin-password  Secret text  - Keycloak admin password in the cluster
//   registry-credentials     Username/password - only when IMAGE_PREFIX points to a registry

pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
    timeout(time: 60, unit: 'MINUTES')
  }

  parameters {
    string(name: 'IMAGE_PREFIX', defaultValue: '',
           description: 'Registry prefix ending in "/", e.g. "myuser/" (Docker Hub) or "ghcr.io/owner/". ' +
                        'Empty = images stay on the local Docker engine (enough for Docker Desktop Kubernetes).')
    booleanParam(name: 'DEPLOY', defaultValue: true,
                 description: 'Deploy to Kubernetes after a green build (main branch only).')
  }

  triggers {
    // A Jenkins on your PC cannot receive GitHub webhooks: check the repository every ~5 minutes
    pollSCM('H/5 * * * *')
  }

  environment {
    NAMESPACE = 'soc-healthcare'
  }

  stages {
    stage('Prepare') {
      steps {
        script {
          def commit = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim()
          env.IMAGE_TAG = "${env.BUILD_NUMBER}-${commit}"
          currentBuild.displayName = "#${env.BUILD_NUMBER} ${commit}"
        }
        sh 'java -version && mvn -v && node -v && docker version --format "Docker {{.Server.Version}}" && kubectl version --client'
      }
    }

    stage('Test') {
      parallel {
        stage('Spring services') {
          // Starts config-server from config-repo/, then runs mvn test on every Spring service
          steps { sh 'bash ci/spring-tests.sh' }
          post {
            always { junit allowEmptyResults: true, testResults: '**/target/surefire-reports/*.xml' }
          }
        }
        stage('telemetrie-grpc') {
          steps { dir('telemetrie-grpc') { sh 'npm ci && npm test' } }
        }
        stage('Node syntax check') {
          // dashboard-graphql and orchestrateur have no tests yet: at least catch syntax errors
          steps {
            sh '''
              for svc in dashboard-graphql orchestrateur; do
                find "$svc/src" -name '*.js' -print0 | xargs -0 -n1 node --check
              done
            '''
          }
        }
      }
    }

    stage('Build images') {
      // The frontend image runs the Angular production build, so this also checks the frontend compiles
      steps {
        script {
          def builds = [:]
          images().each { img ->
            builds[img.name] = { sh "docker build -t ${imageRef(img.name)} ${img.dir}" }
          }
          parallel builds
        }
      }
    }

    stage('Push images') {
      when { expression { prefix() != '' } }
      steps {
        script {
          def host = registryHost(prefix())
          withCredentials([usernamePassword(credentialsId: 'registry-credentials',
                                            usernameVariable: 'REG_USER', passwordVariable: 'REG_PASS')]) {
            sh 'echo "$REG_PASS" | docker login -u "$REG_USER" --password-stdin ' + host
          }
          try {
            images().each { img -> sh "docker push ${imageRef(img.name)}" }
          } finally {
            sh "docker logout ${host} || true"
          }
        }
      }
    }

    stage('Deploy to Kubernetes') {
      when {
        allOf {
          expression { params.DEPLOY }
          // Multibranch jobs: only main deploys. Single-branch Pipeline jobs have no BRANCH_NAME.
          expression { env.BRANCH_NAME == null || env.BRANCH_NAME == 'main' }
        }
      }
      steps {
        withCredentials([file(credentialsId: 'kubeconfig', variable: 'KUBECONFIG'),
                         string(credentialsId: 'keycloak-admin-password', variable: 'KEYCLOAK_ADMIN_PASSWORD')]) {
          withEnv(["IMAGE_PREFIX=${prefix()}"]) {
            // Rolls back any deployment that does not become ready
            sh 'bash k8s/deploy.sh'
          }
        }
      }
    }

    stage('Smoke test') {
      when {
        allOf {
          expression { params.DEPLOY }
          expression { env.BRANCH_NAME == null || env.BRANCH_NAME == 'main' }
        }
      }
      steps {
        withCredentials([file(credentialsId: 'kubeconfig', variable: 'KUBECONFIG')]) {
          // Calls the services from inside the cluster, so it works whatever the node address is
          sh '''
            kubectl -n "$NAMESPACE" run "smoke-$BUILD_NUMBER" --rm -i --restart=Never \
              --image=curlimages/curl:8.11.1 --command -- sh -c '
                set -e
                curl -fsS --retry 10 --retry-delay 3 --retry-all-errors http://gateway:8080/actuator/health; echo
                curl -fsS -o /dev/null -w "frontend %{http_code}\\n" http://frontend/
                curl -fsS -o /dev/null -w "keycloak realm %{http_code}\\n" http://frontend/realms/healthcare
              '
          '''
        }
      }
    }
  }

  post {
    success { echo "Build ${env.IMAGE_TAG} OK" }
    always  { sh 'docker image prune -f >/dev/null 2>&1 || true' }
  }
}

// ---------------------------------------------------------------- helpers

/** Directories and image names from ci/images.txt. */
def images() {
  readFile('ci/images.txt').readLines()
    .collect { it.trim() }
    .findAll { it && !it.startsWith('#') }
    .collect { line -> def parts = line.split(/\s+/); [dir: parts[0], name: parts[1]] }
}

def prefix() { (params.IMAGE_PREFIX ?: '').trim() }

def imageRef(String name) { "${prefix()}soc-${name}:${env.IMAGE_TAG}" }

/** "ghcr.io/owner/" -> "ghcr.io"; "myuser/" -> "" (Docker Hub). */
def registryHost(String p) {
  def first = p.tokenize('/')[0]
  return (first.contains('.') || first.contains(':') || first == 'localhost') ? first : ''
}
