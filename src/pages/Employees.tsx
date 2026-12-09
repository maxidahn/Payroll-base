import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { EmptyState } from '@/components/admin/EmptyState';
import { ErrorState } from '@/components/admin/ErrorState';
import { PageHeader } from '@/components/admin/PageHeader';
import { useConfirm } from '@/hooks/useConfirm';
import { matchesEmployeeSearch } from '@/lib/employeeSearch';
import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EMPLOYEES_DIRECTORY_KEY, SCREEN_QUERY } from '@/lib/queryKeys';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Search, User, UserMinus, AlertCircle, FileText, ChevronDown, DollarSign, Palmtree, CalendarOff } from 'lucide-react';
import { RegisterVacationDialog } from '@/components/RegisterVacationDialog';
import { RegisterLicenciaDialog } from '@/components/RegisterLicenciaDialog';
import { toast } from 'sonner';
import { Link, useSearchParams } from 'react-router-dom';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import EmployeeSettlementDialog from '@/components/EmployeeSettlementDialog';
import { SalaryAdjustmentDialog } from '@/components/SalaryAdjustmentDialog';
import FiniquitoDialog from '@/components/FiniquitoDialog';
import { RecommendationLetterDialog } from '@/components/RecommendationLetterDialog';
import { Award } from 'lucide-react';
import { differenceInYears, differenceInMonths, parseISO } from 'date-fns';
import { EmployeeDirectory, EmployeeQuickView, EmployeeSelectionBar, type EmployeeStatusLabel } from '@/components/employees/EmployeeDirectory';
import { type DirectoryEmployee as Employee, type EmployeeSort, type EmployeeSortKey, INITIAL_EMPLOYEE_SORT, sortDirectoryEmployees } from '@/lib/employeeDirectory';

// Helper para parsear fechas correctamente sin problemas de timezone
const parseDateString = (dateString: string): Date => {
  // parseISO maneja correctamente las fechas ISO sin problemas de timezone
  return parseISO(dateString);
};

// Devuelve true si el empleado es temporal y su contrato ya finalizó pero sigue activo (esperando pago)
const isPaused = (emp: { activo: boolean; tipo_contratacion: string | null; fecha_fin_contrato: string | null }) => {
  if (!emp.activo) return false;
  if (emp.tipo_contratacion !== 'temporal') return false;
  if (!emp.fecha_fin_contrato) return false;
  const fin = new Date(emp.fecha_fin_contrato + 'T23:59:59');
  return fin < new Date();
};

const calculateSeniority = (fechaIngreso: string | null): string => {
  if (!fechaIngreso) return '';
  const startDate = parseDateString(fechaIngreso);
  const now = new Date();
  const years = differenceInYears(now, startDate);
  const months = differenceInMonths(now, startDate) % 12;

  if (years > 0 && months > 0) {
    return `${years} año${years !== 1 ? 's' : ''}, ${months} mes${months !== 1 ? 'es' : ''}`;
  } else if (years > 0) {
    return `${years} año${years !== 1 ? 's' : ''}`;
  } else if (months > 0) {
    return `${months} mes${months !== 1 ? 'es' : ''}`;
  }
  return 'Menos de 1 mes';
};

