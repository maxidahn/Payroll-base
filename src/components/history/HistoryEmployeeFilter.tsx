import { useState } from 'react';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export default function HistoryEmployeeFilter({ employees, value, onChange }: {
  employees: { id: string; nombre: string; apellido?: string | null }[];
  value: string; onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selected = employees.find(employee => employee.id === value);
  const options = employees.filter(employee => `${employee.nombre} ${employee.apellido ?? ''}`.toLocaleLowerCase('es-MX').includes(search.toLocaleLowerCase('es-MX')));
  const choose = (id: string) => { onChange(id); setSearch(''); setOpen(false); };
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button variant="outline" role="combobox" aria-label="Buscar empleado" aria-expanded={open} className="w-full justify-between font-normal admin-touch"><span className="truncate">{value === 'all' ? 'Todos los empleados' : selected ? `${selected.nombre} ${selected.apellido ?? ''}` : 'Empleado seleccionado'}</span><ChevronsUpDown className="h-4 w-4 ml-2 shrink-0 text-muted-foreground" /></Button></PopoverTrigger>
    <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-2 rounded-xl shadow-elev-lg">
      <div className="relative mb-2"><Search className="absolute left-2 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Nombre del empleado" placeholder="Buscar por nombre…" value={search} onChange={event => setSearch(event.target.value)} className="pl-8 admin-field" /></div>
      <div role="listbox" aria-label="Empleados" className="max-h-64 overflow-y-auto">
        {[{ id: 'all', nombre: 'Todos los empleados', apellido: '' }, ...options].map(employee => <Button key={employee.id} role="option" aria-selected={value === employee.id} variant="ghost" className="w-full justify-start gap-2 h-auto min-h-9 text-left font-normal" onClick={() => choose(employee.id)}><Check className={`h-4 w-4 shrink-0 ${value === employee.id ? 'opacity-100' : 'opacity-0'}`} /><span className="break-words whitespace-normal">{employee.nombre} {employee.apellido}</span></Button>)}
        {options.length === 0 && <p className="text-xs text-muted-foreground p-3">No se encontraron empleados</p>}
      </div>
    </PopoverContent>
  </Popover>;
}