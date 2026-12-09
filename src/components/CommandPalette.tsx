import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import {
  LayoutDashboard,
  Users,
  Wallet,
  DollarSign,
  Plane,
  History,
  Settings,
  ClipboardList,
  ScanLine,
  Package,
  FileText,
  UserPlus,
  Search,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface EmployeeHit {
  id: string;
  nombre: string;
  apellido: string;
  puesto: string | null;
}

const NAV_ITEMS = [
  { path: '/', label: 'Inicio', icon: LayoutDashboard, keywords: 'dashboard home' },
  { path: '/novedades', label: 'Novedades', icon: DollarSign, keywords: 'bonos adelantos descuentos' },
  { path: '/payroll', label: 'Pagar Quincena', icon: Wallet, keywords: 'nomina pagos' },
  { path: '/employees', label: 'Empleados', icon: Users, keywords: 'personal staff' },
  { path: '/employees/new', label: 'Nuevo Empleado', icon: UserPlus, keywords: 'crear alta' },
  { path: '/vacations', label: 'Vacaciones', icon: Plane, keywords: 'descanso licencia' },
  { path: '/tasks', label: 'Tareas', icon: ClipboardList, keywords: 'solicitudes pendientes' },
  { path: '/attendance', label: 'Asistencia', icon: ScanLine, keywords: 'entradas salidas checador' },
  { path: '/supply-orders', label: 'Insumos', icon: Package, keywords: 'pedidos compras' },
  { path: '/cotizaciones', label: 'Cotizaciones', icon: FileText, keywords: 'cotizar precios clientes' },
  { path: '/history', label: 'Historial', icon: History, keywords: 'logs auditoria' },
  { path: '/settings', label: 'Configuraciones', icon: Settings, keywords: 'ajustes preferencias' },
];

const CommandPalette = ({ defaultOpen = false }: { defaultOpen?: boolean }) => {
  const [open, setOpen] = useState(defaultOpen);
  const [search, setSearch] = useState('');
  const [employees, setEmployees] = useState<EmployeeHit[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);

  useEffect(() => {
    if (!open) return;
    supabase
      .from('employees')
      .select('id, nombre, apellido, puesto')
      .eq('activo', true)
      .order('nombre', { ascending: true })
      .limit(200)
      .then(({ data }) => {
        if (data) setEmployees(data as EmployeeHit[]);
      });
  }, [open]);

  const filteredEmployees = useMemo(() => {
    if (!search.trim()) return employees.slice(0, 8);
    const q = search.toLowerCase();
    return employees
      .filter(
        (e) =>
          `${e.nombre} ${e.apellido}`.toLowerCase().includes(q) ||
          (e.puesto || '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [employees, search]);

  const go = (path: string) => {
    setOpen(false);
    setSearch('');
    navigate(path);
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput
        placeholder="Buscar empleados, ir a páginas, ejecutar acciones..."
        value={search}
        onValueChange={setSearch}
      />
      <CommandList>
        <CommandEmpty>Sin resultados.</CommandEmpty>

        {filteredEmployees.length > 0 && (
          <CommandGroup heading="Empleados">
            {filteredEmployees.map((e) => (
              <CommandItem
                key={e.id}
                value={`empleado-${e.nombre}-${e.apellido}-${e.puesto || ''}`}
                onSelect={() => go(`/employees/${e.id}`)}
              >
                <Users className="mr-2 h-4 w-4" />
                <span className="flex-1">
                  {e.nombre} {e.apellido}
                </span>
                {e.puesto && (
                  <span className="text-xs text-muted-foreground">{e.puesto}</span>
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        <CommandSeparator />

        <CommandGroup heading="Navegación">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <CommandItem
                key={item.path}
                value={`${item.label} ${item.keywords}`}
                onSelect={() => go(item.path)}
              >
                <Icon className="mr-2 h-4 w-4" />
                {item.label}
              </CommandItem>
            );
          })}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Acciones rápidas">
          <CommandItem value="buscar empleado nuevo" onSelect={() => go('/employees/new')}>
            <UserPlus className="mr-2 h-4 w-4" />
            Crear nuevo empleado
            <CommandShortcut>N</CommandShortcut>
          </CommandItem>
          <CommandItem value="nueva cotizacion" onSelect={() => go('/cotizaciones/nueva')}>
            <FileText className="mr-2 h-4 w-4" />
            Nueva cotización
          </CommandItem>
          <CommandItem value="ver tareas pendientes" onSelect={() => go('/tasks')}>
            <ClipboardList className="mr-2 h-4 w-4" />
            Ver tareas pendientes
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
};

export default CommandPalette;
