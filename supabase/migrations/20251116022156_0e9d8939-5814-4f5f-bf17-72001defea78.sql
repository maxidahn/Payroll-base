-- Create role enum for RBAC
CREATE TYPE public.app_role AS ENUM ('admin', 'hr', 'employee');

-- Create user_roles table
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE (user_id, role)
);

-- Enable RLS on user_roles
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Create security definer function to check roles (prevents RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Create helper function to check if user has any admin/hr role
CREATE OR REPLACE FUNCTION public.is_admin_or_hr(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'hr')
  )
$$;

-- RLS policy for user_roles: admins can manage all roles
CREATE POLICY "Admins can manage all user roles"
ON public.user_roles
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- RLS policy for user_roles: users can view their own roles
CREATE POLICY "Users can view own roles"
ON public.user_roles
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- Drop old permissive policies
DROP POLICY IF EXISTS "Allow authenticated users full access to employees" ON public.employees;
DROP POLICY IF EXISTS "Allow authenticated users full access to payroll" ON public.payroll;
DROP POLICY IF EXISTS "Allow authenticated users full access to bonuses" ON public.bonuses;
DROP POLICY IF EXISTS "Allow authenticated users full access to deductions" ON public.deductions;
DROP POLICY IF EXISTS "Allow authenticated users full access to advances" ON public.advances;
DROP POLICY IF EXISTS "Allow authenticated users full access to vacations" ON public.vacations;
DROP POLICY IF EXISTS "Allow authenticated users full access to salary_history" ON public.salary_history;

-- EMPLOYEES TABLE: Restrict to admin/hr only
CREATE POLICY "Admin and HR can view all employees"
ON public.employees
FOR SELECT
TO authenticated
USING (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert employees"
ON public.employees
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update employees"
ON public.employees
FOR UPDATE
TO authenticated
USING (public.is_admin_or_hr(auth.uid()))
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete employees"
ON public.employees
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- PAYROLL TABLE: Restrict to admin/hr only
CREATE POLICY "Admin and HR can view all payroll"
ON public.payroll
FOR SELECT
TO authenticated
USING (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert payroll"
ON public.payroll
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update payroll"
ON public.payroll
FOR UPDATE
TO authenticated
USING (public.is_admin_or_hr(auth.uid()))
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete payroll"
ON public.payroll
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- BONUSES TABLE: Restrict to admin/hr only
CREATE POLICY "Admin and HR can view all bonuses"
ON public.bonuses
FOR SELECT
TO authenticated
USING (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert bonuses"
ON public.bonuses
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update bonuses"
ON public.bonuses
FOR UPDATE
TO authenticated
USING (public.is_admin_or_hr(auth.uid()))
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete bonuses"
ON public.bonuses
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- DEDUCTIONS TABLE: Restrict to admin/hr only
CREATE POLICY "Admin and HR can view all deductions"
ON public.deductions
FOR SELECT
TO authenticated
USING (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert deductions"
ON public.deductions
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update deductions"
ON public.deductions
FOR UPDATE
TO authenticated
USING (public.is_admin_or_hr(auth.uid()))
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete deductions"
ON public.deductions
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ADVANCES TABLE: Restrict to admin/hr only
CREATE POLICY "Admin and HR can view all advances"
ON public.advances
FOR SELECT
TO authenticated
USING (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert advances"
ON public.advances
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update advances"
ON public.advances
FOR UPDATE
TO authenticated
USING (public.is_admin_or_hr(auth.uid()))
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete advances"
ON public.advances
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- VACATIONS TABLE: Restrict to admin/hr only
CREATE POLICY "Admin and HR can view all vacations"
ON public.vacations
FOR SELECT
TO authenticated
USING (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert vacations"
ON public.vacations
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update vacations"
ON public.vacations
FOR UPDATE
TO authenticated
USING (public.is_admin_or_hr(auth.uid()))
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete vacations"
ON public.vacations
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- SALARY_HISTORY TABLE: Restrict to admin/hr only
CREATE POLICY "Admin and HR can view salary history"
ON public.salary_history
FOR SELECT
TO authenticated
USING (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert salary history"
ON public.salary_history
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update salary history"
ON public.salary_history
FOR UPDATE
TO authenticated
USING (public.is_admin_or_hr(auth.uid()))
WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete salary history"
ON public.salary_history
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));