# Avisos en vivo de una instalación (solicitudes, reconocimientos, alertas de asistencia).
# Variables que pone cada instalación: DB_HOST, DB_PASSWORD, DB_ENC_KEY, API_JWT_SECRET,
# METRICS_JWT_SECRET, SECRET_KEY_BASE y PORT=4000.
FROM supabase/realtime:v2.177.1

ENV PORT=4000 \
    DB_PORT=5432 \
    DB_USER=supabase_admin \
    DB_NAME=postgres \
    DB_AFTER_CONNECT_QUERY="SET search_path TO _realtime" \
    ERL_AFLAGS="-proto_dist inet_tcp" \
    GEN_RPC_SOCKET_IP=127.0.0.1 \
    CLUSTER_STRATEGIES="" \
    RLIMIT_NOFILE=10000 \
    APP_NAME=realtime \
    SEED_SELF_HOST=true \
    RUN_JANITOR=true \
    DISABLE_HEALTHCHECK_LOGGING=true
EXPOSE 4000
