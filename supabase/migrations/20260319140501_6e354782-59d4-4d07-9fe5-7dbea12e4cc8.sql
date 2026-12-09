
-- Remove foreign key references to this user in payroll
UPDATE public.payroll SET pagado_por = NULL WHERE pagado_por = '57b82b01-dba2-4aad-a023-32efad1922dd';
UPDATE public.payroll SET aguinaldo_pagado_por = NULL WHERE aguinaldo_pagado_por = '57b82b01-dba2-4aad-a023-32efad1922dd';

-- Remove references in salary_history
UPDATE public.salary_history SET aprobado_por_id = NULL WHERE aprobado_por_id = '57b82b01-dba2-4aad-a023-32efad1922dd';

-- Remove references in liquidaciones
UPDATE public.liquidaciones SET created_by = NULL WHERE created_by = '57b82b01-dba2-4aad-a023-32efad1922dd';
UPDATE public.liquidaciones SET aprobado_por = NULL WHERE aprobado_por = '57b82b01-dba2-4aad-a023-32efad1922dd';

-- Remove references in other tables
UPDATE public.advances SET created_by = NULL WHERE created_by = '57b82b01-dba2-4aad-a023-32efad1922dd';
UPDATE public.bonuses SET created_by = NULL WHERE created_by = '57b82b01-dba2-4aad-a023-32efad1922dd';
UPDATE public.deductions SET created_by = NULL WHERE created_by = '57b82b01-dba2-4aad-a023-32efad1922dd';
UPDATE public.employee_requests SET reviewed_by = NULL WHERE reviewed_by = '57b82b01-dba2-4aad-a023-32efad1922dd';
UPDATE public.sync_logs SET created_by = NULL WHERE created_by = '57b82b01-dba2-4aad-a023-32efad1922dd';
UPDATE public.company_announcements SET created_by = NULL WHERE created_by = '57b82b01-dba2-4aad-a023-32efad1922dd';
UPDATE public.company_documents SET created_by = NULL WHERE created_by = '57b82b01-dba2-4aad-a023-32efad1922dd';
UPDATE public.ventas_mensuales SET created_by = NULL WHERE created_by = '57b82b01-dba2-4aad-a023-32efad1922dd';
UPDATE public.vacations SET aprobado_por = NULL WHERE aprobado_por = '57b82b01-dba2-4aad-a023-32efad1922dd';

-- Remove employee link if any
UPDATE public.employees SET auth_user_id = NULL WHERE auth_user_id = '57b82b01-dba2-4aad-a023-32efad1922dd';

-- Delete user roles
DELETE FROM public.user_roles WHERE user_id = '57b82b01-dba2-4aad-a023-32efad1922dd';

-- Finally delete the auth user
DELETE FROM auth.users WHERE id = '57b82b01-dba2-4aad-a023-32efad1922dd';
