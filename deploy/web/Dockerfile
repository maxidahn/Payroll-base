# Pantallas + puerta de entrada de una instalación. La misma imagen sirve a cualquier cliente:
# los datos de cada instalación llegan por variables al arrancar, no al compilar.
FROM node:22-alpine AS compilar
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM caddy:2-alpine
RUN apk add --no-cache bash curl postgresql17-client
COPY --from=compilar /app/dist /srv
COPY supabase/migrations /migraciones/supabase
COPY drizzle/migrations /migraciones/drizzle
COPY deploy/web/Caddyfile /etc/caddy/Caddyfile
COPY --chmod=755 deploy/web/migrar.sh /usr/local/bin/migrar

EXPOSE 8080
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
