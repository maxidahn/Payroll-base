export interface DirectoryEmployee {
  id: string;
  employee_number: number;
  nombre: string;
  apellido: string;
  puesto: string;
  sucursal: string;
  salario_mensual: number;
  bono_productividad: number | null;
  bono_puntualidad: number | null;
  activo: boolean;
  fecha_ingreso: string | null;
  fecha_fin_contrato: string | null;
  tipo_contratacion: string | null;
  avatar_url: string | null;
  auth_user_id: string | null;
  portal_blocked: boolean;
  created_at: string;
}

export type EmployeeSortKey = 'nombre' | 'puesto' | 'sucursal' | 'salario' | 'estado';
export type EmployeeSort = { key: EmployeeSortKey; direction: 'asc' | 'desc' };
export const INITIAL_EMPLOYEE_SORT: EmployeeSort = { key: 'nombre', direction: 'asc' };

export function sortDirectoryEmployees(
  employees: DirectoryEmployee[], sort: EmployeeSort,
  salary: (employee: DirectoryEmployee) => number,
  status: (employee: DirectoryEmployee) => string,
) {
  const value = (employee: DirectoryEmployee) => {
    switch (sort.key) {
      case 'nombre': return `${employee.nombre} ${employee.apellido}`;
      case 'salario': return salary(employee);
      case 'estado': return status(employee);
      default: return employee[sort.key] || '';
    }
  };
  return [...employees].sort((a, b) => {
    const av = value(a), bv = value(b);
    const comparison = typeof av === 'number' && typeof bv === 'number'
      ? av - bv : String(av).localeCompare(String(bv), 'es', { sensitivity: 'base', numeric: true });
    const tie = `${a.nombre} ${a.apellido}`.localeCompare(`${b.nombre} ${b.apellido}`, 'es', { sensitivity: 'base' });
    return (comparison || tie) * (sort.direction === 'asc' ? 1 : -1);
  });
}

export function toggleVisibleEmployeeSelection(selected: Set<string>, visibleIds: string[]) {
  const next = new Set(selected);
  const allSelected = visibleIds.length > 0 && visibleIds.every(id => next.has(id));
  visibleIds.forEach(id => allSelected ? next.delete(id) : next.add(id));
  return next;
}

export function employeeExportRows(
  employees: DirectoryEmployee[], selected: Set<string>,
  salary: (employee: DirectoryEmployee) => number,
  status: (employee: DirectoryEmployee) => string,
) {
  return employees.filter(employee => selected.has(employee.id)).map(employee => [
    employee.employee_number, `${employee.nombre} ${employee.apellido}`, employee.puesto,
    employee.sucursal, status(employee), employee.fecha_ingreso ?? '', salary(employee),
  ]);
}

export function employeeRowsAnimate(reducedMotion: boolean, visibleCount: number) {
  return !reducedMotion && visibleCount <= 80;
}