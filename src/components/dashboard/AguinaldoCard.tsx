import { useState } from 'react';
import { Gift, ChevronRight, CircleCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { StatusIndicator } from '@/components/admin/StatusIndicator';

export interface AguinaldoItem {
  id: string;
  aguinaldo?: number | null;
  aguinaldo_pagado?: boolean | null;
  pagado?: boolean | null;
  employees: { nombre: string; apellido?: string | null; puesto?: string | null; sucursal?: string | null };
}

const money = (n: number) => `$${Number(n || 0).toLocaleString('es-MX')}`;
const isPaid = (i: AguinaldoItem) => !!i.aguinaldo_pagado || !!i.pagado;

/**
 * Tarjeta con el monto de aguinaldos del período y ventana con el detalle por empleado.
 * Solo presentación: el pago lo hace el manejador existente de la página (onPay).
 */
export function AguinaldoCard<T extends AguinaldoItem>({ items, processingId, onPay }: {
  items: T[]; processingId: string | null; onPay: (item: T) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const rows = items.filter(i => Number(i.aguinaldo) > 0)
    .sort((a, b) => Number(isPaid(a)) - Number(isPaid(b)) || a.employees.nombre.localeCompare(b.employees.nombre, 'es'));
  if (rows.length === 0) return null;
  const total = rows.reduce((s, i) => s + Number(i.aguinaldo), 0);
  const pending = rows.filter(i => !isPaid(i));
  const pendingTotal = pending.reduce((s, i) => s + Number(i.aguinaldo), 0);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className="flex min-h-16 w-full items-center gap-4 rounded-xl border border-border bg-card p-4 text-left shadow-elev-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none lg:p-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-warm/10 text-warm"><Gift className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-muted-foreground">Aguinaldos del período</span>
          <span className="block text-2xl font-bold tabular-nums text-foreground">{money(total)}</span>
          <span className="block text-xs text-muted-foreground tabular-nums">
            {pending.length > 0 ? `${money(pendingTotal)} por pagar a ${pending.length} de ${rows.length} empleados` : `Pagados a ${rows.length} empleados`}
          </span>
        </span>
        <span className="hidden text-sm font-medium text-primary sm:block">Ver por empleado</span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>

      <Dialog open={open} onOpenChange={o => { setOpen(o); if (!o) setConfirming(null); }}>
        <DialogContent className="max-h-[88dvh] max-w-lg overflow-y-auto rounded-xl">
          <DialogHeader>
            <DialogTitle>Aguinaldos por empleado</DialogTitle>
            <DialogDescription>
              {money(total)} en total · {pending.length > 0 ? `${money(pendingTotal)} por pagar` : 'todo pagado'}. Puedes pagar solo el aguinaldo y dejar la quincena para después.
            </DialogDescription>
          </DialogHeader>
          <ul className="divide-y divide-border border-y border-border">
            {rows.map(item => {
              const paid = isPaid(item);
              const name = `${item.employees.nombre} ${item.employees.apellido || ''}`.trim();
              const busy = processingId === item.id;
              return (
                <li key={item.id} className="py-3">
                  <div className="flex min-h-11 items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{name}</p>
                      <p className="truncate text-xs text-muted-foreground">{[item.employees.puesto, item.employees.sucursal].filter(Boolean).join(' · ')}</p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">{money(Number(item.aguinaldo))}</p>
                    {paid
                      ? <span className="flex w-24 shrink-0 justify-end"><StatusIndicator tone="primary"><CircleCheck className="h-3.5 w-3.5" />Pagado</StatusIndicator></span>
                      : <Button type="button" className="h-11 w-24 shrink-0 rounded-lg" disabled={busy || confirming === item.id} aria-label={`Pagar aguinaldo de ${name}`} onClick={() => setConfirming(item.id)}>{busy ? 'Pagando…' : 'Pagar'}</Button>}
                  </div>
                  {confirming === item.id && !paid && (
                    <div role="alertdialog" aria-label={`Confirmar pago de aguinaldo de ${name}`} className="mt-3 rounded-lg border border-warm/30 bg-warm/5 p-3">
                      <p className="text-sm">¿Registrar el pago de <strong className="tabular-nums">{money(Number(item.aguinaldo))}</strong> de aguinaldo a {name}? La quincena queda pendiente, sin el aguinaldo.</p>
                      <div className="mt-3 flex gap-2">
                        <Button type="button" variant="outline" className="h-11 flex-1 rounded-lg" disabled={busy} onClick={() => setConfirming(null)}>Cancelar</Button>
                        <Button type="button" className="h-11 flex-1 rounded-lg" disabled={busy} onClick={async () => { await onPay(item); setConfirming(null); }}>{busy ? 'Pagando…' : 'Confirmar pago'}</Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
