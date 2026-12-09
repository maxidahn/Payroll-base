import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Loader2, ShieldBan, ShieldCheck, User, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription, DrawerClose } from '@/components/ui/drawer';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { PrivateImage } from '@/components/PrivateImage';
import { cn } from '@/lib/utils';
import { DirectoryEmployee, EmployeeSort, EmployeeSortKey, employeeExportRows, employeeRowsAnimate, toggleVisibleEmployeeSelection } from '@/lib/employeeDirectory';

const MotionRow = motion.create(TableRow);
export type EmployeeStatusLabel = 'Activo' | 'Pausado' | 'Inactivo';
const money = (value: number) => `$${value.toLocaleString('es-MX')}`;

export function EmployeeStatus({ status }: { status: EmployeeStatusLabel }) {
  return <StatusIndicator tone={status === 'Activo' ? 'primary' : status === 'Pausado' ? 'warm' : 'muted'}>{status}</StatusIndicator>;
}

function EmployeeAvatar({ employee, large = false }: { employee: DirectoryEmployee; large?: boolean }) {
  return <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-secondary-foreground', large ? 'h-20 w-20' : 'h-8 w-8 lg:h-10 lg:w-10')}>
    {employee.avatar_url ? <PrivateImage bucket="employee_avatars" src={employee.avatar_url} alt="" loading="lazy" decoding="async" width={large ? 80 : 40} height={large ? 80 : 40} className="h-full w-full object-cover" /> : <User className={large ? 'h-9 w-9' : 'h-4 w-4 lg:h-5 lg:w-5'} />}
  </span>;
}

type RowProps = { employee: DirectoryEmployee; checked: boolean; animate: boolean; salaryValue: number; statusLabel: EmployeeStatusLabel; onToggle: (id: string, checked: boolean) => void; onOpen: (employee: DirectoryEmployee, trigger: HTMLElement) => void };

const EmployeeRow = memo(function EmployeeRow({ employee, checked, animate, salaryValue, statusLabel, onToggle, onOpen }: RowProps) {
  return <MotionRow
          layout={animate ? 'position' : false}
          transition={{ type: 'spring', stiffness: 350, damping: 36 }}
          data-state={checked ? 'selected' : undefined}
          className="grid min-h-16 cursor-pointer grid-cols-[44px_minmax(0,1fr)_auto] items-center lg:table-row"
          onClick={event => onOpen(employee, event.currentTarget.querySelector<HTMLElement>('[data-employee-open]') ?? event.currentTarget)}>
          <TableCell className="block p-0 lg:table-cell" onClick={event => event.stopPropagation()}>
            <label className="flex h-16 w-11 cursor-pointer items-center justify-center lg:w-[52px]">
              <Checkbox className="admin-checkbox" aria-label={`Seleccionar a ${employee.nombre} ${employee.apellido}`} checked={checked} onCheckedChange={value => onToggle(employee.id, value === true)} />
            </label>
          </TableCell>
          <TableCell className="block min-w-0 p-0 lg:table-cell lg:px-3 lg:py-2">
            <Button data-employee-open variant="ghost" className="h-auto min-h-16 w-full justify-start gap-2 whitespace-normal rounded-none px-0 py-3 text-left hover:bg-transparent lg:gap-3 admin-touch" onClick={event => { event.stopPropagation(); onOpen(employee, event.currentTarget); }}>
              <EmployeeAvatar employee={employee} />
              <span className="min-w-0">
                <span className="block break-words text-[13px] font-bold leading-snug lg:text-sm">{employee.nombre} {employee.apellido}</span>
                <span className="mt-1 block break-words text-[11px] font-normal leading-snug text-muted-foreground lg:hidden">{employee.puesto} · {employee.sucursal || 'Sin sucursal'}</span>
                <span className="mt-0.5 hidden text-xs font-normal text-muted-foreground lg:block">#{employee.employee_number}</span>
              </span>
            </Button>
          </TableCell>
          <TableCell className="hidden break-words px-3 py-3 text-sm lg:table-cell">{employee.puesto}</TableCell>
          <TableCell className="hidden break-words px-3 py-3 text-sm lg:table-cell">{employee.sucursal || 'Sin sucursal'}</TableCell>
          <TableCell className="block px-3 py-3 text-right lg:table-cell">
            <span className="whitespace-nowrap text-[13px] font-semibold tabular-nums lg:text-sm">{money(salaryValue)}</span>
            <span className="mt-1 block lg:hidden"><EmployeeStatus status={statusLabel} /></span>
          </TableCell>
          <TableCell className="hidden px-3 py-3 lg:table-cell"><EmployeeStatus status={statusLabel} /></TableCell>
        </MotionRow>;
});

type DirectoryProps = {
  employees: DirectoryEmployee[];
  selected: Set<string>;
  onSelectionChange: (selection: Set<string>) => void;
  sort: EmployeeSort;
  onSort: (key: EmployeeSortKey) => void;
  salary: (employee: DirectoryEmployee) => number;
  status: (employee: DirectoryEmployee) => EmployeeStatusLabel;
  onOpen: (employee: DirectoryEmployee, trigger: HTMLElement) => void;
};

