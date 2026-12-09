-- Allow employees to view their own advances
CREATE POLICY "Employees can view own advances"
  ON public.advances FOR SELECT
  USING (employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid()));

-- Allow employees to view their own deductions
CREATE POLICY "Employees can view own deductions"
  ON public.deductions FOR SELECT
  USING (employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid()));

-- Allow employees to view their own vacations
CREATE POLICY "Employees can view own vacations"
  ON public.vacations FOR SELECT
  USING (employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid()));