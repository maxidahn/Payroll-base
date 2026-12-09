# Daily scheduling

The live `auto-finiquito-contratos-daily` job keeps its existing `30 6 * * *` schedule.
Its HTTP callback builds the Authorization header at execution time from the
Vault-managed `email_queue_service_role_key`, also provisioned by the email
infrastructure. It must never fall back to a public anon token.

This deployment-specific job repair is applied through a runtime database
operation, not a portable migration containing project-specific credentials.
The function's `requireInternal(req, false)` authorization remains unchanged.

Verified on 2026-10-28: the callback returned HTTP 200 with
`{"success":true,"procesados":[]}`; an invalid bearer returned HTTP 401.
There were no expired contracts to process in that verification.