const Employees = () => {
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const employeesQuery = useQuery({
    ...SCREEN_QUERY, queryKey: EMPLOYEES_DIRECTORY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('employees')
        .select('id, employee_number, nombre, apellido, puesto, sucursal, salario_mensual, bono_productividad, bono_puntualidad, activo, fecha_ingreso, fecha_fin_contrato, tipo_contratacion, avatar_url, auth_user_id, portal_blocked, created_at' as any)
        .order('nombre');
      if (error) {
        console.error('Error loading employees:', error);
        throw error;
      }
      return (data as any as Employee[]) || [];
    },
  });
  // Error visible con reintento: nunca mostrar una lista vacía como si no hubiera empleados
  const loadError = employeesQuery.isError;
  const employees = useMemo(() => (loadError ? [] : employeesQuery.data ?? []), [employeesQuery.data, loadError]);
  const loading = employeesQuery.isPending;
  const loadEmployees = () => queryClient.invalidateQueries({ queryKey: EMPLOYEES_DIRECTORY_KEY });
  // Filtros en la URL: sobreviven a recarga y botón atrás
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get('q') ?? '';
  const sucursalFilter = searchParams.get('sucursal') ?? 'all';
  const statusFilter = searchParams.get('estado') ?? 'active';
  const setFilterParam = (key: string, value: string, fallback: string) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (value && value !== fallback) next.set(key, value); else next.delete(key);
      return next;
    }, { replace: true });
  };
  const setSearchQuery = (v: string) => setFilterParam('q', v, '');
  const setSucursalFilter = (v: string) => setFilterParam('sucursal', v, 'all');
  const setStatusFilter = (v: string) => setFilterParam('estado', v, 'active');
  const [sort, setSort] = useState<EmployeeSort>(INITIAL_EMPLOYEE_SORT);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [quickEmployeeId, setQuickEmployeeId] = useState<string | null>(null);
  const quickTrigger = useRef<HTMLElement | null>(null);
  const [settlementDialogOpen, setSettlementDialogOpen] = useState(false);
  const [finiquitoDialogOpen, setFiniquitoDialogOpen] = useState(false);
  const [pruebaDialogOpen, setPruebaDialogOpen] = useState(false);
  const [blockingId, setBlockingId] = useState<string | null>(null);
  const [salaryAdjustmentOpen, setSalaryAdjustmentOpen] = useState(false);
  const [vacationDialogOpen, setVacationDialogOpen] = useState(false);
  const [licenciaDialogOpen, setLicenciaDialogOpen] = useState(false);
  const [letterDialogOpen, setLetterDialogOpen] = useState(false);

  const toggleEmployeeAccess = async (employee: Employee, block: boolean) => {
    if (!employee.auth_user_id) {
      toast.error('Este empleado no tiene cuenta de acceso al portal');
      return;
    }
    if (block && !await confirm(
      `${employee.nombre} ${employee.apellido} no podrá entrar al portal hasta que se le desbloquee.`,
      { title: `¿Bloquear el acceso de ${employee.nombre} ${employee.apellido}?`, confirmLabel: 'Bloquear acceso' },
    )) return;
    setBlockingId(employee.id);
    try {
      const { data, error } = await supabase.functions.invoke('toggle-employee-access', {
        body: { employeeId: employee.id, block },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(data.message);
      loadEmployees();
    } catch (err: any) {
      toast.error(err.message || 'Error al cambiar acceso');
    } finally {
      setBlockingId(null);
    }
  };

  const inactiveCount = useMemo(() => employees.filter(emp => !emp.activo).length, [employees]);

  const calculateTotalSalary = (employee: Employee) => {
    const bonusProductividad = employee.bono_productividad || 0;
    const bonusPuntualidad = employee.bono_puntualidad || 0;
    return employee.salario_mensual + bonusProductividad + bonusPuntualidad;
  };

  const filteredEmployees = useMemo(() => {
    let filtered = employees;

    // Filter by status
    if (statusFilter === 'active') {
      filtered = filtered.filter((emp) => emp.activo);
    } else if (statusFilter === 'inactive') {
      filtered = filtered.filter((emp) => !emp.activo);
    }

    if (searchQuery) {
      filtered = filtered.filter(emp => matchesEmployeeSearch(emp, searchQuery));
    }

    if (sucursalFilter !== 'all') {
      filtered = filtered.filter((emp) => emp.sucursal === sucursalFilter);
    }

    return filtered;
  }, [employees, searchQuery, sucursalFilter, statusFilter]);

  const employeeStatus = (employee: Employee): EmployeeStatusLabel => isPaused(employee) ? 'Pausado' : employee.activo ? 'Activo' : 'Inactivo';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- salario y estado son funciones puras del empleado
  const visibleEmployees = useMemo(() => sortDirectoryEmployees(filteredEmployees, sort, calculateTotalSalary, employeeStatus), [filteredEmployees, sort]);
  const selectedEmployee = employees.find(employee => employee.id === quickEmployeeId);
  const changeSort = (key: EmployeeSortKey) => setSort(current => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));

  if (loading) return <PageSkeleton rows={8} />;

  return (
    <div className="min-w-0 space-y-6 pb-24 lg:pb-24">
      <PageHeader title={<>Empleados</>} description={<>{filteredEmployees.length}{' '}empleado
{filteredEmployees.length !== 1 ? 's' : ''}</>} actions={<><div className="flex w-full flex-col gap-2 lg:w-auto lg:flex-row">
          <Button asChild className="min-h-11 w-full lg:w-auto admin-touch"><Link to="/employees/new"><Plus />Agregar empleado</Link></Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" className="min-h-11 w-full lg:w-auto admin-touch">Más acciones<ChevronDown /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" collisionPadding={12} className="w-[min(19rem,calc(100vw-1.5rem))] max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto [&_[role=menuitem]]:min-h-11 rounded-xl shadow-elev-lg">
              <DropdownMenuItem className="admin-touch rounded-lg" onClick={() => setSalaryAdjustmentOpen(true)}><DollarSign className="mr-2 h-4 w-4" />Ajuste Salarial</DropdownMenuItem>
              <DropdownMenuItem className="admin-touch rounded-lg" onClick={() => setVacationDialogOpen(true)}><Palmtree className="mr-2 h-4 w-4" />Vacaciones</DropdownMenuItem>
              <DropdownMenuItem className="admin-touch rounded-lg" onClick={() => setLicenciaDialogOpen(true)}><CalendarOff className="mr-2 h-4 w-4" />Licencia</DropdownMenuItem>
              <DropdownMenuItem className="admin-touch rounded-lg" onClick={() => setLetterDialogOpen(true)}><Award className="mr-2 h-4 w-4" />Carta de Recomendación</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive focus:text-destructive admin-touch" onClick={() => setPruebaDialogOpen(true)}><UserMinus className="mr-2 h-4 w-4 shrink-0" />Finalización de periodo de prueba</DropdownMenuItem>
              <DropdownMenuItem className="text-destructive focus:text-destructive admin-touch" onClick={() => setFiniquitoDialogOpen(true)}><FileText className="mr-2 h-4 w-4" />Finiquito (Renuncia)</DropdownMenuItem>
              <DropdownMenuItem className="text-destructive focus:text-destructive admin-touch" onClick={() => setSettlementDialogOpen(true)}><UserMinus className="mr-2 h-4 w-4" />Liquidar Empleado</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div></>} />

      <EmployeeSettlementDialog
        open={settlementDialogOpen}
        onOpenChange={setSettlementDialogOpen}
        onSuccess={loadEmployees}
      />
      <RecommendationLetterDialog open={letterDialogOpen} onOpenChange={setLetterDialogOpen} />
      <FiniquitoDialog
        open={finiquitoDialogOpen}
        onOpenChange={setFiniquitoDialogOpen}
        onSuccess={loadEmployees}
      />
      <FiniquitoDialog
        open={pruebaDialogOpen}
        onOpenChange={setPruebaDialogOpen}
        onSuccess={loadEmployees}
        tipo="periodo_prueba"
      />
      <SalaryAdjustmentDialog
        onSuccess={loadEmployees}
        externalOpen={salaryAdjustmentOpen}
        onExternalOpenChange={setSalaryAdjustmentOpen}
      />
      <RegisterVacationDialog
        open={vacationDialogOpen}
        onOpenChange={setVacationDialogOpen}
        onSuccess={loadEmployees}
      />
      <RegisterLicenciaDialog
        open={licenciaDialogOpen}
        onOpenChange={setLicenciaDialogOpen}
        onSuccess={loadEmployees}
      />

      <section aria-label="Filtros de empleados" className="min-w-0 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Buscar empleado" placeholder="Buscar empleado..." value={searchQuery} onChange={event => setSearchQuery(event.target.value)} className="h-11 w-full pl-9 text-base lg:text-sm admin-field" />
        </div>
        <div role="group" aria-label="Sucursal" className="flex min-w-0 gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible">
          <Button variant={sucursalFilter === 'all' ? 'secondary' : 'outline'} aria-pressed={sucursalFilter === 'all'} onClick={() => setSucursalFilter('all')} className="h-11 shrink-0 rounded-full px-4 admin-touch">Todas</Button>
          {Array.from(new Set(employees.map(employee => employee.sucursal).filter(Boolean))).sort().map(branch => <Button key={branch} variant={sucursalFilter === branch ? 'secondary' : 'outline'} aria-pressed={sucursalFilter === branch} onClick={() => setSucursalFilter(branch)} className="h-11 shrink-0 rounded-full px-4 admin-touch">{branch}</Button>)}
        </div>
        <div role="group" aria-label="Estado" className="flex min-w-0 gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible">
          {[['active', 'Activos'], ['inactive', `Inactivos (${inactiveCount})`], ['all', 'Todos']].map(([value, label]) => <Button key={value} variant={statusFilter === value ? 'secondary' : 'outline'} aria-pressed={statusFilter === value} onClick={() => setStatusFilter(value)} className="h-11 shrink-0 rounded-full px-4 admin-touch">{label}</Button>)}
        </div>
      </section>

      {!loadError && visibleEmployees.length > 0 && <EmployeeDirectory employees={visibleEmployees} selected={selected} onSelectionChange={setSelected} sort={sort} onSort={changeSort} salary={calculateTotalSalary} status={employeeStatus} onOpen={(employee, trigger) => { quickTrigger.current = trigger; setQuickEmployeeId(employee.id); }} />}
      <EmployeeQuickView employee={selectedEmployee} onClose={() => setQuickEmployeeId(null)} trigger={quickTrigger.current} salary={calculateTotalSalary} status={employeeStatus} seniority={calculateSeniority} blockingId={blockingId} toggleAccess={toggleEmployeeAccess} />
      <EmployeeSelectionBar employees={employees} selected={selected} salary={calculateTotalSalary} status={employeeStatus} onClear={() => setSelected(new Set())} />

      {loadError && !loading && (
        <ErrorState message={<>No se pudo cargar la lista de empleados</>} detail={<>Revisa tu conexión e intenta de nuevo.</>} onRetry={loadEmployees} />
      )}
      {!loadError && filteredEmployees.length === 0 && (
        <EmptyState icon={User} title={<>No se encontraron empleados</>} text={<>
            {searchQuery || sucursalFilter !== 'all'
              ? 'Intenta ajustar los filtros'
              : 'Comienza agregando un empleado'}
          </>} action={<>{!searchQuery && sucursalFilter === 'all' && (
            <Button className="admin-touch rounded-lg" asChild>
              <Link to="/employees/new">
                <Plus className="mr-2 h-4 w-4" />
                Agregar Empleado
              </Link>
            </Button>
          )}</>} />
      )}
    </div>
  );
};

export default Employees;
