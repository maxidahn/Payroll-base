#!/bin/bash
# Deja la base de ESTA instalación al día. Se ejecuta antes de publicar cada versión.
# Aplica en orden supabase/migrations y luego drizzle/migrations, una sola vez cada archivo,
# y anota cada uno en instalacion.migraciones. Si un archivo falla, no se anota y el despliegue se detiene.
set -euo pipefail

# Los avisos de "no existe, se omite" no son errores: fuera del registro.
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"

: "${MIGRACION_DB_URL:?Falta MIGRACION_DB_URL (conexión del rol postgres a la base de la instalación)}"
DIR="${MIGRACIONES_DIR:-/migraciones}"
ESPERA="${MIGRACION_ESPERA_SEG:-600}"

sql() { psql "$MIGRACION_DB_URL" -v ON_ERROR_STOP=1 -X -q -t -A "$@"; }

esperar() { # esperar <descripción> <comando...>
  local que="$1"; shift
  local fin=$((SECONDS + ESPERA))
  until "$@" >/dev/null 2>&1; do
    if (( SECONDS >= fin )); then echo "No respondió a tiempo: $que" >&2; exit 1; fi
    sleep 3
  done
  echo "Listo: $que"
}

esperar "base de datos" sql -c 'select 1'
# El inicio de sesión y los archivos crean sus propias tablas al arrancar; las migraciones las usan.
[[ -n "${AUTH_URL:-}" ]] && esperar "inicio de sesión" curl -fsS "http://${AUTH_URL#http://}/health"
[[ -n "${STORAGE_URL:-}" ]] && esperar "archivos" curl -fsS "http://${STORAGE_URL#http://}/status"
esperar "tablas de usuarios y archivos" sql -c 'select 1 from auth.users limit 1; select 1 from storage.buckets limit 1; select 1 from storage.objects limit 1'

sql <<'SQL'
create schema if not exists instalacion;
create table if not exists instalacion.migraciones (
  origen text not null,
  nombre text not null,
  aplicada_en timestamptz not null default now(),
  primary key (origen, nombre)
);
revoke all on schema instalacion from public, anon, authenticated;
SQL

aplicadas=0
for origen in supabase drizzle; do
  shopt -s nullglob
  for archivo in "$DIR/$origen"/*.sql; do
    nombre="$(basename "$archivo")"
    ya="$(sql -v o="$origen" -v n="$nombre" <<<"select 1 from instalacion.migraciones where origen = :'o' and nombre = :'n'")"
    [[ "$ya" == "1" ]] && continue
    echo "Aplicando $origen/$nombre"
    psql "$MIGRACION_DB_URL" -v ON_ERROR_STOP=1 -X -q --single-transaction \
      -c "select pg_advisory_xact_lock(7262026)" \
      -f "$archivo" \
      -v o="$origen" -v n="$nombre" \
      -c "insert into instalacion.migraciones (origen, nombre) values ('$origen', '$nombre')" >/dev/null
    aplicadas=$((aplicadas + 1))
  done
done
echo "Migraciones nuevas aplicadas: $aplicadas"

# Las tareas programadas llaman a las funciones con estos dos datos guardados en Vault.
if [[ -n "${URL_INTERNA:-}" && -n "${SERVICE_ROLE_KEY:-}" ]]; then
  sql -v url="$URL_INTERNA" -v clave="$SERVICE_ROLE_KEY" <<'SQL' >/dev/null
select case when exists (select 1 from vault.secrets where name = 'app_project_url')
  then (select vault.update_secret(id, :'url') from vault.secrets where name = 'app_project_url')::text
  else vault.create_secret(:'url', 'app_project_url')::text end;
select case when exists (select 1 from vault.secrets where name = 'app_cron_key')
  then (select vault.update_secret(id, :'clave') from vault.secrets where name = 'app_cron_key')::text
  else vault.create_secret(:'clave', 'app_cron_key')::text end;
SQL
  echo "Tareas programadas configuradas"
fi

sql -c "notify pgrst, 'reload schema'"
echo "Base al día"
