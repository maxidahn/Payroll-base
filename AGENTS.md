# Producto base Payroll — reglas

## Marca y datos de la instalación
- Cada cliente tiene su propia instalación (base de datos, dominio y claves propias). Nunca se escriben en el código nombres, logos, dominios, remitentes, direcciones de proyecto ni claves de un cliente.
- Toda la marca sale de la ficha «Empresa» (`empresa_config`, una sola fila). En el front se lee con `useEmpresa()` / `empresaActual()` de `src/lib/empresa.ts`; en las Edge Functions con `leerEmpresa()` de `supabase/functions/_shared/empresa.ts`. Sin logo se muestra el nombre en texto (`EmpresaLogo`).
- La ficha la edita solo el admin (RLS) y la lee cualquier usuario autenticado; antes de iniciar sesión solo se expone `empresa_publica()` (nombre, logos, color, sitio, dominio).
- Las sucursales salen siempre de su tabla: no hay reglas CHECK ni condiciones en el código con nombres de sucursal. Lo que antes dependía de una sucursal concreta es una opción por sucursal (p. ej. `incidencias_en_recibo_desde`).
- Las tareas programadas llaman a las Edge Functions con `privado.invocar_funcion()`, que lee la dirección y la credencial de Vault (`app_project_url`, `app_cron_key`). Nunca se escriben en una migración.
- La instalación nueva arranca vacía: sin sucursales, empleados ni usuarios sembrados. El admin ve «Primeros pasos» hasta terminarlo.
- Fuera del producto base: Club de recompensas, convenios, costeo/Shopify, merma, MCP del Gerente, noticias y bot.
- Los tickets de compra se aprueban/anulan solo con `aprobar_ticket_compra` / `anular_ticket_compra` (servidor); el cliente no puede poner `aprobado` ni `anulado`.

## Reglas heredadas
- Gate employee receipt navigation and page loading with the shared fail-closed `usePortalReceipts` query, bypassing appCache; revalidate before PDF actions and refresh on focus, mount and polling to reflect the global switch.
- Keep dashboard tile component identities at module scope so local input updates preserve mounted cards and their data.
- Scheduled contract settlements authenticate using the existing Vault-managed server credential at execution time; never embed credentials or accept public anon tokens.
- Keep employee, absence, announcement and feedback media private; resolve legacy URLs or stored paths into short-lived authorized links so public object URLs never expose internal files.
- Enforce provider mutations through database RLS and a shared UI permission check; hidden controls alone must never authorize changes.
- Quote email handlers must verify the caller's quote permission and scope employee reads/status updates to `created_by` before sending; admin/HR retain authorized cross-quote access.
- Resolve document email recipients from the document's linked record on the server using `registeredRecipient`; reject mismatched caller destinations before sending or downloading private attachments.

- Keep history navigation and section-specific filters in URL search parameters; this preserves the user's location across refresh and back navigation.
- Load history sections independently with keyed React Query requests and server-side pagination; this isolates filters and prevents unrelated refetches.
- Fetch all matching paid records separately for history summaries and period receipt printing; visible pagination must never truncate totals or receipt batches.
- Keep history presentation helpers in `src/components/history` and `src/lib/historyView.ts`; reuse existing mutation handlers and receipt generators to avoid changing payroll rules.
- Employees with `sin_nomina` never get payroll rows (DB trigger on payroll insert + generator filters); keep both so no code path can create their quincenas.

- Calendar recurrences are expanded client-side from one `calendar_events` row via `src/lib/calendarRecurrence.ts`, using a positive recurrence_interval multiplier and normalizing legacy presets on edit; never store one row per occurrence, so editing/deleting affects the whole series without altering legacy schedules.
- Link calendar event series to Agenda Proveedores through a nullable foreign key with ON DELETE SET NULL; read provider labels under existing provider RLS so linking never widens contact access or deletes events.
- Store calendar audiences in the sucursales array (NULL means all), backfill legacy single-branch events and enforce leader membership through RLS; selecting several branches must never expose events to unrelated branches.
- Shared logout must clear this device's auth storage through the preview-aware adapter and reload the login page even if remote logout fails; revoked sessions or network failures must not trap users in the portal.
- Resolve provider attribution through the scoped get_provider_author_names RPC so current author names appear without exposing other users' role records or changing immutable creator IDs.
- Pending ticket badges share one React Query count, invalidated on ticket changes/navigation and refreshed on focus or every 30 seconds so other-device submissions do not leave stale notifications.
- Delete purchase tickets through the shared confirmation and scoped transactional RPC; cascade related rows, remove the stored photo, and block deletion of approved tickets at the database.
- Store ticket numbers and enforce uniqueness per normalized number + date with a DB unique index; the UI pre-checks via find_duplicate_purchase_ticket so duplicates are flagged right after OCR and can only be re-uploaded after deletion.
- Keep catalog duplicate grouping and ordering in the pure `src/lib/repetidos.ts` helpers; ItemsManager checks order history before removal and deactivates used items to preserve historical lines.
- Maternity IMSS certificates live in the private `incapacidades_imss` bucket (admin/HR only); the request stores only `comprobante_path` and viewers use short-lived signed URLs, so certificates never become public.
- The `compras` app role is an external buyer with no employee record: it only reaches `/compras-externo`, its own tickets (by `capturado_por_user`, photos under `compras/<uid>/`) and the buyer supply list via `is_compras_user`; never add it to `is_internal_user`, so personnel/payroll stay unreachable.
- Use the shared TicketDocumentViewer for ticket originals with caller-resolved signed URLs; desktop review places the document beside editable data so comparison never requires leaving the form.
- Admin UI rules: src/components/AGENTS.md.