export function EmployeeDirectory({ employees, selected, onSelectionChange, sort, onSort, salary, status, onOpen }: DirectoryProps) {
  const reduced = useReducedMotion();
  const allSelected = employees.length > 0 && employees.every(e => selected.has(e.id));
  const someSelected = employees.some(e => selected.has(e.id));
  const latest = useRef({ selected, onSelectionChange, onOpen });
  latest.current = { selected, onSelectionChange, onOpen };
  const onToggle = useCallback((id: string, checked: boolean) => {
    const next = new Set(latest.current.selected);
    if (checked) next.add(id); else next.delete(id);
    latest.current.onSelectionChange(next);
  }, []);
  const openRow = useCallback((employee: DirectoryEmployee, trigger: HTMLElement) => latest.current.onOpen(employee, trigger), []);
  const animateRows = employeeRowsAnimate(Boolean(reduced), employees.length);
  const selectAll = () => onSelectionChange(toggleVisibleEmployeeSelection(selected, employees.map(e => e.id)));
  const header = (key: EmployeeSortKey, label: string, className?: string) => <TableHead scope="col" className={cn('px-3', className)} aria-sort={sort.key === key ? sort.direction === 'asc' ? 'ascending' : 'descending' : 'none'}>
    <Button variant="ghost" onClick={() => onSort(key)} className={"admin-touch " + (cn('h-11 max-w-full px-0 text-xs text-muted-foreground hover:bg-transparent', key === 'salario' && 'ml-auto flex'))}>
      {label}{sort.key === key ? sort.direction === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />}
    </Button>
  </TableHead>;
  const selectAllCheckbox = <Checkbox className="admin-checkbox" checked={allSelected ? true : someSelected ? 'indeterminate' : false} onCheckedChange={selectAll} aria-label="Seleccionar todos los empleados visibles" />;

  return <div className="overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm text-card-foreground">
    <div className="flex h-12 items-center border-b border-border px-1 lg:hidden">
      <label className="flex h-11 cursor-pointer items-center gap-3 px-3 text-xs text-muted-foreground">{selectAllCheckbox}Seleccionar todos</label>
    </div>
    <Table className="block w-full lg:table lg:table-fixed">
      <TableHeader className="hidden bg-muted/40 lg:table-header-group">
        <TableRow>
          <TableHead scope="col" className="w-[52px] p-0"><label className="flex h-12 cursor-pointer items-center justify-center">{selectAllCheckbox}</label></TableHead>
          {header('nombre', 'Empleado', 'w-[30%]')}
          {header('puesto', 'Puesto', 'w-[16%]')}
          {header('sucursal', 'Sucursal', 'w-[16%]')}
          {header('salario', 'Salario mensual', 'w-[20%] text-right')}
          {header('estado', 'Estado')}
        </TableRow>
      </TableHeader>
      <TableBody className="block lg:table-row-group">
        {employees.map(employee => <EmployeeRow key={employee.id} employee={employee} checked={selected.has(employee.id)} animate={animateRows}
          salaryValue={salary(employee)} statusLabel={status(employee)} onToggle={onToggle} onOpen={openRow} />)}
      </TableBody>
    </Table>
  </div>;
}

type QuickProps = {
  employee: DirectoryEmployee | undefined;
  onClose: () => void;
  trigger: HTMLElement | null;
  salary: (employee: DirectoryEmployee) => number;
  status: (employee: DirectoryEmployee) => EmployeeStatusLabel;
  seniority: (date: string | null) => string;
  blockingId: string | null;
  toggleAccess: (employee: DirectoryEmployee, block: boolean) => Promise<void>;
};

