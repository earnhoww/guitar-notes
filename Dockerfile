FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY scripts/session-proxy.ts ./scripts/
COPY src ./src
COPY public ./public
RUN npm run build && node scripts/session-proxy.ts > session.inc

FROM nginx:alpine
COPY --from=build /app/session.inc /etc/nginx/session.inc
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
