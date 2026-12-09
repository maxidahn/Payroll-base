CREATE OR REPLACE FUNCTION public.get_paid_payroll_periods()
RETURNS TABLE(periodo text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT p.periodo
  FROM public.payroll p
  WHERE p.pagado = true
  ORDER BY p.periodo DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_paid_payroll_periods() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_paid_payroll_periods() TO service_role;