import { memo, useState } from 'react';
import { Eye, Printer, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { historyMoney, historyDate, periodLabel } from '@/lib/historyView';

interface Payment {
  id: string; periodo: string; total_pagar: number; fecha_pago: string;
  employees: { nombre: string; apellido: string; sucursal?: string } | null;
}
type Key = 'empleado' | 'sucursal' | 'monto' | 'fecha';

const typedMemo: <C>(component: C) => C = memo;

// Filas memoizadas: con manejadores de identidad fija solo se redibuja la fila cuyo pago cambia.
const PaymentRow = typedMemo(function PaymentRow<T extends Payment>({ payment, busy, onOpen, onDetail, onPrint }: {
  payment: T; busy: boolean; onOpen: (payment: T) => void; onDetail: (payment: T) => void; onPrint: (payment: T) => void;
}) {
  return <tr onClick={() => onOpen(payment)} className="cursor-pointer hover:bg-muted/40">
    <td className="break-words px-4 py-3 font-medium">{payment.employees?.nombre} {payment.employees?.apellido}</td>
    <td className="px-3 py-3 text-muted-foreground">{payment.employees?.sucursal ?? '—'}</td>
    <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{historyMoney(Number(payment.total_pagar))}</td>
    <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{historyDate(payment.fecha_pago)}</td>
    <td className="px-4 py-3" onClick={e => e.stopPropagation()}><div className="flex justify-end gap-1">
      <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Ver detalle de ${payment.employees?.nombre}`} title="Ver detalle" onClick={() => onDetail(payment)}><Eye className="h-4 w-4" /></Button>
      <Button variant="outline" size="sm" className="gap-1.5 rounded-lg" disabled={busy} onClick={() => onPrint(payment)}><Printer className="h-4 w-4" />Recibo</Button>
    </div></td>
  </tr>;
});

const PaymentItem = typedMemo(function PaymentItem<T extends Payment>({ payment, onOpen }: { payment: T; onOpen: (payment: T) => void }) {
  return <li>
    <button type="button" onClick={() => onOpen(payment)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
      <div className="min-w-0 flex-1"><p className="truncate font-semibold">{payment.employees?.nombre} {payment.employees?.apellido}</p><p className="truncate text-xs text-muted-foreground">{payment.employees?.sucursal ?? '—'} · {historyDate(payment.fecha_pago)}</p></div>
      <span className="shrink-0 font-semibold tabular-nums">{historyMoney(Number(payment.total_pagar))}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  </li>;
});

/** Pagos de una página ya cargada: lista en móvil, tabla ordenable en escritorio. Solo presentación. */
export default function HistoryPayments<T extends Payment>({ payments, grouped, printing, onDetail, onPrint, onOpen }: {
  payments: T[]; grouped: boolean; printing: string | null; onDetail: (payment: T) => void; onPrint: (payment: T) => void; onOpen?: (payment: T) => void;
}) {
  const [sort, setSort] = useState<SortState<Key> | null>(null);
  const value = (p: T, k: Key) => k === 'empleado' ? `${p.employees?.nombre} ${p.employees?.apellido}` : k === 'sucursal' ? p.employees?.sucursal ?? '' : k === 'monto' ? Number(p.total_pagar) : p.fecha_pago;
  const sorted = (rows: T[]) => !sort ? rows : [...rows].sort((a, b) => compareValues(value(a, sort.key), value(b, sort.key)) * (sort.direction === 'asc' ? 1 : -1));
  const onSort = (k: Key) => setSort(s => toggleSort(s ?? { key: k, direction: 'desc' }, k));
  const s = sort ?? { key: 'fecha' as Key, direction: 'desc' as const };
  const periods = Array.from(new Set(payments.map(payment => payment.periodo)));
  const groups = grouped ? periods.map(period => ({ period, rows: payments.filter(payment => payment.periodo === period) })) : [{ period: '', rows: payments }];
  const open = onOpen ?? onDetail;
  return <div className="space-y-6">{groups.map(group => <section key={group.period}>
    {grouped && <h3 className="mb-3 text-sm font-semibold">{periodLabel(group.period)}</h3>}
    <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:block">
      <table className="w-full text-sm">
        <thead className="border-b border-border bg-muted/40"><tr>
          <SortHeader sort={s} sortKey="empleado" onSort={onSort} className="pl-4">Empleado</SortHeader>
          <SortHeader sort={s} sortKey="sucursal" onSort={onSort}>Sucursal</SortHeader>
          <SortHeader sort={s} sortKey="monto" onSort={onSort} className="text-right">Pago neto</SortHeader>
          <SortHeader sort={s} sortKey="fecha" onSort={onSort}>Fecha de pago</SortHeader>
          <th scope="col" className="h-11 px-4 text-right text-xs font-medium text-muted-foreground">Acciones</th>
        </tr></thead>
        <tbody className="divide-y divide-border">{sorted(group.rows).map(payment => <PaymentRow key={payment.id} payment={payment} busy={printing !== null} onOpen={open} onDetail={onDetail} onPrint={onPrint} />)}</tbody>
      </table>
    </div>
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:hidden">{group.rows.map(payment => <PaymentItem key={payment.id} payment={payment} onOpen={open} />)}</ul>
  </section>)}</div>;
}
