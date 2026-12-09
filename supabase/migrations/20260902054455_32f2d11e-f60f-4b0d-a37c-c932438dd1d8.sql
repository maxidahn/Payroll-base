CREATE INDEX IF NOT EXISTS idx_attendance_employee_recorded ON public.attendance_records USING btree (employee_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_recorded_at ON public.attendance_records USING btree (recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_sucursal_recorded ON public.attendance_records USING btree (sucursal_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_portal_logins_employee_time ON public.portal_logins USING btree (employee_id, logged_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_portal_logins_time ON public.portal_logins USING btree (logged_in_at DESC);

CREATE INDEX IF NOT EXISTS idx_employee_requests_status_created ON public.employee_requests USING btree (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_employee_requests_employee_created ON public.employee_requests USING btree (employee_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_suspicious_created_at ON public.suspicious_attendance_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_suspicious_employee_created ON public.suspicious_attendance_logs USING btree (employee_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payroll_periodo_employee ON public.payroll USING btree (periodo, employee_id);
CREATE INDEX IF NOT EXISTS idx_payroll_periodo_pattern ON public.payroll USING btree (periodo text_pattern_ops);

CREATE INDEX IF NOT EXISTS idx_deductions_employee_payroll ON public.deductions USING btree (employee_id, payroll_id);
CREATE INDEX IF NOT EXISTS idx_bonuses_employee_payroll ON public.bonuses USING btree (employee_id, payroll_id);
CREATE INDEX IF NOT EXISTS idx_advances_employee_payroll ON public.advances USING btree (employee_id, payroll_id);
CREATE INDEX IF NOT EXISTS idx_advances_fecha ON public.advances USING btree (fecha DESC);

CREATE INDEX IF NOT EXISTS idx_vacations_employee_estado ON public.vacations USING btree (employee_id, estado, fecha_inicio);
CREATE INDEX IF NOT EXISTS idx_salary_history_employee_fecha ON public.salary_history USING btree (employee_id, fecha DESC);

CREATE OR REPLACE FUNCTION public.cleanup_old_portal_logins()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Ejecuta la limpieza solo ocasionalmente (~2% de los inserts)
  IF random() < 0.02 THEN
    DELETE FROM public.portal_logins
    WHERE logged_in_at < (now() - interval '15 days');
  END IF;
  RETURN NEW;
END;
$function$;