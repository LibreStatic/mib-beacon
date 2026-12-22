FROM node:22.17.0-bookworm-slim AS build

WORKDIR /workspace

RUN npm install --global pnpm@10.33.2

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY tsconfig.base.json ./
COPY apps/server/package.json apps/server/package.json
COPY packages/app/package.json packages/app/package.json
COPY packages/appliance-client/package.json packages/appliance-client/package.json
COPY packages/control-plane/package.json packages/control-plane/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/resolver/package.json packages/resolver/package.json
COPY packages/smi/package.json packages/smi/package.json
COPY packages/transport/package.json packages/transport/package.json
COPY packages/ui/package.json packages/ui/package.json

# Neither image runs Electron, so do not let its postinstall fetch the binary.
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1
RUN pnpm install --frozen-lockfile

COPY apps/server apps/server
COPY packages packages
COPY LICENSE ./

RUN pnpm --filter @mibbeacon/server build \
  && node apps/server/collect-externals.mjs /externals

# The Debian docker.io CLI is too old for current daemons, so take the upstream static CLI.
FROM docker:29-cli AS docker-cli

FROM node:22.17.0-bookworm-slim AS runtime

ENV NODE_ENV=production \
    MIB_BEACON_SERVER_HOST=0.0.0.0 \
    MIB_BEACON_SERVER_PORT=8899 \
    MIB_BEACON_SERVER_DATA=/data

RUN apt-get update \
  && apt-get install --yes --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker

WORKDIR /app

COPY --from=build --chown=node:node /workspace/apps/server/dist ./dist
COPY --from=build /externals ./node_modules
COPY --from=build /workspace/LICENSE ./LICENSE

# GID 10001 is shared with the worker image for the private IPC sockets. The data
# directory is group-writable so both the rootless (UID 0) and rootful (UID 1000) modes work.
RUN groupadd --gid 10001 mibbeacon-ipc \
  && usermod --append --groups mibbeacon-ipc node \
  && mkdir /data /backups \
  && chown node:mibbeacon-ipc /data /backups \
  && chmod 2770 /data /backups

LABEL org.opencontainers.image.title="MIB Beacon control plane" \
      org.opencontainers.image.licenses="GPL-3.0-or-later" \
      org.opencontainers.image.source="https://github.com/FacuM/openmibcatalog_2"

USER node

EXPOSE 8899/tcp
EXPOSE 1162/udp

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.MIB_BEACON_SERVER_PORT+'/api/v1/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]

CMD ["node", "dist/server.cjs"]
