import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Building2, Loader2, CheckCircle2 } from 'lucide-react';
import { ProcessingOverlay } from '@/components/ui/processing-overlay';

export interface BulkPayrollItem {
  id: string;
  employee_id: string;
  total_pagar: number;
  pagado: boolean;
  employees: {
    nombre: string;
    apellido: string;
    sucursal: string;
  };
}

interface BulkPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: BulkPayrollItem[];
  selectedBranch: string;
  periodLabel: string;
  onConfirm: (payrollIds: string[]) => Promise<void>;
}

const formatCurrency = (n: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(n);

export const BulkPaymentDialog = ({
  open,
  onOpenChange,
  items,
  selectedBranch,
  periodLabel,
  onConfirm,
}: BulkPaymentDialogProps) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [processing, setProcessing] = useState(false);

  const pendingItems = useMemo(() => items.filter(i => !i.pagado), [items]);

  // Initialize selection when dialog opens
  const handleOpenChange = (next: boolean) => {
    if (next) {
      setSelectedIds(new Set(pendingItems.map(i => i.id)));
    }
    onOpenChange(next);
  };

  const allSelected = pendingItems.length > 0 && selectedIds.size === pendingItems.length;
  const someSelected = selectedIds.size > 0 && selectedIds.size < pendingItems.length;

  const toggleAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(pendingItems.map(i => i.id)));
  };

  const toggleOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const totalSelected = useMemo(
    () => pendingItems.filter(i => selectedIds.has(i.id)).reduce((acc, i) => acc + Number(i.total_pagar || 0), 0),
    [pendingItems, selectedIds],
  );

  const totalAll = useMemo(
    () => pendingItems.reduce((acc, i) => acc + Number(i.total_pagar || 0), 0),
    [pendingItems],
  );

  const paidCount = items.length - pendingItems.length;

  const handleConfirm = async () => {
    if (selectedIds.size === 0) return;
    setProcessing(true);
    try {
      await onConfirm(Array.from(selectedIds));
      onOpenChange(false);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <>
    <ProcessingOverlay open={processing} title="Procesando pagos..." description="Estamos registrando los pagos seleccionados. No cierres esta ventana." />
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl flex flex-col rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            Pago masivo {selectedBranch !== 'all' ? `— ${selectedBranch}` : '— Todas las sucursales'}
          </DialogTitle>
          <DialogDescription>
            Periodo {periodLabel}. Selecciona las nóminas que quieras marcar como pagadas.
          </DialogDescription>
        </DialogHeader>

        {/* Summary */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Pendientes</p>
            <p className="text-lg font-bold text-foreground">{pendingItems.length}</p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">Ya pagadas</p>
            <p className="text-lg font-bold text-foreground">{paidCount}</p>
          </div>
          <div className="rounded-lg border bg-primary/5 p-3">
            <p className="text-xs text-muted-foreground">Total pendiente</p>
            <p className="text-lg font-bold text-primary">{formatCurrency(totalAll)}</p>
          </div>
        </div>

        {pendingItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <CheckCircle2 className="h-10 w-10 text-primary mb-2" />
            <p className="text-sm font-medium text-foreground">Todas las nóminas ya están pagadas</p>
            <p className="text-xs text-muted-foreground">No hay pagos pendientes para esta selección.</p>
          </div>
        ) : (
          <>
            {/* Header row */}
            <div className="flex items-center justify-between px-3 py-2 border-y bg-muted/20">
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox className="admin-checkbox"
                  checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                />
                <span className="text-xs font-medium text-foreground">
                  {selectedIds.size} de {pendingItems.length} seleccionadas
                </span>
              </label>
              <span className="text-xs text-muted-foreground">Monto</span>
            </div>

            {/* Scrollable list */}
            <ScrollArea className="flex-1 max-h-[40vh] pr-2">
              <div className="space-y-1">
                {pendingItems.map(item => {
                  const checked = selectedIds.has(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        checked ? 'bg-primary/5 border-primary/30' : 'hover:bg-muted/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Checkbox className="admin-checkbox" checked={checked} onCheckedChange={() => toggleOne(item.id)} />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {item.employees.nombre} {item.employees.apellido}
                          </p>
                          <Badge variant="outline" className="text-[10px] mt-0.5">
                            {item.employees.sucursal}
                          </Badge>
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-foreground tabular-nums whitespace-nowrap">
                        {formatCurrency(Number(item.total_pagar || 0))}
                      </span>
                    </label>
                  );
                })}
              </div>
            </ScrollArea>
          </>
        )}

        <DialogFooter className="flex-col sm:flex-row gap-2 sm:items-center sm:justify-between border-t pt-4">
          <div className="text-sm">
            <span className="text-muted-foreground">Total a pagar: </span>
            <span className="font-bold text-foreground">{formatCurrency(totalSelected)}</span>
          </div>
          <div className="flex gap-2">
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => onOpenChange(false)} disabled={processing}>
              Cancelar
            </Button>
            <Button className="admin-touch rounded-lg" onClick={handleConfirm} disabled={selectedIds.size === 0 || processing}>
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Procesando...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Marcar {selectedIds.size} como pagadas
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
};
