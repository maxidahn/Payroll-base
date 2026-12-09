import { useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  LayoutGrid,
  List,
  MoreHorizontal,
  Printer,
  Rows3,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmployeeSearchSelect, type EmployeeOption } from '@/components/EmployeeSearchSelect';
import { cn } from '@/lib/utils';

export type PayrollViewMode = 'table' | 'cards' | 'compact' | 'excel';
export type PayrollPaymentFilter = 'all' | 'pending' | 'paid';

interface PayrollToolbarProps {
  branches: string[];
  employees: EmployeeOption[];
  selectedBranch: string;
  selectedEmployeeId: string;
  paymentFilter: PayrollPaymentFilter;
  viewMode: PayrollViewMode;
  visibleCount: number;
  totalCount: number;
  pendingCount: number;
  onBranchChange: (value: string) => void;
  onEmployeeChange: (value: string) => void;
  onPaymentFilterChange: (value: PayrollPaymentFilter) => void;
  onViewModeChange: (value: PayrollViewMode) => void;
  onBulkPayment: () => void;
  onPrintReceipts: () => void | Promise<void>;
  onExportExcel: () => void | Promise<void>;
}

const viewOptions: { value: PayrollViewMode; label: string; icon: typeof LayoutGrid }[] = [
  { value: 'cards', label: 'Tarjetas', icon: LayoutGrid },
  { value: 'table', label: 'Tabla', icon: Rows3 },
  { value: 'compact', label: 'Compacta', icon: List },
  { value: 'excel', label: 'Planilla Excel', icon: FileSpreadsheet },
];

const paymentOptions: { value: PayrollPaymentFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'paid', label: 'Pagados' },
];

