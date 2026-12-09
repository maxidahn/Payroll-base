-- Retire the unused portal login tracking (card removed from the Dashboard).
-- Zero-downtime route: stop all writes and access; the table itself is marked deprecated.
DROP TRIGGER IF EXISTS trg_cleanup_portal_logins ON public.portal_logins;
DROP FUNCTION IF EXISTS public.cleanup_old_portal_logins();
DROP INDEX IF EXISTS public.idx_portal_logins_employee_time;
DROP INDEX IF EXISTS public.idx_portal_logins_time;
DROP POLICY IF EXISTS "Allow authenticated users to insert logins" ON public.portal_logins;
DROP POLICY IF EXISTS "Employees can view own logins" ON public.portal_logins;
DROP POLICY IF EXISTS "Admins can view all logins" ON public.portal_logins;
DROP POLICY IF EXISTS "Admins can delete logins" ON public.portal_logins;
REVOKE INSERT, SELECT, UPDATE, DELETE ON public.portal_logins FROM authenticated;
REVOKE ALL ON public.portal_logins FROM anon;
COMMENT ON TABLE public.portal_logins IS 'DEPRECATED: portal login tracking retired; no longer written or read';