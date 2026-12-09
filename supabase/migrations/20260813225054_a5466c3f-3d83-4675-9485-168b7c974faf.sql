-- Helper: current club customer
CREATE TABLE public.club_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE,
  nombre text NOT NULL,
  apellido text NOT NULL,
  email text NOT NULL UNIQUE,
  telefono text,
  sucursal_preferida text NOT NULL,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.club_customers TO authenticated;
GRANT ALL ON public.club_customers TO service_role;
ALTER TABLE public.club_customers ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.club_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL UNIQUE,
  qr_token text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.club_branches TO authenticated;
GRANT SELECT ON public.club_branches TO anon;
GRANT ALL ON public.club_branches TO service_role;
ALTER TABLE public.club_branches ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.club_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.club_customers(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.club_branches(id),
  operation_number text NOT NULL,
  visited_at timestamptz NOT NULL DEFAULT now(),
  counted boolean NOT NULL DEFAULT true,
  reward_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX club_visits_branch_op_uidx ON public.club_visits (branch_id, lower(operation_number));
CREATE INDEX club_visits_customer_idx ON public.club_visits (customer_id, visited_at DESC);
GRANT SELECT ON public.club_visits TO authenticated;
GRANT ALL ON public.club_visits TO service_role;
ALTER TABLE public.club_visits ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.club_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.club_customers(id) ON DELETE CASCADE,
  codigo text NOT NULL UNIQUE,
  estado text NOT NULL DEFAULT 'pendiente',
  expires_at timestamptz,
  redeemed_at timestamptz,
  redeemed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.club_rewards TO authenticated;
GRANT ALL ON public.club_rewards TO service_role;
ALTER TABLE public.club_rewards ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.club_settings (
  clave text PRIMARY KEY,
  valor text NOT NULL,
  descripcion text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.club_settings TO authenticated;
GRANT SELECT ON public.club_settings TO anon;
GRANT INSERT, UPDATE ON public.club_settings TO authenticated;
GRANT ALL ON public.club_settings TO service_role;
ALTER TABLE public.club_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.club_banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  mensaje text NOT NULL,
  imagen_url text,
  sucursales text[] NOT NULL DEFAULT '{}',
  fecha_inicio date NOT NULL DEFAULT current_date,
  fecha_fin date NOT NULL DEFAULT (current_date + 30),
  activo boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.club_banners TO authenticated;
GRANT SELECT ON public.club_banners TO anon;
GRANT INSERT, UPDATE, DELETE ON public.club_banners TO authenticated;
GRANT ALL ON public.club_banners TO service_role;
ALTER TABLE public.club_banners ENABLE ROW LEVEL SECURITY;

-- Helper function
CREATE OR REPLACE FUNCTION public.current_club_customer_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT id FROM public.club_customers WHERE auth_user_id = auth.uid() LIMIT 1 $$;
REVOKE ALL ON FUNCTION public.current_club_customer_id() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.current_club_customer_id() TO authenticated, service_role;

-- Policies
CREATE POLICY "club_customers_select_own" ON public.club_customers FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid() OR public.is_admin_or_hr(auth.uid()));
CREATE POLICY "club_customers_insert_own" ON public.club_customers FOR INSERT TO authenticated
  WITH CHECK (auth_user_id = auth.uid());
CREATE POLICY "club_customers_update_own" ON public.club_customers FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid() OR public.is_admin_or_hr(auth.uid()))
  WITH CHECK (auth_user_id = auth.uid() OR public.is_admin_or_hr(auth.uid()));

CREATE POLICY "club_branches_read" ON public.club_branches FOR SELECT TO authenticated, anon USING (true);

CREATE POLICY "club_visits_select_own" ON public.club_visits FOR SELECT TO authenticated
  USING (customer_id = public.current_club_customer_id() OR public.is_admin_or_hr(auth.uid()));

CREATE POLICY "club_rewards_select_own" ON public.club_rewards FOR SELECT TO authenticated
  USING (customer_id = public.current_club_customer_id() OR public.is_admin_or_hr(auth.uid()));
CREATE POLICY "club_rewards_admin_update" ON public.club_rewards FOR UPDATE TO authenticated
  USING (public.is_admin_or_hr(auth.uid())) WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "club_settings_read" ON public.club_settings FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "club_settings_admin_write" ON public.club_settings FOR ALL TO authenticated
  USING (public.is_admin_or_hr(auth.uid())) WITH CHECK (public.is_admin_or_hr(auth.uid()));

CREATE POLICY "club_banners_read" ON public.club_banners FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "club_banners_admin_write" ON public.club_banners FOR ALL TO authenticated
  USING (public.is_admin_or_hr(auth.uid())) WITH CHECK (public.is_admin_or_hr(auth.uid()));

-- updated_at triggers
CREATE TRIGGER club_customers_updated_at BEFORE UPDATE ON public.club_customers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER club_rewards_updated_at BEFORE UPDATE ON public.club_rewards
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER club_banners_updated_at BEFORE UPDATE ON public.club_banners
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seeds
-- Producto base: sin sucursales sembradas.
INSERT INTO public.club_settings (clave, valor, descripcion) VALUES
  ('visitas_requeridas', '8', 'Visitas necesarias para obtener un café gratis'),
  ('vigencia_visitas_dias', '180', 'Días de vigencia de una visita'),
  ('vigencia_cupon_dias', '30', 'Días de vigencia del cupón de premio'),
  ('productos_elegibles', 'Capuccino, Latte o Americano de 12 oz', 'Productos que se pueden canjear');
