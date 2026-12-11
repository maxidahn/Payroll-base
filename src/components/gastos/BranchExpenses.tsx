import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Wallet, Loader2, Pencil, Trash2, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm } from '@/hooks/useConfirm';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/admin/PageHeader';
import { EmptyState } from '@/components/admin/EmptyState';
import { QuickSheet, QuickDetails, FilterChips } from '@/components/admin/QuickSheet';
import TicketDocumentViewer from '@/components/portal/TicketDocumentViewer';
import BranchExpenseForm, { type BranchExpense } from './BranchExpenseForm';
import { parseLocalDate } from '@/lib/localDate';
import { BRANCH_EXPENSES_BUCKET, METODOS_PAGO, liderPuedeEliminar, mesActualMx, mesLabel, mesesRecientes, metodoCorto, metodoLabel, rangoMes, resumenGastos, resumenPorSucursal } from '@/lib/branchExpenses';

const SELECT_CLASS = 'h-11 min-w-0 rounded-lg border border-input bg-background px-3 text-base lg:h-9 lg:text-sm';
const db = supabase as any;
const money = (n: number) => n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
const fechaCorta = (f: string) => parseLocalDate(f).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
const TODO = 'todo';
const TODAS = 'todas';

/** Lee todas las filas del período en páginas, para que los totales nunca se trunquen. */
async function leerGastos(mes: string, sucursal: string | null): Promise<BranchExpense[]> {
  const out: BranchExpense[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from('branch_expenses').select('*').order('fecha', { ascending: false }).order('created_at', { ascending: false }).range(from, from + 999);
    if (mes !== TODO) { const r = rangoMes(mes); q = q.gte('fecha', r.desde).lt('fecha', r.hasta); }
    if (sucursal) q = q.eq('sucursal', sucursal);
    const { data, error } = await q;
    if (error) throw error;
    out.push(...(data || []).map((d: any) => ({ ...d, monto: Number(d.monto) })));
    if (!data || data.length < 1000) return out;
  }
}

function Tarjeta({ label, value, nota, destacado }: { label: string; value: string; nota?: string; destacado?: boolean }) {
  return <div className={`min-w-0 rounded-xl border p-4 ${destacado ? 'border-primary/30 bg-primary/5' : 'border-border bg-card'}`}>
    <p className="text-xs font-medium text-muted-foreground">{label}</p>
    <p className="mt-1 break-words text-xl font-bold tabular-nums text-foreground">{value}</p>
    {nota && <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>}
  </div>;
}

