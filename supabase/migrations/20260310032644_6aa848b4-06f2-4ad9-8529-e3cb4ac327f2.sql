
-- Table to track portal logins (rolling 15-day window)
CREATE TABLE public.portal_logins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  logged_in_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.portal_logins ENABLE ROW LEVEL SECURITY;

-- Employees can insert their own logins
CREATE POLICY "Employees can insert own portal logins"
ON public.portal_logins FOR INSERT TO authenticated
WITH CHECK (employee_id IN (SELECT id FROM employees WHERE auth_user_id = auth.uid()));

-- Employees can view own logins
CREATE POLICY "Employees can view own portal logins"
ON public.portal_logins FOR SELECT TO authenticated
USING (
  employee_id IN (SELECT id FROM employees WHERE auth_user_id = auth.uid())
  OR is_admin_or_hr(auth.uid())
);

-- Admin/HR can view all
CREATE POLICY "Admin HR can view all portal logins"
ON public.portal_logins FOR SELECT TO authenticated
USING (is_admin_or_hr(auth.uid()));

-- Admin can delete
CREATE POLICY "Admin can delete portal logins"
ON public.portal_logins FOR DELETE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- Function to clean up records older than 15 days per employee after insert
CREATE OR REPLACE FUNCTION public.cleanup_old_portal_logins()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.portal_logins
  WHERE employee_id = NEW.employee_id
    AND logged_in_at < (now() - interval '15 days');
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_cleanup_portal_logins
AFTER INSERT ON public.portal_logins
FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_portal_logins();
