ARG BUN_IMAGE=oven/bun:1.4-debian
ARG NGINX_IMAGE=nginx:1.31-alpine
FROM ${BUN_IMAGE} AS web
WORKDIR /app
COPY package.json bun.lock tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages
ARG BUN_REGISTRY=https://registry.npmjs.org
ARG BUN_INSTALL_FLAGS=
RUN --mount=type=cache,id=open-manga-bun-cache,target=/root/.bun/install/cache,sharing=locked \
    printf 'registry=%s\n' "$BUN_REGISTRY" > .npmrc \
 && bun install --frozen-lockfile --ignore-scripts --registry "$BUN_REGISTRY" \
    --cache-dir /root/.bun/install/cache ${BUN_INSTALL_FLAGS}
# The web bundle bakes in its own build stamp (vite.config.ts); the commit comes in the same way as the app image's.
ARG GIT_SHA=""
RUN cd apps/web && bun run build

FROM ${NGINX_IMAGE}
COPY deploy/nginx/nginx.conf /etc/nginx/nginx.conf
# Templates: the image's entrypoint writes conf.d/default.conf and conf.d/openmanga.inc from them at start, filling in
# only ASSET_CSP_ORIGIN (the bucket origin S3 downloads redirect to, added to the app's CSP; empty for local storage).
ENV NGINX_ENVSUBST_FILTER=^ASSET_CSP_ORIGIN$ ASSET_CSP_ORIGIN=""
COPY deploy/nginx/default.conf /etc/nginx/templates/default.conf.template
COPY deploy/nginx/openmanga.inc /etc/nginx/templates/openmanga.inc.template
COPY --from=web /app/apps/web/dist /usr/share/nginx/html/app
