#!/bin/bash
# Llave raíz de Vault de esta instalación. Se crea una sola vez y se guarda junto a los datos.
set -euo pipefail

KEY_FILE="${PGDATA:-/var/lib/postgresql/data/pgdata}/pgsodium_root.key"

if [[ ! -f "${KEY_FILE}" ]]; then
    umask 077
    head -c 32 /dev/urandom | od -A n -t x1 | tr -d ' \n' > "${KEY_FILE}"
fi
cat "${KEY_FILE}"
