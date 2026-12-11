# Base de datos de una instalación: Postgres con las extensiones que usa el producto
# (pg_cron, pg_net, pgmq, Vault) y los roles que esperan el inicio de sesión, la API y los archivos.
FROM supabase/postgres:17.6.1.136

# La llave de Vault vive dentro del volumen de datos: sobrevive a cada despliegue y entra en el respaldo.
COPY --chmod=755 deploy/db/pgsodium_getkey.sh /usr/lib/postgresql/bin/pgsodium_getkey.sh
COPY deploy/db/init/roles.sql    /docker-entrypoint-initdb.d/init-scripts/99-roles.sql
COPY deploy/db/init/jwt.sql      /docker-entrypoint-initdb.d/init-scripts/99-jwt.sql
COPY deploy/db/init/realtime.sql /docker-entrypoint-initdb.d/migrations/99-realtime.sql

# El volumen se monta en /var/lib/postgresql/data; los datos van en una subcarpeta porque
# la raíz de un volumen recién creado no está vacía.
ENV PGDATA=/var/lib/postgresql/data/pgdata \
    POSTGRES_HOST=/var/run/postgresql \
    POSTGRES_DB=postgres \
    PGDATABASE=postgres \
    POSTGRES_PORT=5432 \
    PGPORT=5432 \
    JWT_EXP=3600

CMD ["postgres", "-c", "config_file=/etc/postgresql/postgresql.conf", "-c", "data_directory=/var/lib/postgresql/data/pgdata", "-c", "log_min_messages=fatal"]
