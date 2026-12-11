# Alta de una instalación nueva

Pasos para dejar lista una instalación de Payroll para un cliente. Ningún dato de otro cliente se reutiliza.

1. **Proyecto Supabase nuevo** (región cercana al cliente). Anotar la dirección del proyecto, la clave
   pública (anon/publishable) y la clave de servidor (service_role).
2. **Estructura de la base**: aplicar en orden `supabase/migrations/*` y luego `drizzle/migrations/*`
   (`npx drizzle-kit migrate` con `LOVABLE_DB_MIGRATION_URL` apuntando a la base del cliente, o `psql`).
3. **Vault para tareas programadas** (SQL Editor del proyecto del cliente):
   ```sql
   select vault.create_secret('https://<proyecto>.supabase.co', 'app_project_url');
   select vault.create_secret('<service_role del cliente>', 'app_cron_key');
   ```
   Sin estos dos secretos las tareas no fallan: registran un aviso y no llaman a nada.
4. **Secretos de las Edge Functions** (`supabase secrets set`): `RESEND_API_KEY` (dominio del cliente
   verificado en Resend), opcionales `APP_URL` y `MAIL_FROM` como respaldo de la ficha.
   Las funciones con IA (`parse-purchase-ticket`, `parse-imss-certificate`, `parse-employer-payment`, `transcribe-audio`) y la cola
   de correos (`process-email-queue`) todavía usan `LOVABLE_API_KEY`: pendiente pasarlas a claves de la empresa.
5. **Desplegar funciones**: `supabase functions deploy --project-ref <proyecto>`.
6. **Front**: compilar con `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` y
   `VITE_SUPABASE_PROJECT_ID` del cliente y publicar en su dominio.
7. **Primer administrador**: crear el usuario en Supabase Auth (invitación por correo) y darle el rol:
   ```sql
   insert into public.user_roles (user_id, role) values ('<id del usuario>', 'admin');
   ```
8. **Primeros pasos** (lo hace el cliente al entrar): ficha de la empresa → sucursales → primer empleado.