export function EmployeeQuickView({ employee, onClose, trigger, salary, status, seniority, blockingId, toggleAccess }: QuickProps) {
  const [desktop, setDesktop] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  const reduced = useReducedMotion();
  // Retain data through the closing animation; a refreshed employee still replaces it while open.
  const lastEmployee = useRef(employee);
  if (employee) lastEmployee.current = employee;
  const current = employee ?? lastEmployee.current;
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  if (!current) return null;
  const title = <>{current.nombre} {current.apellido}</>;
  const subtitle = `${current.puesto} · #${current.employee_number}`;
  const content = <>
    <dl className="mt-6 divide-y divide-border border-y border-border text-sm">
      {[
        ['Sucursal', current.sucursal || 'Sin sucursal'],
        ['Estado', <EmployeeStatus status={status(current)} />],
        ['Antigüedad', seniority(current.fecha_ingreso) || 'Sin fecha de ingreso'],
        ['Tipo de contratación', current.tipo_contratacion || 'Sin dato'],
        ['Salario total', <span className="font-semibold tabular-nums">{money(salary(current))}</span>],
      ].map(([label, value]) => <div key={String(label)} className="flex items-start justify-between gap-4 py-3.5">
        <dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="min-w-0 break-words text-right">{value}</dd>
      </div>)}
    </dl>
    <div className="mt-6 flex flex-col gap-3">
      <Button asChild className="min-h-11 admin-touch"><Link to={`/employees/${current.id}`} onClick={onClose}>Abrir ficha completa</Link></Button>
      {current.auth_user_id && <Button variant={current.portal_blocked ? 'outline' : 'destructive'} className="min-h-11 whitespace-normal admin-touch" disabled={blockingId === current.id} onClick={() => toggleAccess(current, !current.portal_blocked)}>
        {blockingId === current.id ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : current.portal_blocked ? <ShieldCheck /> : <ShieldBan />}
        {current.portal_blocked ? 'Desbloquear acceso al portal' : 'Bloquear acceso al portal'}
      </Button>}
    </div>
  </>;
  const restoreFocus = (event: Event) => { event.preventDefault(); if (trigger?.isConnected) trigger.focus(); };
  return desktop ? <Sheet open={Boolean(employee)} onOpenChange={open => { if (!open) onClose(); }}>
    <SheetContent data-employee-quick="true" className="w-[420px] max-w-[420px] p-6 motion-reduce:animate-none motion-reduce:transition-none [&>button]:h-11 [&>button]:w-11 [&>button]:flex [&>button]:items-center [&>button]:justify-center rounded-xl shadow-elev-lg" onCloseAutoFocus={restoreFocus}>
      <div className="pr-10"><EmployeeAvatar employee={current} large /><SheetTitle className="mt-4 break-words text-xl">{title}</SheetTitle><SheetDescription className="mt-1">{subtitle}</SheetDescription></div>{content}
    </SheetContent>
  </Sheet> : <Drawer open={Boolean(employee)} onOpenChange={open => { if (!open) onClose(); }} shouldScaleBackground={false}>
    <DrawerContent data-employee-quick="true" className={"rounded-xl shadow-elev-lg " + (cn('max-h-[90dvh] overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]', reduced && '!animate-none !transition-none'))} onCloseAutoFocus={restoreFocus}>
      <DrawerClose asChild><Button variant="ghost" size="icon" aria-label="Cerrar ficha rápida" className="absolute right-3 top-4 h-11 w-11"><X /></Button></DrawerClose>
      <div className="mt-5 pr-10"><EmployeeAvatar employee={current} large /><DrawerTitle className="mt-4 break-words text-xl leading-snug">{title}</DrawerTitle><DrawerDescription className="mt-1">{subtitle}</DrawerDescription></div>{content}
      {reduced && <style>{`[data-vaul-drawer][data-employee-quick], [data-vaul-overlay] { animation: none !important; transition: none !important; }`}</style>}
    </DrawerContent>
  </Drawer>;
}

export function EmployeeSelectionBar({ employees, selected, salary, status, onClear }: {
  employees: DirectoryEmployee[]; selected: Set<string>;
  salary: (employee: DirectoryEmployee) => number; status: (employee: DirectoryEmployee) => EmployeeStatusLabel;
  onClear: () => void;
}) {
  const reduced = useReducedMotion();
  const [exporting, setExporting] = useState(false);
  const exportExcel = async () => {
    setExporting(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Empleados');
      sheet.columns = ['Número', 'Nombre', 'Puesto', 'Sucursal', 'Estado', 'Fecha de ingreso', 'Salario total'].map((header, index) => ({ header, width: index === 1 ? 36 : index === 2 ? 28 : 20 }));
      sheet.addRows(employeeExportRows(employees, selected, salary, status));
      sheet.getRow(1).font = { bold: true };
      sheet.getColumn(7).numFmt = '"$"#,##0.00';
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url; link.download = 'empleados_seleccionados.xlsx';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('No se pudo exportar la selección. Intenta de nuevo.');
    } finally { setExporting(false); }
  };
  return <AnimatePresence>{selected.size > 0 && <motion.div
    initial={reduced ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
    transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 350, damping: 30 }}
    className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-40 flex justify-center px-3 lg:bottom-5"
  >
    <div role="region" aria-label="Selección de empleados" className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-2 rounded-lg border border-border bg-card p-2 text-card-foreground shadow-elev-lg">
      <span aria-live="polite" className="min-w-0 pl-1 text-xs font-semibold tabular-nums lg:text-sm">{selected.size} seleccionados</span>
      <div className="flex shrink-0 items-center gap-1">
        <Button variant="outline" className="h-11 gap-1.5 px-2 text-xs lg:px-3 lg:text-sm admin-touch" disabled={exporting} onClick={exportExcel}>{exporting ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Download />}Exportar a Excel</Button>
        <Button variant="ghost" size="icon" className="h-11 w-11" onClick={onClear} aria-label="Quitar selección" title="Quitar selección"><X /></Button>
      </div>
    </div>
  </motion.div>}</AnimatePresence>;
}