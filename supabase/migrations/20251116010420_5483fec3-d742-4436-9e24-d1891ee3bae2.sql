-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Empleados (Employees)
CREATE TABLE public.employees (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_number INTEGER UNIQUE,
  nombre TEXT NOT NULL,
  apellido TEXT,
  puesto TEXT NOT NULL,
  sucursal TEXT NOT NULL, -- producto base: sin lista fija de sucursales
  tipo_contratacion TEXT DEFAULT 'tiempo completo' CHECK (tipo_contratacion IN ('tiempo completo', 'medio tiempo')),
  salario_mensual NUMERIC(10,2) NOT NULL,
  salario_diario NUMERIC(10,2) GENERATED ALWAYS AS (salario_mensual / 30) STORED,
  bono_productividad NUMERIC(10,2) DEFAULT 0,
  bono_puntualidad NUMERIC(10,2) DEFAULT 0,
  propinas_promedio NUMERIC(10,2) DEFAULT 0,
  bono_ventas BOOLEAN DEFAULT false,
  fecha_ingreso DATE NOT NULL,
  fecha_nacimiento DATE,
  nss TEXT,
  rfc TEXT,
  curp TEXT,
  cuenta_bancaria TEXT,
  banco TEXT,
  horario TEXT,
  comentarios TEXT,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Nómina Quincena (Payroll Periods)
CREATE TABLE public.payroll (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  periodo TEXT NOT NULL,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  dias_trabajados INTEGER NOT NULL DEFAULT 15,
  salario_quincenal_calculado NUMERIC(10,2) NOT NULL,
  bonos NUMERIC(10,2) DEFAULT 0,
  descuentos NUMERIC(10,2) DEFAULT 0,
  adelantos NUMERIC(10,2) DEFAULT 0,
  total_pagar NUMERIC(10,2) NOT NULL,
  fecha_pago DATE,
  pagado BOOLEAN DEFAULT false,
  forma_pago TEXT,
  origen_pago TEXT,
  comentarios TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(employee_id, periodo)
);

-- Bonos
CREATE TABLE public.bonuses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  payroll_id UUID REFERENCES public.payroll(id) ON DELETE CASCADE,
  concepto TEXT NOT NULL,
  monto NUMERIC(10,2) NOT NULL,
  fecha DATE DEFAULT CURRENT_DATE,
  aplicado BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Descuentos
CREATE TABLE public.deductions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  payroll_id UUID REFERENCES public.payroll(id) ON DELETE CASCADE,
  concepto TEXT NOT NULL,
  monto NUMERIC(10,2) NOT NULL,
  fecha DATE DEFAULT CURRENT_DATE,
  aplicado BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Adelantos
CREATE TABLE public.advances (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  monto NUMERIC(10,2) NOT NULL,
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  motivo TEXT,
  aplicado_en_quincena BOOLEAN DEFAULT false,
  payroll_id UUID REFERENCES public.payroll(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Vacaciones
CREATE TABLE public.vacations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  dias INTEGER NOT NULL,
  pagadas BOOLEAN DEFAULT false,
  comentarios TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Historial Salarial
CREATE TABLE public.salary_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  salario_anterior NUMERIC(10,2) NOT NULL,
  salario_nuevo NUMERIC(10,2) NOT NULL,
  motivo TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Create indexes for better performance
CREATE INDEX idx_employees_sucursal ON public.employees(sucursal);
CREATE INDEX idx_employees_activo ON public.employees(activo);
CREATE INDEX idx_payroll_employee ON public.payroll(employee_id);
CREATE INDEX idx_payroll_periodo ON public.payroll(periodo);
CREATE INDEX idx_payroll_pagado ON public.payroll(pagado);
CREATE INDEX idx_advances_employee ON public.advances(employee_id);
CREATE INDEX idx_vacations_employee ON public.vacations(employee_id);

-- Enable Row Level Security
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bonuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deductions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_history ENABLE ROW LEVEL SECURITY;

-- Create policies (admin-only access - will be refined with auth)
CREATE POLICY "Allow authenticated users full access to employees"
  ON public.employees FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow authenticated users full access to payroll"
  ON public.payroll FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow authenticated users full access to bonuses"
  ON public.bonuses FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow authenticated users full access to deductions"
  ON public.deductions FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow authenticated users full access to advances"
  ON public.advances FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow authenticated users full access to vacations"
  ON public.vacations FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow authenticated users full access to salary_history"
  ON public.salary_history FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_employees_updated_at
  BEFORE UPDATE ON public.employees
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_payroll_updated_at
  BEFORE UPDATE ON public.payroll
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();