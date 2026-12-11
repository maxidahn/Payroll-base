import { useGiro } from '@/lib/empresa';
import { PageHeader, AdminVisualContext } from '@/components/admin/PageHeader';
import { useConfirm } from '@/hooks/useConfirm';
import { useContext, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';

const COTIZACIONES_KEY = ['admin', 'cotizaciones', 'list'] as const;
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { QuickSheet, QuickDetails, FilterChips, SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { Plus, Search, Eye, Pencil, Copy, Download, Trash2, Users, FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { formatMXN } from '@/lib/cotizacionUtils';
import { cotizacionClienteDetalle, cotizacionClienteNombre, formatHora12, isPedidoPorEncargo } from '@/lib/cotizacionEvento';
// El generador de PDF (jspdf) se carga dinámicamente solo al exportar

type SortKey = 'folio' | 'cliente' | 'tipo_evento' | 'fecha_evento' | 'pax' | 'total' | 'estado';

interface CotRow {
  id: string;
  folio: string;
  fecha_emision: string;
  fecha_evento: string | null;
  num_pax: number;
  sucursal: string;
  tipo_evento: string | null;
  hora_evento: string | null;
  cliente_nombre: string | null;
  cliente_telefono: string | null;
  total: number;
  estado: 'borrador' | 'enviada' | 'aceptada' | 'rechazada' | 'cerrada';
  cotizacion_clientes: { empresa: string; contacto_nombre: string } | null;
}

const estadoColor = (e: string): 'secondary' | 'default' | 'destructive' | 'outline' => {
  if (e === 'borrador') return 'secondary';
  if (e === 'enviada') return 'default';
  if (e === 'aceptada') return 'outline';
  return 'destructive';
};

const estadoClass: Record<string, string> = {
  borrador: 'bg-muted text-muted-foreground',
  enviada: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  aceptada: 'bg-primary/15 text-primary dark:text-primary border-primary/30',
  rechazada: 'bg-destructive/15 text-destructive border-destructive/30',
  cerrada: 'bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/30',
};

const Cotizaciones = () => {
  const giro = useGiro();
  const conPersonas = giro.cotizacion.conPersonas;
  const confirm = useConfirm();
  const navigate = useNavigate();
  const adminVisual = useContext(AdminVisualContext);
  const queryClient = useQueryClient();
  // Pestaña y búsqueda en la URL: sobreviven a recarga y botón atrás
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('estado') ?? 'todas';
  const search = searchParams.get('q') ?? '';
  const setParam = (key: string, value: string, fallback: string) => setSearchParams(prev => {
    const next = new URLSearchParams(prev);
    if (value && value !== fallback) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });
  const setTab = (v: string) => setParam('estado', v, 'todas');
  const setSearch = (v: string) => setParam('q', v, '');

  const cotizacionesQuery = useQuery({ ...SCREEN_QUERY, queryKey: COTIZACIONES_KEY, queryFn: async (): Promise<CotRow[]> => {
    const { data } = await supabase
      .from('cotizaciones')
      .select('id,folio,fecha_emision,fecha_evento,hora_evento,cliente_nombre,cliente_telefono,num_pax,sucursal,tipo_evento,total,estado, cotizacion_clientes(empresa,contacto_nombre)')
      .order('created_at', { ascending: false });
    return (data as any) || [];
  } });
  const rows = useMemo(() => cotizacionesQuery.data ?? [], [cotizacionesQuery.data]);
  const loading = cotizacionesQuery.isPending;

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (tab !== 'todas' && r.estado !== tab) return false;
      if (search.trim()) {
        const s = search.toLowerCase();
        const empresa = cotizacionClienteNombre(r).toLowerCase();
        const contacto = cotizacionClienteDetalle(r).toLowerCase();
        if (!r.folio.toLowerCase().includes(s) && !empresa.includes(s) && !contacto.includes(s)) return false;
      }
      return true;
    });
  }, [rows, tab, search]);

  const handleDuplicate = async (id: string) => {
    const { data: orig } = await supabase.from('cotizaciones').select('*').eq('id', id).maybeSingle();
    if (!orig) return;
    const { id: _id, folio: _f, created_at, updated_at, ...rest } = orig as any;
    const { data: nueva, error } = await supabase
      .from('cotizaciones')
      .insert({ ...rest, estado: 'borrador', fecha_emision: new Date().toISOString().slice(0, 10) })
      .select().maybeSingle();
    if (error || !nueva) { toast.error('Error al duplicar'); return; }
    const { data: items } = await supabase.from('cotizacion_items').select('nombre_producto,precio_unitario,cantidad,orden,dia').eq('cotizacion_id', id);
    if (items?.length) {
      await supabase.from('cotizacion_items').insert(items.map((it: any) => ({ ...it, cotizacion_id: nueva.id })));
    }
    toast.success(`Duplicada como ${(nueva as any).folio}`);
    navigate(`/cotizaciones/${nueva.id}`);
  };

  const handleDelete = async (id: string) => {
    if (!await confirm('¿Eliminar esta cotización en borrador?')) return;
    const { error } = await supabase.from('cotizaciones').delete().eq('id', id);
    if (error) { toast.error(error.message); return; }
    await queryClient.invalidateQueries({ queryKey: COTIZACIONES_KEY });
    toast.success('Eliminada');
  };

  const handlePDF = async (id: string) => {
    const { data: cot } = await supabase.from('cotizaciones').select('*, cotizacion_clientes(*)').eq('id', id).maybeSingle();
    const { data: items } = await supabase.from('cotizacion_items').select('*').eq('cotizacion_id', id).order('orden');
    if (!cot || !items) { toast.error('No se pudieron cargar datos'); return; }
    const c: any = cot;
    const { downloadCotizacionPDF } = await import('@/lib/generateCotizacionPDF');
    await downloadCotizacionPDF({
      folio: c.folio,
      fecha_emision: c.fecha_emision,
      fecha_evento: c.fecha_evento,
      hora_evento: c.hora_evento,
      num_pax: c.num_pax,
      sucursal: c.sucursal,
      tipo_evento: c.tipo_evento,
      estado: c.estado,
      cliente: isPedidoPorEncargo(c.tipo_evento) ? {
        empresa: c.cliente_nombre || '—',
        contacto_nombre: c.cliente_nombre || '',
        contacto_email: '',
        contacto_telefono: c.cliente_telefono,
      } : {
        empresa: c.cotizacion_clientes?.empresa || '—',
        contacto_nombre: c.cotizacion_clientes?.contacto_nombre || '',
        contacto_email: c.cotizacion_clientes?.contacto_email || '',
        contacto_telefono: c.cotizacion_clientes?.contacto_telefono,
      },
      items: items as any,
      subtotal: Number(c.subtotal),
      descuento_porcentaje: Number(c.descuento_porcentaje),
      monto_descuento: Number(c.monto_descuento),
      iva_porcentaje: Number(c.iva_porcentaje),
      monto_iva: Number(c.monto_iva),
      cargo_servicio: Number(c.cargo_servicio),
      total: Number(c.total),
      notas_cliente: c.notas_cliente,
    });
  };

  const [sort, setSort] = useState<SortState<SortKey>>({ key: 'folio', direction: 'desc' });
  const [quick, setQuick] = useState<CotRow | null>(null);
  const reduced = useReducedMotion();
  const counts = useMemo(() => {
    const c: Record<string, number> = { todas: rows.length };
    rows.forEach(r => { c[r.estado] = (c[r.estado] ?? 0) + 1; });
    return c;
  }, [rows]);
  const sorted = useMemo(() => {
    const val = (r: CotRow) => sort.key === 'cliente' ? cotizacionClienteNombre(r) : sort.key === 'total' ? Number(r.total) : sort.key === 'pax' ? r.num_pax : (r as any)[sort.key];
    return [...filtered].sort((a, b) => compareValues(val(a), val(b)) * (sort.direction === 'asc' ? 1 : -1));
  }, [filtered, sort]);
  const onSort = (k: SortKey) => setSort(s => toggleSort(s, k));
  const fecha = (d: string | null) => d ? new Date(d + 'T12:00:00').toLocaleDateString('es-MX') : '—';
  const estadoChip = (e: string) => <Badge variant="outline" className={`capitalize ${estadoClass[e]}`}>{e}</Badge>;

  if (!adminVisual) return (
    <div className="space-y-6">
      <PageHeader title={<><FileText className="h-6 w-6 text-primary" />Cotizaciones</>} description={<>Presupuestos para tus clientes</>} actions={<><div className="flex w-full flex-wrap gap-2 lg:w-auto">
          <Button className="admin-touch rounded-lg" variant="outline" asChild><Link to="/cotizaciones/clientes" className="gap-2"><Users className="h-4 w-4" /> Clientes</Link></Button>
          <Button onClick={() => navigate('/cotizaciones/nueva')} className="gap-2 bg-primary hover:bg-primary admin-touch"><Plus className="h-4 w-4" /> Nueva cotización</Button>
        </div></>} />

      <Card className="rounded-xl shadow-elev-sm">
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <Tabs value={tab} onValueChange={setTab} className="min-w-0 flex-1 overflow-x-auto">
              <TabsList className="h-auto min-w-max rounded-lg">
                <TabsTrigger className="admin-touch rounded-lg" value="todas">Todas</TabsTrigger>
                <TabsTrigger className="admin-touch rounded-lg" value="borrador">Borrador</TabsTrigger>
                <TabsTrigger className="admin-touch rounded-lg" value="enviada">Enviadas</TabsTrigger>
                <TabsTrigger className="admin-touch rounded-lg" value="aceptada">Aceptadas</TabsTrigger>
                <TabsTrigger className="admin-touch rounded-lg" value="rechazada">Rechazadas</TabsTrigger>
                <TabsTrigger className="admin-touch rounded-lg" value="cerrada">Cerradas</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="relative sm:w-72">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9 admin-field" placeholder="Buscar folio, empresa o contacto..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>

          <div className="max-w-full overflow-x-auto rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>{conPersonas ? 'Evento' : 'Tipo'}</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="text-center">PAX</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-10">Cargando...</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-10">Sin cotizaciones</TableCell></TableRow>
                ) : filtered.map((r) => (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => navigate(`/cotizaciones/${r.id}`)}>
                    <TableCell className="font-mono text-sm font-medium">{r.folio}</TableCell>
                    <TableCell>
                      <div className="font-medium">{cotizacionClienteNombre(r)}</div>
                      <div className="text-xs text-muted-foreground">{cotizacionClienteDetalle(r)}</div>
                    </TableCell>
                    <TableCell>{r.tipo_evento || '—'}</TableCell>
                    <TableCell className="text-sm">{r.fecha_evento ? new Date(r.fecha_evento + 'T12:00:00').toLocaleDateString('es-MX') : '—'}</TableCell>
                    <TableCell className="text-center">{isPedidoPorEncargo(r.tipo_evento) || !conPersonas ? '—' : r.num_pax}</TableCell>
                    <TableCell className="text-right font-mono">{formatMXN(Number(r.total))}</TableCell>
                    <TableCell><Badge variant="outline" className={estadoClass[r.estado]}>{r.estado}</Badge></TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" title="Ver" onClick={() => navigate(`/cotizaciones/${r.id}`)}><Eye className="h-4 w-4" /></Button>
                        {r.estado === 'borrador' && <Button variant="ghost" size="icon" title="Editar" aria-label={`Editar ${r.folio}`} onClick={() => navigate(`/cotizaciones/${r.id}`)}><Pencil className="h-4 w-4" /></Button>}
                        <Button variant="ghost" size="icon" title="Duplicar" onClick={() => handleDuplicate(r.id)}><Copy className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" title="PDF" onClick={() => handlePDF(r.id)}><Download className="h-4 w-4" /></Button>
                        {r.estado === 'borrador' && (
                          <Button variant="ghost" size="icon" title="Eliminar" onClick={() => handleDelete(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={<><FileText className="h-6 w-6 text-primary" />Cotizaciones</>} description={<>Presupuestos para tus clientes</>} actions={<><div className="grid w-full grid-cols-2 gap-2 lg:flex lg:w-auto">
          <Button className="admin-touch rounded-lg" variant="outline" asChild><Link to="/cotizaciones/clientes" className="gap-2"><Users className="h-4 w-4" /> Clientes</Link></Button>
          <Button onClick={() => navigate('/cotizaciones/nueva')} className="gap-2 admin-touch rounded-lg"><Plus className="h-4 w-4" /> Nueva cotización</Button>
        </div></>} />

      <div className="space-y-3">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-11 pl-9 text-base lg:text-sm admin-field rounded-lg" aria-label="Buscar cotizaciones" placeholder="Buscar folio, empresa o contacto..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <FilterChips label="Estado" value={tab} onChange={setTab} options={[
          { value: 'todas', label: 'Todas', count: counts.todas ?? 0 },
          { value: 'borrador', label: 'Borrador', count: counts.borrador ?? 0 },
          { value: 'enviada', label: 'Enviadas', count: counts.enviada ?? 0 },
          { value: 'aceptada', label: 'Aceptadas', count: counts.aceptada ?? 0 },
          { value: 'rechazada', label: 'Rechazadas', count: counts.rechazada ?? 0 },
          { value: 'cerrada', label: 'Cerradas', count: counts.cerrada ?? 0 },
        ]} />
      </div>

      {loading ? <PageSkeleton /> : sorted.length === 0 ? <EmptyState icon={FileText} text="Sin cotizaciones" /> : <>
        <ul className="space-y-2 lg:hidden">
          <AnimatePresence initial={false}>
          {sorted.map(r => <motion.li key={r.id} layout={!reduced} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0 }}>
            <button type="button" onClick={() => setQuick(r)} className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-card p-4 text-left shadow-elev-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{cotizacionClienteNombre(r)}</p>
                <p className="truncate text-xs text-muted-foreground"><span className="font-mono">{r.folio}</span> · {r.tipo_evento || (conPersonas ? 'Evento' : 'Cotización')} · {fecha(r.fecha_evento)}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="font-semibold tabular-nums">{formatMXN(Number(r.total))}</span>
                {estadoChip(r.estado)}
              </div>
            </button>
          </motion.li>)}
          </AnimatePresence>
        </ul>
        <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:block">
          <table className="w-full text-sm">
            <thead className="border-b border-border"><tr>
              <SortHeader sort={sort} sortKey="folio" onSort={onSort}>Folio</SortHeader>
              <SortHeader sort={sort} sortKey="cliente" onSort={onSort}>Cliente</SortHeader>
              <SortHeader sort={sort} sortKey="tipo_evento" onSort={onSort}>{conPersonas ? 'Evento' : 'Tipo'}</SortHeader>
              <SortHeader sort={sort} sortKey="fecha_evento" onSort={onSort}>Fecha</SortHeader>
              <SortHeader sort={sort} sortKey="pax" onSort={onSort} className="text-center">PAX</SortHeader>
              <SortHeader sort={sort} sortKey="total" onSort={onSort} className="text-right">Total</SortHeader>
              <SortHeader sort={sort} sortKey="estado" onSort={onSort}>Estado</SortHeader>
              <th className="px-3 text-right text-xs font-medium text-muted-foreground">Acciones</th>
            </tr></thead>
            <tbody>{sorted.map(r => (
              <tr key={r.id} className="cursor-pointer border-b border-border last:border-0 hover:bg-muted/40" onClick={() => setQuick(r)}>
                <td className="px-3 py-3 font-mono font-medium">{r.folio}</td>
                <td className="px-3 py-3"><div className="font-medium">{cotizacionClienteNombre(r)}</div><div className="text-xs text-muted-foreground">{cotizacionClienteDetalle(r)}</div></td>
                <td className="px-3 py-3">{r.tipo_evento || '—'}</td>
                <td className="px-3 py-3 tabular-nums">{fecha(r.fecha_evento)}</td>
                <td className="px-3 py-3 text-center tabular-nums">{isPedidoPorEncargo(r.tipo_evento) || !conPersonas ? '—' : r.num_pax}</td>
                <td className="px-3 py-3 text-right font-medium tabular-nums">{formatMXN(Number(r.total))}</td>
                <td className="px-3 py-3">{estadoChip(r.estado)}</td>
                <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" title="Ver" aria-label={`Ver ${r.folio}`} onClick={() => navigate(`/cotizaciones/${r.id}`)}><Eye className="h-4 w-4" /></Button>
                    {r.estado === 'borrador' && <Button variant="ghost" size="icon" title="Editar" aria-label={`Editar ${r.folio}`} onClick={() => navigate(`/cotizaciones/${r.id}`)}><Pencil className="h-4 w-4" /></Button>}
                    <Button variant="ghost" size="icon" title="Duplicar" aria-label={`Duplicar ${r.folio}`} onClick={() => handleDuplicate(r.id)}><Copy className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" title="PDF" aria-label={`PDF ${r.folio}`} onClick={() => handlePDF(r.id)}><Download className="h-4 w-4" /></Button>
                    {r.estado === 'borrador' && <Button variant="ghost" size="icon" title="Eliminar" aria-label={`Eliminar ${r.folio}`} onClick={() => handleDelete(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                  </div>
                </td>
              </tr>))}
            </tbody>
          </table>
        </div>
      </>}

      <QuickSheet open={!!quick} onClose={() => setQuick(null)} title={quick ? cotizacionClienteNombre(quick) : ''} description={quick && <span className="font-mono">{quick.folio}</span>}>
        {quick && <>
          <QuickDetails items={[
            ['Estado', estadoChip(quick.estado)],
            [isPedidoPorEncargo(quick.tipo_evento) ? 'Celular' : 'Contacto', cotizacionClienteDetalle(quick) || '—'],
            [conPersonas ? 'Evento' : 'Tipo', quick.tipo_evento || '—'],
            [isPedidoPorEncargo(quick.tipo_evento) ? 'Fecha del pedido' : giro.cotizacion.etiquetaFecha, fecha(quick.fecha_evento)],
            ['Hora', formatHora12(quick.hora_evento)],
            ['Sucursal', quick.sucursal],
            ['PAX', <span className="tabular-nums">{isPedidoPorEncargo(quick.tipo_evento) || !conPersonas ? '—' : quick.num_pax}</span>],
            ['Total', <span className="font-semibold tabular-nums">{formatMXN(Number(quick.total))}</span>],
          ]} />
          <div className="mt-6 grid gap-2">
            <Button className="h-11 rounded-lg" onClick={() => navigate(`/cotizaciones/${quick.id}`)}>
              {quick.estado === 'borrador' ? <Pencil className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}
              {quick.estado === 'borrador' ? 'Editar cotización' : 'Abrir cotización'}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="h-11 rounded-lg" onClick={() => handleDuplicate(quick.id)}><Copy className="mr-2 h-4 w-4" />Duplicar</Button>
              <Button variant="outline" className="h-11 rounded-lg" onClick={() => handlePDF(quick.id)}><Download className="mr-2 h-4 w-4" />PDF</Button>
            </div>
            {quick.estado === 'borrador' && <Button variant="outline" className="h-11 rounded-lg border-destructive/40 text-destructive" onClick={async () => { const id = quick.id; await handleDelete(id); setQuick(q => (q?.id === id ? null : q)); }}><Trash2 className="mr-2 h-4 w-4" />Eliminar</Button>}
          </div>
        </>}
      </QuickSheet>
    </div>
  );
};

export default Cotizaciones;