export function PayrollToolbar({
  branches,
  employees,
  selectedBranch,
  selectedEmployeeId,
  paymentFilter,
  viewMode,
  visibleCount,
  totalCount,
  pendingCount,
  onBranchChange,
  onEmployeeChange,
  onPaymentFilterChange,
  onViewModeChange,
  onBulkPayment,
  onPrintReceipts,
  onExportExcel,
}: PayrollToolbarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters = Number(selectedBranch !== 'all') + Number(paymentFilter !== 'all');
  const currentView = viewOptions.find((option) => option.value === viewMode) ?? viewOptions[0];
  const CurrentViewIcon = currentView.icon;

  return (
    <section aria-label="Búsqueda, filtros y acciones de nómina" className="rounded-xl border border-border bg-card p-4 shadow-elev-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">Buscar y filtrar</h2>
        </div>
        <p aria-live="polite" className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {visibleCount} de {totalCount} empleados
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(180px,0.85fr)_minmax(240px,1.15fr)_minmax(300px,1fr)] lg:items-end">
        <div id="payroll-mobile-branch" className={cn('min-w-0 lg:block', !filtersOpen && 'hidden')}>
          <label htmlFor="payroll-branch-filter" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Building2 className="h-3.5 w-3.5" />
            Sucursal
          </label>
          <Select value={selectedBranch} onValueChange={onBranchChange}>
            <SelectTrigger id="payroll-branch-filter" className="h-11 w-full admin-touch admin-field">
              <SelectValue placeholder="Todas las sucursales" />
            </SelectTrigger>
            <SelectContent className="rounded-xl shadow-elev-lg">
              <SelectItem value="all">Todas las sucursales</SelectItem>
              {branches.map((branch) => (
                <SelectItem key={branch} value={branch}>{branch}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="order-first min-w-0 lg:order-none">
          <div className="mb-1.5 hidden items-center gap-1.5 text-xs font-medium text-muted-foreground lg:flex">
            <User className="h-3.5 w-3.5" />
            Empleado
          </div>
          <EmployeeSearchSelect
            employees={employees}
            value={selectedEmployeeId}
            onValueChange={onEmployeeChange}
            placeholder="Buscar empleado..."
            showAllOption
            allOptionLabel="Todos los empleados"
            className="w-full space-y-0 [&>div>div]:h-11 [&_button]:flex [&_button]:h-11 [&_button]:w-8 [&_button]:items-center [&_button]:justify-center [&_input]:text-base lg:[&_input]:text-sm"
          />
        </div>

        <fieldset id="payroll-mobile-payment" className={cn('min-w-0 lg:block', !filtersOpen && 'hidden')}>
          <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Estado de pago</legend>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Filtrar por estado de pago">
            {paymentOptions.map((option) => (
              <Button
                key={option.value}
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={paymentFilter === option.value}
                onClick={() => onPaymentFilterChange(option.value)}
                className={cn(
                  'h-11 min-w-0 rounded-lg px-2 text-xs admin-touch lg:h-9',
                  paymentFilter === option.value
                    ? 'bg-background text-foreground shadow-elev-sm hover:bg-background'
                    : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
                )}
              >
                {paymentFilter === option.value && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                <span className="truncate">{option.label}</span>
              </Button>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 lg:mt-4 lg:justify-between lg:border-t lg:border-border lg:pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={() => setFiltersOpen((open) => !open)}
          aria-expanded={filtersOpen}
          aria-controls="payroll-mobile-branch payroll-mobile-payment"
          className="h-11 flex-1 gap-2 admin-touch lg:hidden"
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filtros
          {activeFilters > 0 && <span className="text-primary tabular-nums">({activeFilters})</span>}
          <ChevronDown className={cn('h-3.5 w-3.5', filtersOpen && 'rotate-180')} />
        </Button>
        {pendingCount > 0 ? (
          <Button type="button" onClick={onBulkPayment} className="order-last h-11 w-full gap-2 admin-touch lg:order-none lg:w-auto">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Pago masivo</span>
            <span className="rounded-lg bg-primary-foreground/15 px-2 py-0.5 text-xs tabular-nums">
              {pendingCount} pendientes
            </span>
          </Button>
        ) : <div className="hidden lg:block" />}

        <div className="flex flex-1 items-center gap-2 lg:ml-auto lg:flex-none">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="hidden h-11 min-w-0 gap-2 admin-touch lg:flex" aria-label={`Modo de vista: ${currentView.label}`}>
                <CurrentViewIcon className="h-4 w-4 shrink-0" />
                <span className="truncate">{currentView.label}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl shadow-elev-lg">
              <DropdownMenuLabel>Modo de vista</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={viewMode} onValueChange={(value) => onViewModeChange(value as PayrollViewMode)}>
                {viewOptions.map((option) => {
                  const Icon = option.icon;
                  return (
                    <DropdownMenuRadioItem key={option.value} value={option.value} className="min-h-11 gap-2 rounded-lg lg:min-h-9">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      {option.label}
                    </DropdownMenuRadioItem>
                  );
                })}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="h-11 w-full gap-2 admin-touch lg:w-auto">
                <MoreHorizontal className="h-4 w-4" />
                Más acciones
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl shadow-elev-lg">
              <div className="lg:hidden">
                <DropdownMenuLabel>Modo de vista</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={viewMode} onValueChange={(value) => onViewModeChange(value as PayrollViewMode)}>
                  {viewOptions.map((option) => {
                    const Icon = option.icon;
                    return (
                      <DropdownMenuRadioItem key={option.value} value={option.value} className="min-h-11 gap-2 rounded-lg">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        {option.label}
                      </DropdownMenuRadioItem>
                    );
                  })}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
              </div>
              <DropdownMenuLabel>Imprimir y exportar</DropdownMenuLabel>
              <DropdownMenuItem disabled={visibleCount === 0} onSelect={onPrintReceipts} className="min-h-11 gap-2 rounded-lg lg:min-h-9">
                <Printer className="h-4 w-4" />
                Imprimir recibos
              </DropdownMenuItem>
              {viewMode === 'excel' && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={onExportExcel} className="min-h-11 gap-2 rounded-lg lg:min-h-9">
                    <Download className="h-4 w-4" />
                    Exportar .xlsx
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => window.print()} className="min-h-11 gap-2 rounded-lg lg:min-h-9">
                    <Printer className="h-4 w-4" />
                    Imprimir planilla
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </section>
  );
}
