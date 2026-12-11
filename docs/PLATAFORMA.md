# Puerta de plataforma

Lo único que Note Solutions (HQ) puede pedirle a una instalación de Payroll. HQ no tiene usuario
en la aplicación ni acceso a la base: llama a `https://<instalación>/api/platform/...` y cada
petición va firmada con el secreto de plataforma de **esa** instalación.

## Firma

Igual que la de AlDía (HQ: `src/lib/platform-client.ts`).

| Cabecera | Valor |
| --- | --- |
| `X-Platform-Timestamp` | Segundos Unix. Se aceptan ±5 minutos. |
| `X-Platform-Signature` | `hex(HMAC-SHA256(secreto, "${ts}\n${MÉTODO}\n${ruta}\n${sha256hex(cuerpo)}"))` |
| `Idempotency-Key` | Obligatoria en `POST`, `PATCH` y `DELETE`. Repetirla con el mismo contenido devuelve la respuesta guardada (`Idempotent-Replay: true`); con otro contenido, `409`. |

`ruta` es la que llama HQ, por ejemplo `/api/platform/instance`. El secreto es la variable
`PLATFORM_SECRET` del servicio `functions`; sin ella la puerta contesta `503`.

## Rutas

| Método y ruta | Qué hace |
| --- | --- |
| `GET /api/platform/health` | `{ ok, version, status, hqRef, admins, migrations, lastMigration }`. Una instalación recién creada está lista cuando esto contesta `200`. |
| `GET /api/platform/instance` | Estado actual. |
| `POST /api/platform/instance` | Vincula la instalación con la suscripción (`hqRef`) y crea al primer administrador. Cuerpo: `{ hqRef, name, admin: { email, name }, status, plan, trialEndsAt, paidUntil }`. Una instalación vinculada no acepta otro `hqRef` (`409 already_linked`). No duplica al administrador si ya existe. |
| `POST /api/platform/instance/admin-link` | `{ email }` → `{ link, expiresInHours }`: enlace de un solo uso para que el administrador defina su contraseña. Solo funciona **antes** de que el administrador entre por primera vez; después contesta `409 already_active`. El enlace no se guarda. |
| `PATCH /api/platform/instance` | Cambia `status`, `note`, `plan`, `trialEndsAt`, `paidUntil` (solo los que lleguen). |
| `GET /api/platform/instance/usage` | Números de uso: empleados, sucursales, cuentas por rol, último ingreso, archivos y tamaño de la base. Ningún dato de personas. |
| `GET /api/platform/instance/export` | Copia completa de los datos del cliente: todas las tablas, las cuentas (sin contraseñas) y la lista de archivos. |
| `DELETE /api/platform/instance` | `{ confirmHqRef }`. Exige estado `CANCELADA` y la referencia correcta. Deja la instalación cerrada para siempre y contesta `readyToDestroy: true`; los datos se borran al destruir el proyecto, y eso lo hace HQ. |

Errores: `{ error, message }` con `401` (firma), `400`, `404`, `409`, `502` (la base o el inicio
de sesión no respondieron) o `503` (sin configurar).

## Estados de la suscripción

| Estado | Efecto en la instalación |
| --- | --- |
| `PRUEBA`, `ACTIVA` | Uso normal. En la última semana de prueba el administrador ve un aviso. |
| `GRACIA` | Uso normal. El administrador ve el aviso de pago pendiente. |
| `SUSPENDIDA` | Solo consulta: no se guarda nada, ni datos ni archivos. Todos ven el aviso. |
| `BLOQUEADA`, `CANCELADA` | Sin acceso a datos ni archivos. La pantalla solo explica el motivo. |

El estado lo hace cumplir el servidor, no la pantalla:

- **Datos**: `public.plataforma_guardia()` corre antes de cada consulta de una persona
  (`PGRST_DB_PRE_REQUEST`). Suspendida → la transacción queda en solo lectura. Bloqueada → `403`.
- **Archivos**: cuatro reglas restrictivas sobre `storage.objects`.
- **Funciones de servidor**: la puerta de funciones (`deploy/functions/main`) las corta según el estado.
- Las tareas programadas y la propia puerta de plataforma usan el rol de servicio y siguen funcionando.

Pendiente: los avisos en vivo (realtime) no consultan el estado.

## Dónde vive

- `drizzle/migrations/0067_puerta_plataforma.sql`: esquema `plataforma` (estado, respuestas guardadas, bitácora) y las reglas.
- `supabase/functions/platform/`: la función que valida la firma y atiende las rutas.
- `deploy/web/Caddyfile`: entrega `/api/platform/*` a esa función.
- `src/lib/plataforma.ts`, `src/components/plataforma/`: los avisos en pantalla.

Todo lo que HQ hace queda en `plataforma.bitacora`.
