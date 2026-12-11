FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine
COPY gateway/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY gateway/15-gateway-env.envsh /docker-entrypoint.d/15-gateway-env.envsh
RUN chmod +x /docker-entrypoint.d/15-gateway-env.envsh
COPY --from=build /app/dist /usr/share/nginx/html
