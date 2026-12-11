# API de datos de una instalación. Cada consulta corre con el rol de quien la hace,
# así que las reglas de acceso de la base (RLS) siguen mandando.
# Variables que pone cada instalación: PGRST_DB_URI y PGRST_JWT_SECRET.
FROM postgrest/postgrest:v14.18

ENV PGRST_SERVER_HOST=* \
    PGRST_SERVER_PORT=3000 \
    PGRST_DB_SCHEMAS=public,storage,graphql_public \
    PGRST_DB_EXTRA_SEARCH_PATH=public \
    PGRST_DB_MAX_ROWS=1000 \
    PGRST_DB_ANON_ROLE=anon \
    PGRST_APP_SETTINGS_JWT_EXP=3600
EXPOSE 3000
