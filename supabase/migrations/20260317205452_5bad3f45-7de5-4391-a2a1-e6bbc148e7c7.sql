CREATE POLICY "Employees can view own salary history"
ON public.salary_history
FOR SELECT
TO authenticated
USING (employee_id IN (
  SELECT id FROM public.employees WHERE auth_user_id = auth.uid()
));