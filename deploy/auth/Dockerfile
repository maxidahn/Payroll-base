# Inicio de sesión de una instalación (usuarios, contraseñas, correos de acceso).
# Variables que pone cada instalación: GOTRUE_DB_DATABASE_URL, GOTRUE_JWT_SECRET,
# API_EXTERNAL_URL (dirección pública + /auth/v1) y GOTRUE_SITE_URL (dirección pública).
FROM supabase/gotrue:v2.199.0

ENV GOTRUE_API_HOST=:: \
    GOTRUE_API_PORT=9999 \
    GOTRUE_DB_DRIVER=postgres \
    GOTRUE_DB_MAX_POOL_SIZE=10 \
    GOTRUE_DB_MAX_IDLE_POOL_SIZE=10 \
    GOTRUE_DISABLE_SIGNUP=true \
    GOTRUE_JWT_ADMIN_ROLES=service_role \
    GOTRUE_JWT_AUD=authenticated \
    GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
    GOTRUE_JWT_EXP=3600 \
    GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
    GOTRUE_MAILER_AUTOCONFIRM=true \
    GOTRUE_MAILER_OTP_EXP=86400 \
    GOTRUE_MAILER_URLPATHS_INVITE=/auth/v1/verify \
    GOTRUE_MAILER_URLPATHS_CONFIRMATION=/auth/v1/verify \
    GOTRUE_MAILER_URLPATHS_RECOVERY=/auth/v1/verify \
    GOTRUE_MAILER_URLPATHS_EMAIL_CHANGE=/auth/v1/verify
EXPOSE 9999
