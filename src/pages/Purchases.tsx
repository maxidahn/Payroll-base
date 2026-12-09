import { EmptyState } from '@/components/admin/EmptyState';
import { PageHeader } from '@/components/admin/PageHeader';
import { FilterChips, SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { getSucursales } from '@/lib/appCache';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import DeleteTicketDialog from '@/components/portal/DeleteTicketDialog';
import { TableSkeleton } from '@/components/skeletons/CommonSkeletons';
import { Receipt, Download, Trash2, Eye, ShoppingCart } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import PortalPurchases from '@/pages/portal/PortalPurchases';
import { Camera } from 'lucide-react';
import TicketReview from '@/components/portal/TicketReview';
import TicketDocumentViewer from '@/components/portal/TicketDocumentViewer';
import { ticketEstadoLabel, ticketEditable, ticketDeletable, ticketReviewAccessible } from '@/lib/ticketStatus';

interface Ticket {
  id: string;
  proveedor: string;
  fecha_ticket: string;
  total: number;
  sucursal: string;
  es_gasto_general?: boolean;
  imagen_url: string | null;
  notas: string | null;
  created_at: string;
  capturado_por: string;
  inventario_enviado_at: string | null;
  estado?: string;
}

interface Item {
  id: string;
  ticket_id: string;
  descripcion: string;
  cantidad: number;
  importe: number;
  orden: number;
}

interface Allocation {
  id: string;
  ticket_id: string;
  sucursal: string;
  porcentaje: number;
  importe: number;
}

const firstDayOfMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const money = (n: number) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const Purchases = () => {
  const { isAdmin } = useAuth();
  const [showCapture, setShowCapture] = useState(false);

  const [sucursal, setSucursal] = useState('all');
  const [capturador, setCapturador] = useState('all');
  const [proveedor, setProveedor] = useState('');
  const [desde, setDesde] = useState(firstDayOfMonth());
  const [hasta, setHasta] = useState(todayISO());

  const [detail, setDetail] = useState<Ticket | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [detailItems, setDetailItems] = useState<Item[]>([]);
  const [detailImage, setDetailImage] = useState<string>('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data: base } = useQuery({
    ...SCREEN_QUERY,
    queryKey: ['admin', 'purchases', 'base'],
    queryFn: async () => {
      const [sucs, { data: emps }] = await Promise.all([
        getSucursales(),
        supabase.from('employees').select('id, nombre, apellido'),
      ]);
      const map: Record<string, string> = {};
      (emps || []).forEach((e: any) => { map[e.id] = `${e.nombre} ${e.apellido || ''}`.trim(); });
      return { sucursales: sucs.filter((s) => s.activo !== false).map((s) => s.nombre), employees: map };
    },
  });
  const sucursales = useMemo(() => base?.sucursales ?? [], [base]);
  const employees = useMemo(() => base?.employees ?? {}, [base]);

  const ticketsQuery = useQuery({
    ...SCREEN_QUERY,
    queryKey: ['admin', 'purchases', 'tickets', capturador, desde, hasta],
    placeholderData: keepPreviousData,
    queryFn: async () => {
    let query = supabase
      .from('purchase_tickets')
      .select('*')
      .gte('fecha_ticket', desde)
      .lte('fecha_ticket', hasta)
      .order('fecha_ticket', { ascending: false });
    if (capturador !== 'all') query = query.eq('capturado_por', capturador);
    const { data, error } = await query;
    if (error) toast.error('No se pudieron cargar los tickets');
    const rows = ((data as any) || []) as Ticket[];

    const generalIds = rows.filter((t) => t.es_gasto_general).map((t) => t.id);
    if (generalIds.length > 0) {
      const { data: al } = await supabase
        .from('purchase_ticket_allocations')
        .select('*')
        .in('ticket_id', generalIds);
      const map: Record<string, Allocation[]> = {};
      ((al as any) || []).forEach((a: Allocation) => {
        (map[a.ticket_id] ||= []).push(a);
      });
      return { tickets: rows, allocs: map };
    }
    return { tickets: rows, allocs: {} as Record<string, Allocation[]> };
    },
  });
  const tickets = useMemo(() => ticketsQuery.data?.tickets ?? [], [ticketsQuery.data]);
  const allocs = useMemo(() => ticketsQuery.data?.allocs ?? {}, [ticketsQuery.data]);
  const loading = ticketsQuery.isFetching && (ticketsQuery.isPending || ticketsQuery.isPlaceholderData);
  // Tras una escritura se invalida y se vuelve a leer (sin actualizaciones optimistas)
  const fetchTickets = () => queryClient.invalidateQueries({ queryKey: ['admin', 'purchases', 'tickets'] });

  /** Importe del ticket imputado al filtro de sucursal activo. */
  const amountFor = (t: Ticket) => {
    if (sucursal === 'all') return Number(t.total || 0);
    if (!t.es_gasto_general) return Number(t.total || 0);
    const a = (allocs[t.id] || []).find((x) => x.sucursal === sucursal);
    return Number(a?.importe || 0);
  };

  const filtered = useMemo(() => {
    const q = proveedor.trim().toLowerCase();
    let list = tickets;
    if (sucursal !== 'all') {
      list = list.filter((t) =>
        t.es_gasto_general
          ? (allocs[t.id] || []).some((a) => a.sucursal === sucursal)
          : t.sucursal === sucursal
      );
    }
    return q ? list.filter((t) => (t.proveedor || '').toLowerCase().includes(q)) : list;
  }, [tickets, proveedor, sucursal, allocs]);

  const total = useMemo(() => filtered.reduce((s, t) => s + amountFor(t), 0), [filtered, sucursal, allocs]);

  const generales = useMemo(() => filtered.filter((t) => t.es_gasto_general), [filtered]);
  const totalGenerales = useMemo(() => generales.reduce((s, t) => s + amountFor(t), 0), [generales, sucursal, allocs]);

  const porSucursal = useMemo(() => {
    const map: Record<string, { total: number; general: number }> = {};
    const add = (s: string, monto: number, esGeneral: boolean) => {
      map[s] ||= { total: 0, general: 0 };
      map[s].total += monto;
      if (esGeneral) map[s].general += monto;
    };
    filtered.forEach((t) => {
      if (t.es_gasto_general) {
        (allocs[t.id] || [])
          .filter((a) => sucursal === 'all' || a.sucursal === sucursal)
          .forEach((a) => add(a.sucursal, Number(a.importe || 0), true));
      } else {
        add(t.sucursal, Number(t.total || 0), false);
      }
    });
    return Object.entries(map).sort((a, b) => b[1].total - a[1].total);
  }, [filtered, allocs, sucursal]);

  const capturadores = useMemo(() => {
    const ids = Array.from(new Set(tickets.map((t) => t.capturado_por).filter(Boolean)));
    return ids.map((id) => ({ id, nombre: employees[id] || 'Empleado' }));
  }, [tickets, employees]);

  // Solo presentación: estado, período rápido y orden de los tickets ya cargados.
  const [estado, setEstado] = useState('all');
  const [sort, setSort] = useState<SortState<'fecha' | 'proveedor' | 'sucursal' | 'total' | 'estado'>>({ key: 'fecha', direction: 'desc' });
  const onSort = (k: typeof sort.key) => setSort((x) => toggleSort(x, k));
  const estados = useMemo(() => [...new Set(filtered.map((t) => t.estado || ''))].filter(Boolean), [filtered]);
  const sucursalDe = (t: Ticket) => t.es_gasto_general ? (allocs[t.id] || []).map((a) => a.sucursal).join(' / ') || 'Varias sucursales' : t.sucursal;
  const fecha = (t: Ticket) => format(new Date(t.fecha_ticket + 'T12:00:00'), 'dd/MM/yyyy');
  const estadoTone = (e?: string) => e === 'aprobado' ? 'primary' as const : e === 'por_aprobar' ? 'warm' as const : e === 'rechazado' || e === 'anulado' ? 'destructive' as const : 'muted' as const;
  const sortVal = (t: Ticket) => ({ fecha: t.fecha_ticket, proveedor: t.proveedor, sucursal: sucursalDe(t), total: amountFor(t), estado: ticketEstadoLabel(t.estado) })[sort.key];
  const visibles = filtered.filter((t) => estado === 'all' || (t.estado || '') === estado)
    .map((t, i) => ({ t, i })).sort((a, b) => compareValues(sortVal(a.t), sortVal(b.t)) * (sort.direction === 'asc' ? 1 : -1) || a.i - b.i).map((x) => x.t);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const prevMonth = () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), iso(new Date(n.getFullYear(), n.getMonth(), 0))]; };
  const ago90 = () => { const d = new Date(); d.setDate(d.getDate() - 90); return iso(d); };
  const periodo = desde === firstDayOfMonth() && hasta === todayISO() ? 'mes' : desde === prevMonth()[0] && hasta === prevMonth()[1] ? 'anterior' : desde === ago90() && hasta === todayISO() ? '90' : 'custom';
  const setPeriodo = (v: string) => { if (v === 'mes') { setDesde(firstDayOfMonth()); setHasta(todayISO()); } else if (v === 'anterior') { const [a, b] = prevMonth(); setDesde(a); setHasta(b); } else if (v === '90') { setDesde(ago90()); setHasta(todayISO()); } };

  const openDetail = async (t: Ticket) => {
    setDetail(t);
    setDetailImage('');
    const { data } = await supabase
      .from('purchase_ticket_items')
      .select('*')
      .eq('ticket_id', t.id)
      .order('orden');
    setDetailItems((data as any) || []);
    if (t.imagen_url) {
      const { data: signed } = await supabase.storage
        .from('purchase_tickets')
        .createSignedUrl(t.imagen_url, 3600);
      if (signed?.signedUrl) setDetailImage(signed.signedUrl);
    }
  };


  const exportExcel = async () => {
    if (filtered.length === 0) return toast.error('No hay gastos para exportar');
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Compras');
    ws.columns = [
      { header: 'Fecha', key: 'fecha', width: 14 },
      { header: 'Proveedor', key: 'proveedor', width: 30 },
      { header: 'Tipo', key: 'tipo', width: 14 },
      { header: 'Sucursal', key: 'sucursal', width: 20 },
      { header: '% imputado', key: 'pct', width: 12 },
      { header: 'Importe imputado', key: 'importe', width: 18 },
      { header: 'Total ticket', key: 'total', width: 14 },
      { header: 'Capturado por', key: 'capturador', width: 26 },
      { header: 'Notas', key: 'notas', width: 30 },
    ];
    ws.getRow(1).font = { bold: true };
    filtered.forEach((t) => {
      const base = {
        fecha: format(new Date(t.fecha_ticket + 'T12:00:00'), 'dd/MM/yyyy'),
        proveedor: t.proveedor,
        total: Number(t.total),
        capturador: (t.capturado_por ? employees[t.capturado_por] || '' : 'Administrador'),
        notas: t.notas || '',
      };
      if (t.es_gasto_general) {
        (allocs[t.id] || [])
          .filter((a) => sucursal === 'all' || a.sucursal === sucursal)
          .forEach((a) => {
            ws.addRow({ ...base, tipo: 'General', sucursal: a.sucursal, pct: Number(a.porcentaje), importe: Number(a.importe) });
          });
      } else {
        ws.addRow({ ...base, tipo: 'Sucursal', sucursal: t.sucursal, pct: 100, importe: Number(t.total) });
      }
    });
    ws.addRow({});
    const totalRow = ws.addRow({ proveedor: 'TOTAL', importe: total });
    totalRow.font = { bold: true };
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf]));
    const a = document.createElement('a');
    a.href = url;
    a.download = `compras_${desde}_${hasta}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <TicketReview ticketId={reviewId} canApprove onClose={() => { setReviewId(null); void fetchTickets(); }} />
      <PageHeader title={<>Compras</>} description={<>Gastos de insumos capturados desde tickets</>} actions={<><div className="grid w-full grid-cols-2 gap-2 lg:flex lg:w-auto">
          <Button className="admin-touch rounded-lg" onClick={() => setShowCapture((v) => !v)}>
            <Camera className="h-4 w-4 mr-2" />{showCapture ? 'Cerrar captura' : 'Subir ticket'}
          </Button>
          <Button className="admin-touch rounded-lg" variant="outline" onClick={exportExcel}>
            <Download className="h-4 w-4 mr-2" />Exportar Excel
          </Button>
        </div></>} />

      {showCapture && (
        <Card className="rounded-xl shadow-elev-sm"><CardContent className="p-4"><PortalPurchases adminMode /></CardContent></Card>
      )}

      <div className="space-y-3">
        <FilterChips<string> label="Período" value={periodo} onChange={setPeriodo} options={[{ value: 'mes', label: 'Este mes' }, { value: 'anterior', label: 'Mes anterior' }, { value: '90', label: 'Últimos 90 días' }, { value: 'custom', label: 'Personalizado' }]} />
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-[repeat(3,minmax(0,14rem))]">
          <label className="space-y-1 text-xs text-muted-foreground">Desde<Input className="admin-field h-11 rounded-lg text-base lg:h-9 lg:text-sm" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
          <label className="space-y-1 text-xs text-muted-foreground">Hasta<Input className="admin-field h-11 rounded-lg text-base lg:h-9 lg:text-sm" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
          <label className="col-span-2 space-y-1 text-xs text-muted-foreground lg:col-span-1">Proveedor<Input className="admin-field h-11 rounded-lg text-base lg:h-9 lg:text-sm" placeholder="Buscar..." value={proveedor} onChange={(e) => setProveedor(e.target.value)} /></label>
        </div>
        <FilterChips<string> label="Sucursal" value={sucursal} onChange={setSucursal} options={[{ value: 'all', label: 'Todas las sucursales' }, ...sucursales.map((s) => ({ value: s, label: s }))]} />
        <FilterChips<string> label="Estado" value={estado} onChange={setEstado} options={[{ value: 'all', label: 'Todos' }, ...estados.map((e) => ({ value: e, label: ticketEstadoLabel(e), count: filtered.filter((t) => (t.estado || '') === e).length }))]} />
        {capturadores.length > 1 && <FilterChips<string> label="Capturado por" value={capturador} onChange={setCapturador} options={[{ value: 'all', label: 'Todos los capturadores' }, ...capturadores.map((c) => ({ value: c.id, label: c.nombre }))]} />}
      </div>

      <div className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-card shadow-elev-sm">
        <div className="min-w-0 p-3 lg:p-4"><p className="truncate text-xs text-muted-foreground">Total del periodo</p><p className="text-base font-bold tabular-nums lg:text-2xl">{money(total)}</p></div>
        <div className="min-w-0 p-3 lg:p-4"><p className="truncate text-xs text-muted-foreground">Tickets</p><p className="text-base font-bold tabular-nums lg:text-2xl">{filtered.length}</p></div>
        <div className="min-w-0 p-3 lg:p-4"><p className="truncate text-xs text-muted-foreground">Por aprobar</p><p className="text-base font-bold tabular-nums text-warm lg:text-2xl">{filtered.filter((t) => t.estado === 'por_aprobar').length}</p></div>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4 shadow-elev-sm">
          <p className="text-xs text-muted-foreground">Gastos generales</p>
          <p className="text-xl font-bold tabular-nums">{money(totalGenerales)}</p>
          <p className="text-xs tabular-nums text-muted-foreground">{generales.length} ticket(s)</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-elev-sm lg:col-span-2">
          <p className="mb-2 text-xs text-muted-foreground">Por sucursal (incluye prorrateo de generales)</p>
          {porSucursal.length === 0 ? <span className="text-sm text-muted-foreground">Sin gastos</span> : <ul className="space-y-1 text-sm">{porSucursal.map(([s, v]) => <li key={s} className="flex justify-between gap-3"><span className="truncate">{s}</span><span className="shrink-0 tabular-nums">{money(v.total)}{v.general > 0 && <span className="text-xs text-muted-foreground"> (incl. {money(v.general)} generales)</span>}</span></li>)}</ul>}
        </div>
      </div>

      <section className="min-w-0">
        <h2 className="mb-2 text-base font-semibold">Tickets <span className="tabular-nums text-muted-foreground">({visibles.length})</span></h2>
        {loading ? <PageSkeleton rows={5} /> : visibles.length === 0 ? (
          <div className="rounded-xl border border-border bg-card shadow-elev-sm"><EmptyState icon={ShoppingCart} text={<>No hay tickets en el periodo seleccionado</>} /></div>
        ) : (<>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:hidden">{visibles.map((t) => <li key={t.id}>
            <button type="button" onClick={() => openDetail(t)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{t.proveedor || 'Sin proveedor'}{t.es_gasto_general && <span className="ml-1 text-xs font-normal text-muted-foreground">· General</span>}</span><span className="block truncate text-sm text-muted-foreground">{sucursalDe(t)} · {fecha(t)}</span><StatusIndicator tone={estadoTone(t.estado)}>{ticketEstadoLabel(t.estado)}</StatusIndicator></span>
              <span className="shrink-0 font-semibold tabular-nums">{money(amountFor(t))}</span>
            </button></li>)}</ul>
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:block"><table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/40"><tr>
              <SortHeader sort={sort} sortKey="fecha" onSort={onSort} className="pl-4">Fecha</SortHeader>
              <SortHeader sort={sort} sortKey="proveedor" onSort={onSort}>Proveedor</SortHeader>
              <SortHeader sort={sort} sortKey="sucursal" onSort={onSort}>Sucursal</SortHeader>
              <SortHeader sort={sort} sortKey="total" onSort={onSort} className="text-right">Total</SortHeader>
              <SortHeader sort={sort} sortKey="estado" onSort={onSort}>Estado</SortHeader>
              <th scope="col" className="h-11 px-4 text-right text-xs font-medium text-muted-foreground">Acciones</th>
            </tr></thead>
            <tbody className="divide-y divide-border">{visibles.map((t) => <tr key={t.id} onClick={() => openDetail(t)} className="cursor-pointer hover:bg-muted/40">
              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{fecha(t)}</td>
              <td className="px-3 py-3"><p className="font-semibold">{t.proveedor || 'Sin proveedor'}</p><p className="text-xs text-muted-foreground">{t.capturado_por ? employees[t.capturado_por] || 'Empleado' : 'Administrador'}</p></td>
              <td className="px-3 py-3 text-muted-foreground">{sucursalDe(t)}</td>
              <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{money(amountFor(t))}</td>
              <td className="px-3 py-3"><StatusIndicator tone={estadoTone(t.estado)}>{ticketEstadoLabel(t.estado)}</StatusIndicator></td>
              <td className="px-4 py-2" onClick={(e) => e.stopPropagation()}><span className="flex justify-end gap-1">
                <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => openDetail(t)} aria-label="Ver detalle"><Eye className="h-4 w-4" /></Button>
                <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setDeleteId(t.id)} aria-label="Eliminar"><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </span></td>
            </tr>)}</tbody>
          </table></div>
        </>)}
      </section>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="sm:max-w-[96vw] lg:max-w-[1280px] max-h-[94dvh] sm:max-h-[94dvh] overflow-y-auto rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-4 w-4" />{detail?.proveedor || 'Ticket'}
            </DialogTitle>
          </DialogHeader>
          {detail && (
            <div className={`grid min-w-0 gap-5 ${detailImage ? 'lg:grid-cols-2' : ''}`}>
              {detailImage && <div className="min-w-0 lg:sticky lg:top-0 lg:self-start"><TicketDocumentViewer src={detailImage} pdf={/\.pdf$/i.test(detail.imagen_url || '')} /></div>}
              <div className="min-w-0 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-xs text-muted-foreground">Fecha</p><p>{format(new Date(detail.fecha_ticket + 'T12:00:00'), 'dd/MM/yyyy')}</p></div>
                <div><p className="text-xs text-muted-foreground">Sucursal</p><p>{detail.es_gasto_general ? 'Gasto general' : detail.sucursal}</p></div>
                <div><p className="text-xs text-muted-foreground">Capturado por</p><p>{(detail.capturado_por ? employees[detail.capturado_por] || 'Empleado' : 'Administrador')}</p></div>
                <div><p className="text-xs text-muted-foreground">Capturado el</p><p>{format(new Date(detail.created_at), 'dd/MM/yyyy HH:mm')}</p></div>
              </div>

              {detailItems.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Detalle</p>
                  {detailItems.map((it) => (
                    <div key={it.id} className="flex justify-between text-sm border-b border-border/60 py-1">
                      <span className="min-w-0 break-words">{it.cantidad > 1 ? `${it.cantidad}x ` : ''}{it.descripcion}</span>
                      <span className="shrink-0 ml-2">{money(it.importe)}</span>
                    </div>
                  ))}
                </div>
              )}

              {detail.es_gasto_general && (allocs[detail.id] || []).length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Reparto entre sucursales</p>
                  {(allocs[detail.id] || []).map((a) => (
                    <div key={a.id} className="flex justify-between text-sm border-b border-border/60 py-1">
                      <span className="truncate">{a.sucursal} · {Number(a.porcentaje)}%</span>
                      <span className="shrink-0 ml-2">{money(a.importe)}</span>
                    </div>
                  ))}
                </div>
              )}


              <div className="flex justify-between font-semibold">
                <span>Total</span><span>{money(detail.total)}</span>
              </div>
              <p className="text-sm text-muted-foreground">{ticketEstadoLabel(detail.estado)}</p>
              {detailItems.length > 0 && ticketReviewAccessible(detail.estado, detail.inventario_enviado_at, isAdmin) && <Button className="admin-touch rounded-lg" onClick={() => { setReviewId(detail.id); setDetail(null); }}>{ticketEditable(detail.estado) ? 'Revisar ticket' : 'Ver ticket'}</Button>}
              {ticketDeletable(detail.estado) && <Button className="admin-touch rounded-lg" variant="destructive" onClick={() => setDeleteId(detail.id)}><Trash2 className="h-4 w-4 mr-2" />Eliminar ticket</Button>}

              {detail.notas && (
                <div><p className="text-xs text-muted-foreground">Notas</p><p className="text-sm">{detail.notas}</p></div>
              )}

              </div>
            </div>
          )}
          <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setDetail(null)}>Cerrar</Button>
        </DialogContent>
      </Dialog>

      <DeleteTicketDialog ticketId={deleteId} onClose={() => setDeleteId(null)} onDeleted={() => { setDetail(null); void fetchTickets(); }} />
    </div>
  );
};

export default Purchases;
