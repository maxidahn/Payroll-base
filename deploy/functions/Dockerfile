# Funciones de servidor de una instalación (las mismas de supabase/functions).
FROM supabase/edge-runtime:v1.79.2

COPY supabase/functions /home/deno/functions
COPY supabase/config.toml /home/deno/functions/config.toml
COPY deploy/functions/main /home/deno/functions/main

# FUNCIONES_IP: "::" escucha en la red privada del proyecto (IPv4 e IPv6); en una máquina sin IPv6 se pone 0.0.0.0.
ENV FUNCIONES_IP=::
EXPOSE 9000
ENTRYPOINT ["/bin/sh", "-c", "exec edge-runtime start --ip \"$FUNCIONES_IP\" --port 9000 --user-worker-request-idle-timeout 150000 --main-service /home/deno/functions/main"]
