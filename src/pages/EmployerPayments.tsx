import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Landmark, Pencil, Trash2, FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { PageHeader } from '@/components/admin/PageHeader';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { ErrorState } from '@/components/admin/ErrorState';
import { EmptyState } from '@/components/admin/EmptyState';
import { RecordList } from '@/components/admin/RecordList';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { QuickSheet, QuickDetails, FilterChips } from '@/components/admin/QuickSheet';
import { EmployerPaymentForm, EMPLOYER_PAYMENTS_BUCKET, type EmployerPayment, type PaymentEmployee } from '@/components/employer-payments/EmployerPaymentForm';
import { INSTITUCIONES, institucionLabel, receiptPeriodLabel } from '@/lib/employerPaymentSplit';
import { parseLocalDate } from '@/lib/localDate';
import { openPrivateFile } from '@/lib/privateStorage';
import { SCREEN_QUERY } from '@/lib/queryKeys';

const PAYMENTS_KEY = ['admin', 'employer-payments'] as const;
const EMPLOYEES_KEY = ['admin', 'employer-payments', 'employees'] as const;
const SELECT_CLASS = 'h-11 rounded-lg border border-input bg-background px-3 text-base lg:h-9 lg:text-sm';
const money = (n: number) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fecha = (d: string) => parseLocalDate(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
const TONE = { imss: 'primary', gobierno: 'warm', sat: 'muted' } as const;
type InstFilter = 'todas' | 'imss' | 'gobierno' | 'sat';

export default function EmployerPayments() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const inst = (['imss', 'gobierno', 'sat'].includes(params.get('institucion') || '') ? params.get('institucion') : 'todas') as InstFilter;
  const mes = params.get('mes') || '';
  const setParam = (key: string, value: string) => setParams(prev => { const n = new URLSearchParams(prev); if (value) n.set(key, value); else n.delete(key); return n; }, { replace: true });

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EmployerPayment | null>(null);
  const [detail, setDetail] = useState<EmployerPayment | null>(null);
  const [toDelete, setToDelete] = useState<EmployerPayment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const payments = useQuery({
    queryKey: PAYMENTS_KEY, ...SCREEN_QUERY,
    queryFn: async () => {
      const { data, error } = await supabase.from('employer_payments')
        .select('*, employer_payment_allocations(employee_id, monto, salario_declarado, employees(nombre, apellido))')
        .order('fecha_pago', { ascending: false }).order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as EmployerPayment[];
    },
  });
  const employees = useQuery({
    queryKey: EMPLOYEES_KEY, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('employees')
        .select('id, nombre, apellido, puesto, sucursal, salario_mensual, salario_declarado_imss')
        .eq('activo', true).eq('sin_nomina', false).order('nombre');
      if (error) throw error;
      return (data || []) as PaymentEmployee[];
    },
  });

  const all = payments.data || [];
  const meses = useMemo(() => [...new Set(all.map(p => p.periodo_recibo.slice(0, 7)))].sort().reverse(), [all]);
  const byMonth = useMemo(() => all.filter(p => !mes || p.periodo_recibo.startsWith(mes)), [all, mes]);
  const rows = useMemo(() => byMonth.filter(p => inst === 'todas' || p.institucion === inst), [byMonth, inst]);
  const totalDe = (i: string) => byMonth.filter(p => p.institucion === i).reduce((a, p) => a + Number(p.total), 0);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: PAYMENTS_KEY });
    qc.invalidateQueries({ queryKey: ['employer-contributions'] });
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    const { error } = await supabase.from('employer_payments').delete().eq('id', toDelete.id);
    if (error) toast.error('No se pudo eliminar el pago', { description: error.message });
    else {
      if (toDelete.comprobante_path) await supabase.storage.from(EMPLOYER_PAYMENTS_BUCKET).remove([toDelete.comprobante_path]);
      toast.success('Pago eliminado');
      setDetail(null); refresh();
    }
    setDeleting(false); setToDelete(null);
  };

  const openNew = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (p: EmployerPayment) => { setDetail(null); setEditing(p); setFormOpen(true); };
  const canDelete = isAdmin;
  const actionsFor = (p: EmployerPayment) => [
    ...(p.comprobante_path ? [{ label: 'Ver comprobante', icon: FileText, onClick: () => openPrivateFile(p.comprobante_path, EMPLOYER_PAYMENTS_BUCKET) }] : []),
    { label: 'Corregir', icon: Pencil, onClick: () => openEdit(p) },
    ...(canDelete ? [{ label: 'Eliminar', icon: Trash2, onClick: () => setToDelete(p), destructive: true }] : []),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pagos patronales"
        description="Pagos de la empresa ante IMSS, Gobierno y SAT. Se muestran en el recibo de la segunda quincena y no cambian lo que cobra el empleado."
        actions={<Button className="h-11 w-full rounded-lg lg:w-auto" onClick={openNew} disabled={!employees.data}><Plus className="mr-2 h-4 w-4" />Registrar pago</Button>}
      />

      {payments.isLoading ? <PageSkeleton /> : payments.isError ? (
        <ErrorState message="No se pudieron cargar los pagos patronales" onRetry={() => payments.refetch()} />
      ) : all.length === 0 ? (
        <EmptyState icon={Landmark} title="Aún no hay pagos registrados" text="Registra el primer pago tomando una foto del comprobante." action={<Button className="h-11 rounded-lg" onClick={openNew} disabled={!employees.data}><Plus className="mr-2 h-4 w-4" />Registrar pago</Button>} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 lg:gap-3">
            {INSTITUCIONES.map(i => (
              <div key={i.value} className="min-w-0 rounded-xl border border-border bg-card p-3 shadow-elev-sm lg:p-4">
                <p className="truncate text-xs font-medium text-muted-foreground">{i.label}{mes ? ` · ${receiptPeriodLabel(mes)}` : ''}</p>
                <p className="mt-1 truncate text-sm font-bold tabular-nums lg:text-xl">{money(totalDe(i.value))}</p>
              </div>
            ))}
          </div>

          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <FilterChips<InstFilter> label="Filtrar por institución" value={inst} onChange={v => setParam('institucion', v === 'todas' ? '' : v)}
              options={[{ value: 'todas', label: 'Todas', count: byMonth.length }, ...INSTITUCIONES.map(i => ({ value: i.value, label: i.label, count: byMonth.filter(p => p.institucion === i.value).length }))]} />
            <select aria-label="Mes del recibo" className={SELECT_CLASS} value={mes} onChange={e => setParam('mes', e.target.value)}>
              <option value="">Todos los meses</option>
              {meses.map(m => <option key={m} value={m}>{receiptPeriodLabel(m)}</option>)}
            </select>
          </div>

          <RecordList<EmployerPayment>
            rows={rows} rowKey={p => p.id} label={p => `${institucionLabel(p.institucion)} ${fecha(p.fecha_pago)}`}
            empty="No hay pagos con estos filtros." initialSort={{ key: 'fecha', direction: 'desc' }}
            onRowClick={setDetail} actions={actionsFor}
            mobile={p => (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{institucionLabel(p.institucion)}</p>
                  <p className="truncate text-xs text-muted-foreground">Recibo de {receiptPeriodLabel(p.periodo_recibo)} · pagado {fecha(p.fecha_pago)}</p>
                  <p className="text-xs text-muted-foreground">{p.employer_payment_allocations.length} empleados</p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">{money(p.total)}</p>
              </div>
            )}
            columns={[
              { key: 'institucion', label: 'Institución', value: p => institucionLabel(p.institucion), render: p => <StatusIndicator tone={TONE[p.institucion]}>{institucionLabel(p.institucion)}</StatusIndicator> },
              { key: 'recibo', label: 'Recibo', value: p => p.periodo_recibo, render: p => <span className="capitalize">{receiptPeriodLabel(p.periodo_recibo)}</span> },
              { key: 'fecha', label: 'Fecha de pago', value: p => p.fecha_pago, render: p => fecha(p.fecha_pago) },
              { key: 'folio', label: 'Folio', value: p => p.folio || '', render: p => <span className="break-all text-muted-foreground">{p.folio || '—'}</span> },
              { key: 'empleados', label: 'Empleados', value: p => p.employer_payment_allocations.length, className: 'text-right tabular-nums' },
              { key: 'total', label: 'Importe', value: p => Number(p.total), render: p => <span className="font-semibold tabular-nums">{money(p.total)}</span>, className: 'text-right' },
            ]}
          />
        </>
      )}

      <QuickSheet open={!!detail} onClose={() => setDetail(null)} title={detail ? `${institucionLabel(detail.institucion)} · ${money(detail.total)}` : ''} description={detail ? `Recibo de la segunda quincena de ${receiptPeriodLabel(detail.periodo_recibo)}` : undefined}>
        {detail && <>
          <QuickDetails items={[
            ['Fecha de pago', fecha(detail.fecha_pago)],
            ['Periodo que cubre', detail.periodo_cubierto || '—'],
            ['Folio', detail.folio || '—'],
            ['Reparto', detail.distribuir_todos ? 'Entre todos los empleados' : `${detail.employer_payment_allocations.length} empleados seleccionados`],
          ]} />
          {detail.conceptos?.length > 0 && <>
            <h3 className="mt-6 text-sm font-semibold">Conceptos</h3>
            <ul className="mt-2 divide-y divide-border border-y border-border text-sm">
              {detail.conceptos.map((c, i) => <li key={i} className="flex justify-between gap-3 py-2.5"><span className="min-w-0 break-words">{c.concepto}</span><span className="shrink-0 tabular-nums">{money(c.monto)}</span></li>)}
            </ul>
          </>}
          <h3 className="mt-6 text-sm font-semibold">Reparto por empleado</h3>
          <ul className="mt-2 divide-y divide-border border-y border-border text-sm">
            {[...detail.employer_payment_allocations].sort((a, b) => (a.employees?.nombre || '').localeCompare(b.employees?.nombre || '', 'es')).map(a => (
              <li key={a.employee_id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0"><span className="block truncate">{a.employees?.nombre} {a.employees?.apellido}</span><span className="block text-xs text-muted-foreground">Declarado {money(a.salario_declarado)}</span></span>
                <span className="shrink-0 font-medium tabular-nums">{money(a.monto)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-col gap-2">
            {detail.comprobante_path && <Button variant="outline" className="h-11 rounded-lg" onClick={() => openPrivateFile(detail.comprobante_path, EMPLOYER_PAYMENTS_BUCKET)}><FileText className="mr-2 h-4 w-4" />Ver comprobante</Button>}
            <Button variant="outline" className="h-11 rounded-lg" onClick={() => openEdit(detail)}><Pencil className="mr-2 h-4 w-4" />Corregir</Button>
            {canDelete && <Button variant="ghost" className="h-11 rounded-lg text-destructive hover:text-destructive" onClick={() => setToDelete(detail)}><Trash2 className="mr-2 h-4 w-4" />Eliminar</Button>}
          </div>
        </>}
      </QuickSheet>

      <EmployerPaymentForm open={formOpen} onClose={() => setFormOpen(false)} onSaved={refresh} employees={employees.data || []} payment={editing} existing={all} />

      <AlertDialog open={!!toDelete} onOpenChange={o => { if (!o && !deleting) setToDelete(null); }}>
        <AlertDialogContent className="rounded-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este pago?</AlertDialogTitle>
            <AlertDialogDescription>Se borrarán el pago de {toDelete ? institucionLabel(toDelete.institucion) : ''} por {toDelete ? money(toDelete.total) : ''}, su reparto y el comprobante. Dejará de aparecer en los recibos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-lg" disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="h-11 rounded-lg bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deleting} onClick={e => { e.preventDefault(); confirmDelete(); }}>{deleting ? 'Eliminando…' : 'Eliminar'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
