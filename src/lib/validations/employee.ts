export function validateEmployeeData(data: Record<string, any>): { success: true; data: Record<string, any> } | { success: false; error: string } {
  if (!data.nombre?.trim()) return { success: false, error: 'El nombre es requerido' };
  if (!data.puesto?.trim()) return { success: false, error: 'El puesto es requerido' };
  if (!data.sucursal?.trim()) return { success: false, error: 'La sucursal es requerida' };
  if (!data.fecha_ingreso) return { success: false, error: 'La fecha de ingreso es requerida' };
  if (!data.sin_nomina && (data.salario_mensual == null || Number(data.salario_mensual) <= 0)) return { success: false, error: 'El salario mensual debe ser mayor a 0' };

  return { success: true, data };
}
