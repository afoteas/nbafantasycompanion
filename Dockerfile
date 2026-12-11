# The web bundle is platform independent, so build it once on the runner's own architecture.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine
# Public Yahoo Client ID used when YAHOO_CLIENT_ID is not set at run time (never a secret).
ARG DEFAULT_YAHOO_CLIENT_ID=""
ENV DEFAULT_YAHOO_CLIENT_ID=${DEFAULT_YAHOO_CLIENT_ID}
LABEL org.opencontainers.image.source="https://github.com/afoteas/nbafantasycompanion" \
      org.opencontainers.image.description="nbaFantasyCompanion web app (Yahoo Fantasy Basketball companion)" \
      org.opencontainers.image.licenses="UNLICENSED"
COPY gateway/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY gateway/15-gateway-env.envsh /docker-entrypoint.d/15-gateway-env.envsh
RUN chmod +x /docker-entrypoint.d/15-gateway-env.envsh
COPY --from=build /app/dist /usr/share/nginx/html
