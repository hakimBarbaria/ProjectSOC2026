# Jenkins controller with every tool the Jenkinsfile needs:
# JDK 21 (builds the Java 17 services), Maven, Node 22, Docker CLI + buildx, kubectl.
FROM maven:3.9-eclipse-temurin-21 AS maven
FROM node:22-bookworm-slim AS node
FROM docker:27-cli AS docker

FROM jenkins/jenkins:lts-jdk21

USER root

# Maven
COPY --from=maven /usr/share/maven /usr/share/maven
RUN ln -s /usr/share/maven/bin/mvn /usr/local/bin/mvn

# Node.js + npm
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# Docker CLI (talks to the host engine through the mounted socket)
COPY --from=docker /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker /usr/local/libexec/docker/cli-plugins/docker-buildx /usr/local/libexec/docker/cli-plugins/docker-buildx

# kubectl (version pinned, checksum verified)
ARG KUBECTL_VERSION=v1.31.4
RUN ARCH="$(dpkg --print-architecture)" \
 && curl -fsSLo /usr/local/bin/kubectl "https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/linux/${ARCH}/kubectl" \
 && curl -fsSLo /tmp/kubectl.sha256 "https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/linux/${ARCH}/kubectl.sha256" \
 && echo "$(cat /tmp/kubectl.sha256)  /usr/local/bin/kubectl" | sha256sum -c - \
 && chmod +x /usr/local/bin/kubectl && rm /tmp/kubectl.sha256

USER jenkins

# Plugins used by the Jenkinsfile
RUN jenkins-plugin-cli --plugins \
    workflow-aggregator \
    git \
    credentials-binding \
    timestamper \
    junit \
    pipeline-stage-view \
    pipeline-graph-view
