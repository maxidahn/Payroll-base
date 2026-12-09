-- 1. Add column to employees
ALTER TABLE public.employees
ADD COLUMN IF NOT EXISTS puede_pedir_insumos BOOLEAN NOT NULL DEFAULT false;

-- 2. Suppliers table
CREATE TABLE public.suppliers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre TEXT NOT NULL,
  contacto_email TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view suppliers"
ON public.suppliers FOR SELECT TO authenticated
USING (true);

CREATE POLICY "Admin HR can insert suppliers"
ON public.suppliers FOR INSERT TO authenticated
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin HR can update suppliers"
ON public.suppliers FOR UPDATE TO authenticated
USING (is_admin_or_hr(auth.uid())) WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete suppliers"
ON public.suppliers FOR DELETE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- 3. Supply items
CREATE TABLE public.supply_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre TEXT NOT NULL,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  unidades_permitidas TEXT[] NOT NULL DEFAULT ARRAY['Unidad','Caja','Kg','Lts']::text[],
  activo BOOLEAN NOT NULL DEFAULT true,
  orden INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.supply_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view supply items"
ON public.supply_items FOR SELECT TO authenticated
USING (true);

CREATE POLICY "Admin HR can insert supply items"
ON public.supply_items FOR INSERT TO authenticated
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin HR can update supply items"
ON public.supply_items FOR UPDATE TO authenticated
USING (is_admin_or_hr(auth.uid())) WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete supply items"
ON public.supply_items FOR DELETE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- 4. Supply consolidations
CREATE TABLE public.supply_consolidations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_by UUID,
  estado TEXT NOT NULL DEFAULT 'pendiente',
  enviado_at TIMESTAMPTZ,
  recipient_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT supply_consolidations_estado_check CHECK (estado IN ('pendiente','aprobado','enviado'))
);

ALTER TABLE public.supply_consolidations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin HR can view consolidations"
ON public.supply_consolidations FOR SELECT TO authenticated
USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin HR can insert consolidations"
ON public.supply_consolidations FOR INSERT TO authenticated
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin HR can update consolidations"
ON public.supply_consolidations FOR UPDATE TO authenticated
USING (is_admin_or_hr(auth.uid())) WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete consolidations"
ON public.supply_consolidations FOR DELETE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- 5. Supply orders
CREATE TABLE public.supply_orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  sucursal TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'borrador',
  consolidation_id UUID REFERENCES public.supply_consolidations(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT supply_orders_estado_check CHECK (estado IN ('borrador','enviado','consolidado'))
);

ALTER TABLE public.supply_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin HR can view all supply orders"
ON public.supply_orders FOR SELECT TO authenticated
USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Employees can view own supply orders"
ON public.supply_orders FOR SELECT TO authenticated
USING (employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid()));

CREATE POLICY "Employees can insert own supply orders"
ON public.supply_orders FOR INSERT TO authenticated
WITH CHECK (employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid() AND puede_pedir_insumos = true));

CREATE POLICY "Employees can update own supply orders"
ON public.supply_orders FOR UPDATE TO authenticated
USING (employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid()))
WITH CHECK (employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid()));

CREATE POLICY "Admin HR can update all supply orders"
ON public.supply_orders FOR UPDATE TO authenticated
USING (is_admin_or_hr(auth.uid())) WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete supply orders"
ON public.supply_orders FOR DELETE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_supply_orders_updated_at
BEFORE UPDATE ON public.supply_orders
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6. Supply order items
CREATE TABLE public.supply_order_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.supply_orders(id) ON DELETE CASCADE,
  supply_item_id UUID NOT NULL REFERENCES public.supply_items(id) ON DELETE CASCADE,
  cantidad NUMERIC NOT NULL,
  unidad TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.supply_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin HR can view all supply order items"
ON public.supply_order_items FOR SELECT TO authenticated
USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Employees can view own supply order items"
ON public.supply_order_items FOR SELECT TO authenticated
USING (order_id IN (
  SELECT id FROM public.supply_orders
  WHERE employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid())
));

CREATE POLICY "Employees can insert own supply order items"
ON public.supply_order_items FOR INSERT TO authenticated
WITH CHECK (order_id IN (
  SELECT id FROM public.supply_orders
  WHERE employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid())
));

CREATE POLICY "Employees can delete own supply order items"
ON public.supply_order_items FOR DELETE TO authenticated
USING (order_id IN (
  SELECT id FROM public.supply_orders
  WHERE employee_id IN (SELECT id FROM public.employees WHERE auth_user_id = auth.uid())
));

CREATE POLICY "Admin can delete supply order items"
ON public.supply_order_items FOR DELETE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- 7. Indexes
CREATE INDEX idx_supply_orders_employee ON public.supply_orders(employee_id);
CREATE INDEX idx_supply_orders_estado ON public.supply_orders(estado);
CREATE INDEX idx_supply_orders_consolidation ON public.supply_orders(consolidation_id);
CREATE INDEX idx_supply_order_items_order ON public.supply_order_items(order_id);
CREATE INDEX idx_supply_items_supplier ON public.supply_items(supplier_id);

-- 8. Insert config entry for recipient email
INSERT INTO public.configuraciones (clave, valor, descripcion)
VALUES ('supply_orders_recipient_email', '', 'Correo destino para pedidos consolidados de insumos')
ON CONFLICT DO NOTHING;