# syntax=docker/dockerfile:1
# Transfusion Factory: Blood SDLC harness, containerized for Docker Desktop (Windows/macOS) and Linux.

ARG NODE_IMAGE=node:24-trixie-slim
ARG BLOOD_VERSION=0.0.26

# ---------- build stage: compile blood_factory with pinned Blood ----------
FROM ${NODE_IMAGE} AS build
ARG BLOOD_VERSION
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git clang lld \
 && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL https://blood-lang.org/install.sh | sh -s -- --version "${BLOOD_VERSION}"
ENV PATH="/root/.blood/bin:${PATH}"
RUN blood --version
WORKDIR /src
COPY package.blood package.lock ./
COPY src ./src
COPY packs ./packs
COPY factory.toml ./
RUN blood build && blood check

# ---------- runtime stage ----------
FROM ${NODE_IMAGE} AS runtime
ARG CLAUDE_CODE_VERSION=latest
ARG SUPERGATEWAY_VERSION=4.5.0
ARG INSTALL_AGY=1

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git python3 coreutils bash openssh-client \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" "supergateway@${SUPERGATEWAY_VERSION}" \
 && npm cache clean --force

# Non-root user (the node image already ships uid/gid 1000 `node`).
RUN mkdir -p /app /repos /data /home/node/.claude /home/node/.gemini \
 && chown -R node:node /app /repos /data /home/node

# Antigravity CLI (agy), the default adversarial reviewer. Installed as the runtime user.
USER node
RUN if [ "${INSTALL_AGY}" = "1" ]; then \
      curl -fsSL https://antigravity.google/cli/install.sh | bash \
      && /home/node/.local/bin/agy --version; \
    fi
USER root

COPY --from=build --chown=node:node /src/blood_factory /app/blood_factory
COPY --chown=node:node packs /app/packs
COPY --chown=node:node factory.toml /app/factory.toml
COPY --chown=node:node docker /app/docker

# Repos are bind-mounted from the host (often Windows via Docker Desktop), so their
# owner differs from the container user; without this git refuses with "dubious ownership".
# A default commit identity is set because the factory commits inside story worktrees.
RUN git config --system safe.directory '*' \
 && git config --system user.name 'transfusion-factory' \
 && git config --system user.email 'factory@localhost' \
 && git config --system init.defaultBranch main \
 && chmod +x /app/docker/entrypoint.sh

ENV PATH="/app:/home/node/.local/bin:${PATH}" \
    HOME=/home/node \
    DISABLE_AUTOUPDATER=1

USER node
WORKDIR /app
VOLUME ["/data"]
EXPOSE 8765
ENTRYPOINT ["/app/docker/entrypoint.sh"]
CMD ["mcp", "--db", "/data/factory.db", "--pack", "/app/packs/default.toml", "--config", "/app/factory.toml"]
