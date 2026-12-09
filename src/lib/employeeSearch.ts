type SearchableEmployee = {
  nombre: string;
  apellido: string | null;
  puesto: string;
  employee_number: number | null;
};

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function matchesEmployeeSearch(employee: SearchableEmployee, query: string): boolean {
  const searchable = normalize(`${employee.nombre} ${employee.apellido ?? ''} ${employee.puesto} ${employee.employee_number ?? ''}`);
  return normalize(query).trim().split(/\s+/).filter(Boolean).every(word => searchable.includes(word));
}