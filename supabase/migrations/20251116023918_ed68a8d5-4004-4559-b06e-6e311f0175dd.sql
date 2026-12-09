-- Producto base: las sucursales salen de su tabla; no hay lista fija.
ALTER TABLE employees DROP CONSTRAINT IF EXISTS employees_sucursal_check;
