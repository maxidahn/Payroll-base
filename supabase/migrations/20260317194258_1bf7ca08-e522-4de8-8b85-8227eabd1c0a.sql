
CREATE POLICY "Employees can view own bonuses" ON public.bonuses
FOR SELECT TO authenticated
USING (employee_id IN (
  SELECT id FROM employees WHERE auth_user_id = auth.uid()
));
