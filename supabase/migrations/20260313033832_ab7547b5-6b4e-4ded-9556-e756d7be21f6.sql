
DROP POLICY "Anyone authenticated can insert suspicious logs" ON public.suspicious_attendance_logs;

CREATE POLICY "Employees can insert own suspicious logs"
  ON public.suspicious_attendance_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    employee_id IN (
      SELECT id FROM public.employees WHERE auth_user_id = auth.uid()
    )
  );
