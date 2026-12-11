# Archivos de una instalación (recibos, identificaciones, comprobantes). Se guardan en el
# volumen montado en /var/lib/storage; los permisos siguen en la base (storage.objects).
# Variables que pone cada instalación: ANON_KEY, SERVICE_KEY, AUTH_JWT_SECRET, DATABASE_URL
# y STORAGE_PUBLIC_URL (dirección pública).
FROM supabase/storage-api:v1.98.7

ENV SERVER_HOST=:: \
    SERVER_PORT=5000 \
    REQUEST_ALLOW_X_FORWARDED_PATH=true \
    FILE_SIZE_LIMIT=52428800 \
    UPLOAD_SIGNED_URL_EXPIRATION_TIME=7200 \
    STORAGE_BACKEND=file \
    GLOBAL_S3_BUCKET=archivos \
    FILE_STORAGE_BACKEND_PATH=/var/lib/storage \
    TENANT_ID=instalacion \
    REGION=local \
    ENABLE_IMAGE_TRANSFORMATION=false
EXPOSE 5000