function Detalle({ gasto }: { gasto: BranchExpense }) {
  const [doc, setDoc] = useState<{ titulo: string; url: string; pdf: boolean } | null>(null);
  const [cargando, setCargando] = useState('');
  const ver = async (titulo: string, path: string) => {
    setCargando(titulo);
    const { data, error } = await supabase.storage.from(BRANCH_EXPENSES_BUCKET).createSignedUrl(path, 600);
    setCargando('');
    if (error || !data?.signedUrl) { toast.error('No se pudo abrir el archivo'); return; }
    setDoc({ titulo, url: data.signedUrl, pdf: path.toLowerCase().endsWith('.pdf') });
  };
  const boton = (titulo: string, path: string) => (
    <Button type="button" variant="outline" className="h-11 w-full justify-start rounded-lg" disabled={!!cargando} onClick={() => ver(titulo, path)}>
      {cargando === titulo ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" /> : <FileText className="mr-2 h-4 w-4" />}Ver {titulo.toLowerCase()}
    </Button>
  );
  return <>
    <QuickDetails items={[
      ['Sucursal', gasto.sucursal],
      ['Fecha', fechaCorta(gasto.fecha)],
      ['Monto', <b className="tabular-nums">{money(gasto.monto)}</b>],
      ['Método de pago', metodoLabel(gasto.metodo_pago)],
      ...(gasto.detalle ? [['Detalle', <span className="whitespace-pre-wrap">{gasto.detalle}</span>] as [React.ReactNode, React.ReactNode]] : []),
      ['Registró', gasto.registrado_por_nombre || '—'],
    ]} />
    <div className="mt-4 space-y-2">
      {gasto.ticket_caja_path && boton('Ticket de caja', gasto.ticket_caja_path)}
      {boton('Comprobante de gasto', gasto.comprobante_path)}
    </div>
    {doc && <div className="mt-4 space-y-2"><p className="text-sm font-semibold">{doc.titulo}</p><TicketDocumentViewer src={doc.url} pdf={doc.pdf} /></div>}
  </>;
}

/**
 * Estado de cuenta de gastos por sucursal.
 * `sucursalLider`: el líder ve y registra solo su sucursal; sin ella es la vista del administrador.
 */
export default function BranchExpenses({ sucursalLider }: { sucursalLider?: string }) {
  const { employeeId } = useAuth();
  const admin = !sucursalLider;
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const mesHoy = mesActualMx();
  const mes = params.get('mes') || mesHoy;
  const sucursalFiltro = admin ? (params.get('sucursal') || TODAS) : sucursalLider!;
  const metodo = params.get('metodo') || 'todos';
  const setParam = (k: string, v: string, def: string) => setParams(p => { const n = new URLSearchParams(p); if (v === def) n.delete(k); else n.set(k, v); return n; }, { replace: true });

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BranchExpense | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const sucursalesQ = useQuery({
    queryKey: ['gastos-sucursal', 'sucursales'], enabled: admin,
    queryFn: async () => { const { data, error } = await supabase.from('sucursales').select('nombre').eq('activo', true).order('nombre'); if (error) throw error; return (data || []).map((d: any) => d.nombre as string); },
  });
  const miSucursalQ = useQuery({
    queryKey: ['gastos-sucursal', 'mi-sucursal', employeeId], enabled: admin && !!employeeId,
    queryFn: async () => { const { data } = await supabase.from('employees').select('sucursal').eq('id', employeeId!).maybeSingle(); return ((data as any)?.sucursal as string) || ''; },
  });
  const sucursalConsulta = sucursalFiltro === TODAS ? null : sucursalFiltro;
  const gastosQ = useQuery({ queryKey: ['gastos-sucursal', 'lista', mes, sucursalConsulta], queryFn: () => leerGastos(mes, sucursalConsulta) });

  const gastos = gastosQ.data || [];
  const resumen = useMemo(() => resumenGastos(gastos), [gastos]);
  const porSucursal = useMemo(() => resumenPorSucursal(gastos), [gastos]);
  const visibles = useMemo(() => metodo === 'todos' ? gastos : gastos.filter(g => g.metodo_pago === metodo), [gastos, metodo]);
  const selected = gastos.find(g => g.id === selectedId) || null;
  const sucursales = sucursalesQ.data || [];
  const opcionesSucursal = [...new Set([...sucursales, ...(sucursalConsulta ? [sucursalConsulta] : [])])];
  const meses = [...new Set([...mesesRecientes(mesHoy), ...(mes !== TODO ? [mes] : [])])].sort().reverse();
  const recargar = () => qc.invalidateQueries({ queryKey: ['gastos-sucursal', 'lista'] });

  const puedeEliminar = (g: BranchExpense) => admin || liderPuedeEliminar(g, employeeId);
  const eliminar = async (g: BranchExpense) => {
    if (!await confirm(`Se eliminará el gasto «${g.proveedor}» por ${money(g.monto)} de ${g.sucursal}, junto con sus comprobantes.`, { title: 'Eliminar gasto', confirmLabel: 'Eliminar', destructive: true })) return;
    const { data, error } = await db.from('branch_expenses').delete().eq('id', g.id).select('id');
    if (error || !data?.length) { toast.error('No se pudo eliminar el gasto', { description: error?.message }); return; }
    await supabase.storage.from(BRANCH_EXPENSES_BUCKET).remove([g.comprobante_path, g.ticket_caja_path].filter(Boolean) as string[]);
    toast.success('Gasto eliminado'); setSelectedId(null); recargar();
  };

  const periodo = mes === TODO ? 'todo el historial' : mesLabel(mes);
  const botonNuevo = <Button className="h-11 w-full rounded-lg lg:h-10 lg:w-auto" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="mr-2 h-4 w-4" />Registrar gasto</Button>;

  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-5">
      <PageHeader
        title={admin ? 'Gastos de sucursal' : `Gastos · ${sucursalLider}`}
        description="Estado de cuenta de los gastos de cada sucursal: caja chica y todo lo que se retira de la caja."
        actions={botonNuevo}
        legacy={<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0"><h1 className="break-words text-2xl font-bold">Gastos · {sucursalLider}</h1><p className="mt-1 text-sm text-muted-foreground">Caja chica y todo lo que se retira de la caja de tu sucursal.</p></div>
          {botonNuevo}
        </div>}
      />

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        {admin && <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground">Sucursal
          <select className={SELECT_CLASS} value={sucursalFiltro} onChange={e => setParam('sucursal', e.target.value, TODAS)}>
            <option value={TODAS}>Todas las sucursales</option>
            {opcionesSucursal.map(s => <option key={s} value={s}>{s}</option>)}
          </select></label>}
        <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground">Período
          <select className={SELECT_CLASS} value={mes} onChange={e => setParam('mes', e.target.value, mesHoy)}>
            {meses.map(m => <option key={m} value={m}>{mesLabel(m)}</option>)}
            <option value={TODO}>Todo el historial</option>
          </select></label>
      </div>

      {gastosQ.isLoading ? (
        <div role="status" className="flex min-h-40 items-center justify-center text-sm text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin motion-reduce:animate-none" />Cargando gastos…</div>
      ) : gastosQ.isError ? (
        <EmptyState icon={Wallet} title="No se pudieron cargar los gastos" action={<Button variant="outline" className="h-11 rounded-lg" onClick={() => gastosQ.refetch()}>Reintentar</Button>} />
      ) : <>
        <section aria-label="Resumen del período" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tarjeta destacado label={`Total · ${periodo}`} value={money(resumen.total)} nota={`${resumen.cantidad} ${resumen.cantidad === 1 ? 'gasto' : 'gastos'}`} />
          <Tarjeta label="Retirado de caja" value={money(resumen.efectivo_caja)} nota="Efectivo de caja" />
          <Tarjeta label="Transferencias" value={money(resumen.transferencia)} />
          <Tarjeta label="Tarjeta de crédito" value={money(resumen.tarjeta_credito)} />
        </section>

        {admin && sucursalFiltro === TODAS && porSucursal.length > 0 && (
          <section aria-label="Estado de cuenta por sucursal" className="min-w-0 rounded-xl border border-border bg-card">
            <h2 className="border-b border-border px-4 py-3 text-base font-semibold">Por sucursal</h2>
            <ul className="divide-y divide-border">
              {porSucursal.map(s => (
                <li key={s.sucursal}>
                  <button type="button" onClick={() => setParam('sucursal', s.sucursal, TODAS)} className="flex min-h-14 w-full min-w-0 items-center gap-3 px-4 py-2 text-left hover:bg-muted/50">
                    <span className="min-w-0 flex-1"><span className="block break-words font-medium">{s.sucursal}</span>
                      <span className="block text-xs text-muted-foreground">{s.cantidad} {s.cantidad === 1 ? 'gasto' : 'gastos'} · Caja {money(s.efectivo_caja)} · Transf. {money(s.transferencia)} · T.C. {money(s.tarjeta_credito)}</span></span>
                    <span className="shrink-0 font-semibold tabular-nums">{money(s.total)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <FilterChips label="Método de pago" value={metodo} onChange={v => setParam('metodo', v, 'todos')} options={[
          { value: 'todos', label: 'Todos', count: gastos.length },
          ...METODOS_PAGO.map(m => ({ value: m.value as string, label: m.corto, count: gastos.filter(g => g.metodo_pago === m.value).length })),
        ]} />

        <section aria-label="Gastos" className="min-w-0 rounded-xl border border-border bg-card">
          {visibles.length === 0 ? (
            <EmptyState icon={Wallet} title="Sin gastos" text={`No hay gastos registrados en ${periodo} con estos filtros.`} />
          ) : (
            <ul className="divide-y divide-border">
              {visibles.map(g => (
                <li key={g.id}>
                  <button type="button" onClick={() => setSelectedId(g.id)} className="flex min-h-14 w-full min-w-0 items-center gap-3 px-4 py-2 text-left hover:bg-muted/50">
                    <span className="min-w-0 flex-1"><span className="block break-words font-medium">{g.proveedor}</span>
                      <span className="block text-xs text-muted-foreground">{fechaCorta(g.fecha)}{admin ? ` · ${g.sucursal}` : ''} · {metodoCorto(g.metodo_pago)}</span></span>
                    <span className="shrink-0 font-semibold tabular-nums">{money(g.monto)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </>}

      <QuickSheet open={!!selected} onClose={() => setSelectedId(null)} title={selected?.proveedor} description={selected ? `${money(selected.monto)} · ${selected.sucursal}` : undefined}>
        {selected && <>
          <Detalle key={selected.id} gasto={selected} />
          {(admin || puedeEliminar(selected)) && <div className="mt-6 flex flex-wrap gap-2">
            {admin && <Button variant="outline" className="h-11 flex-1 rounded-lg" onClick={() => { setEditing(selected); setFormOpen(true); }}><Pencil className="mr-2 h-4 w-4" />Corregir</Button>}
            {puedeEliminar(selected) && <Button variant="outline" className="h-11 flex-1 rounded-lg text-destructive hover:text-destructive" onClick={() => eliminar(selected)}><Trash2 className="mr-2 h-4 w-4" />Eliminar</Button>}
          </div>}
          {!admin && !puedeEliminar(selected) && <p className="mt-4 text-xs text-muted-foreground">Para corregir o eliminar este gasto, avisa a un administrador.</p>}
        </>}
      </QuickSheet>

      <BranchExpenseForm open={formOpen} onClose={() => setFormOpen(false)} onSaved={recargar} sucursales={sucursales}
        sucursalFija={sucursalLider} sucursalInicial={sucursalConsulta || miSucursalQ.data || ''} editing={editing} />
    </div>
  );
}
