-- Create table for monthly sales
CREATE TABLE public.ventas_mensuales (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  periodo TEXT NOT NULL, -- Format: YYYY-MM
  venta_total NUMERIC NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  UNIQUE(periodo)
);

-- Enable RLS
ALTER TABLE public.ventas_mensuales ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Admin and HR can view ventas_mensuales"
ON public.ventas_mensuales
FOR SELECT
USING (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can insert ventas_mensuales"
ON public.ventas_mensuales
FOR INSERT
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin and HR can update ventas_mensuales"
ON public.ventas_mensuales
FOR UPDATE
USING (is_admin_or_hr(auth.uid()))
WITH CHECK (is_admin_or_hr(auth.uid()));

CREATE POLICY "Admin can delete ventas_mensuales"
ON public.ventas_mensuales
FOR DELETE
USING (has_role(auth.uid(), 'admin'));

-- Create trigger for updated_at
CREATE TRIGGER update_ventas_mensuales_updated_at
BEFORE UPDATE ON public.ventas_mensuales
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();