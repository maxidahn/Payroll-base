import { nombreEmpresa, useGiro } from '@/lib/empresa';
import { PageHeader, AdminVisualContext } from '@/components/admin/PageHeader';
import { useIsDesktop } from '@/components/admin/QuickSheet';
import { useContext, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, Trash2, ArrowLeft, Save, Eye, Send, Search, GripVertical, Copy, Lock, Download } from 'lucide-react';
import { useConfirm } from '@/hooks/useConfirm';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { formatMXN, calcularTotales, type TipoDescuentoCotizacion } from '@/lib/cotizacionUtils';
import type { CotizacionPDFData } from '@/lib/generateCotizacionPDF';
// generateCotizacionPDF se importa dinámicamente al exportar (jspdf es pesado)
import ClienteDialog from '@/components/cotizaciones/ClienteDialog';
import ClienteSearchSelect from '@/components/cotizaciones/ClienteSearchSelect';
import EnviarCotizacionDialog from '@/components/cotizaciones/EnviarCotizacionDialog';
import Hora12Field from '@/components/cotizaciones/Hora12Field';
import { cotizacionCerrada, cotizacionSellos, cotizacionTitulo, formatHora12, isPedidoPorEncargo, validarContactoCotizacion } from '@/lib/cotizacionEvento';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface Item { key: string; nombre_producto: string; precio_unitario: number; cantidad: number; dia?: number | null; }
interface Cliente { id: string; empresa: string; contacto_nombre: string; contacto_email: string; contacto_telefono: string | null; }
interface MenuItem { id: string; nombre: string; categoria: string; precio: number; sucursal?: string | null; }

const newKey = () => Math.random().toString(36).slice(2);

const SortableRow = ({ item, idx, onChange, onRemove, multiDay, numDays }: { item: Item; idx: number; onChange: (it: Item) => void; onRemove: () => void; multiDay?: boolean; numDays?: number; }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.key });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  return (
    <TableRow ref={setNodeRef} style={style}>
      <TableCell className="w-8"><button {...attributes} {...listeners} className="cursor-grab"><GripVertical className="h-4 w-4 text-muted-foreground" /></button></TableCell>
      <TableCell className="w-8 text-muted-foreground text-xs">{idx + 1}</TableCell>
      {multiDay && (
        <TableCell className="w-24">
          <select value={item.dia ?? 1} onChange={(e) => onChange({ ...item, dia: parseInt(e.target.value) })} className="h-9 w-full rounded-lg border bg-background px-1 text-sm">
            {Array.from({ length: numDays || 1 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Día {d}</option>)}
          </select>
        </TableCell>
      )}
      <TableCell><Input className="admin-field rounded-lg" value={item.nombre_producto} onChange={(e) => onChange({ ...item, nombre_producto: e.target.value })} placeholder="Producto" /></TableCell>
      <TableCell className="w-32"><Input type="number" min={0} step="0.01" value={item.precio_unitario === 0 ? '' : item.precio_unitario} onChange={(e) => { const v = e.target.value; onChange({ ...item, precio_unitario: v === '' ? 0 : Number(v) || 0 }); }} onBlur={() => { if (!item.precio_unitario || item.precio_unitario < 0) onChange({ ...item, precio_unitario: 0 }); }} className="text-right tabular-nums px-2 admin-field" /></TableCell>
      <TableCell className="w-28"><Input type="number" min={1} value={item.cantidad === 0 ? '' : item.cantidad} onChange={(e) => { const v = e.target.value; onChange({ ...item, cantidad: v === '' ? 0 : parseInt(v) || 0 }); }} onBlur={() => { if (!item.cantidad || item.cantidad < 1) onChange({ ...item, cantidad: 1 }); }} className="text-right tabular-nums px-2 admin-field" /></TableCell>
      <TableCell className="w-32 text-right font-mono">{formatMXN(item.precio_unitario * item.cantidad)}</TableCell>
      <TableCell className="w-12"><Button variant="ghost" size="icon" onClick={onRemove}><Trash2 className="h-4 w-4 text-destructive" /></Button></TableCell>
    </TableRow>
  );
};

const ItemCard = ({ item, idx, onChange, onRemove, multiDay, numDays }: { item: Item; idx: number; onChange: (it: Item) => void; onRemove: () => void; multiDay?: boolean; numDays?: number; }) => (
  <li className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-elev-sm">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-muted-foreground">Línea {idx + 1}</span>
      <div className="flex items-center gap-2">
        {multiDay && <select aria-label={`Día de la línea ${idx + 1}`} value={item.dia ?? 1} onChange={(e) => onChange({ ...item, dia: parseInt(e.target.value) })} className="h-11 rounded-lg border bg-background px-2 text-base">
          {Array.from({ length: numDays || 1 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Día {d}</option>)}
        </select>}
        <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Quitar línea ${idx + 1}`} onClick={onRemove}><Trash2 className="h-4 w-4 text-destructive" /></Button>
      </div>
    </div>
    <div><Label className="text-xs">Producto</Label><Input className="h-11 rounded-lg text-base" value={item.nombre_producto} onChange={(e) => onChange({ ...item, nombre_producto: e.target.value })} placeholder="Producto" /></div>
    <div className="grid grid-cols-2 gap-3">
      <div><Label className="text-xs">Precio unit.</Label><Input inputMode="decimal" type="number" min={0} step="0.01" value={item.precio_unitario === 0 ? '' : item.precio_unitario} onChange={(e) => { const v = e.target.value; onChange({ ...item, precio_unitario: v === '' ? 0 : Number(v) || 0 }); }} onBlur={() => { if (!item.precio_unitario || item.precio_unitario < 0) onChange({ ...item, precio_unitario: 0 }); }} className="h-11 rounded-lg text-right text-base tabular-nums" /></div>
      <div><Label className="text-xs">Cantidad</Label><Input inputMode="numeric" type="number" min={1} value={item.cantidad === 0 ? '' : item.cantidad} onChange={(e) => { const v = e.target.value; onChange({ ...item, cantidad: v === '' ? 0 : parseInt(v) || 0 }); }} onBlur={() => { if (!item.cantidad || item.cantidad < 1) onChange({ ...item, cantidad: 1 }); }} className="h-11 rounded-lg text-right text-base tabular-nums" /></div>
    </div>
    <div className="flex justify-between border-t border-border pt-2 text-sm"><span className="text-muted-foreground">Subtotal</span><span className="font-semibold tabular-nums">{formatMXN(item.precio_unitario * item.cantidad)}</span></div>
  </li>
);

const CotizacionForm = () => {
  const giro = useGiro();
  const conPersonas = giro.cotizacion.conPersonas;
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const isEdit = !!id;
  const adminVisual = useContext(AdminVisualContext);
  const desktop = useIsDesktop();
  const cardItems = adminVisual && !desktop;

  const [sucursales, setSucursales] = useState<{ nombre: string }[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [folio, setFolio] = useState('');
  const [estado, setEstado] = useState<'borrador' | 'enviada' | 'aceptada' | 'rechazada' | 'cerrada'>('borrador');
  const [clienteId, setClienteId] = useState('');
  const [sucursal, setSucursal] = useState('');
  const [tipoEvento, setTipoEvento] = useState('');
  const [fechaEvento, setFechaEvento] = useState('');
  const [horaEvento, setHoraEvento] = useState('');
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');
  const [fechaEmision, setFechaEmision] = useState(new Date().toISOString().slice(0, 10));
  const [numPax, setNumPax] = useState(1);
  const [items, setItems] = useState<Item[]>([]);
  const [multiDay, setMultiDay] = useState(false);
  const [numDays, setNumDays] = useState(1);
  const [activeDay, setActiveDay] = useState(1);
  const sortedItems = useMemo(() => multiDay ? [...items].sort((a, b) => (a.dia ?? 1) - (b.dia ?? 1)) : items, [items, multiDay]);
  const [descuentoTipo, setDescuentoTipo] = useState<TipoDescuentoCotizacion>('porcentaje');
  const [descPct, setDescPct] = useState(0);
  const [descFijo, setDescFijo] = useState(0);
  const [ivaPct, setIvaPct] = useState(16);
  const [cargoServ, setCargoServ] = useState(0);
  const [notasCliente, setNotasCliente] = useState('');
  const [notasInternas, setNotasInternas] = useState('');

  const [searchProd, setSearchProd] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const searchRef = useRef<HTMLDivElement>(null);
  const [openClienteDialog, setOpenClienteDialog] = useState(false);
  const [openSendDialog, setOpenSendDialog] = useState(false);
  const [openPdfPreview, setOpenPdfPreview] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(id || null);
  const [saving, setSaving] = useState(false);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const pedidoEncargo = isPedidoPorEncargo(tipoEvento);
  // Una cotización vieja conserva su tipo aunque el giro ya no lo ofrezca.
  const tipos = tipoEvento && !giro.cotizacion.tipos.includes(tipoEvento) ? [tipoEvento, ...giro.cotizacion.tipos] : giro.cotizacion.tipos;

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setShowSearch(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    };
  }, [pdfPreviewUrl]);

  useEffect(() => {
    (async () => {
      const [s, c, m] = await Promise.all([
        supabase.from('sucursales').select('nombre').eq('activo', true).order('nombre'),
        supabase.from('cotizacion_clientes').select('*').order('empresa'),
        supabase.from('menu_items').select('id,nombre,categoria,precio,sucursal').eq('activo', true).order('nombre'),
      ]);
      setSucursales((s.data as any) || []);
      setClientes((c.data as any) || []);
      setMenuItems((m.data as any) || []);

      if (isEdit && id) {
        const { data: cot } = await supabase.from('cotizaciones').select('*').eq('id', id).maybeSingle();
        const { data: its } = await supabase.from('cotizacion_items').select('*').eq('cotizacion_id', id).order('orden');
        if (cot) {
          const c: any = cot;
          setFolio(c.folio); setEstado(c.estado); setClienteId(c.cliente_id || '');
          setSucursal(c.sucursal); setTipoEvento(c.tipo_evento || ''); setFechaEvento(c.fecha_evento || '');
          setHoraEvento(c.hora_evento || ''); setClienteNombre(c.cliente_nombre || ''); setClienteTelefono(c.cliente_telefono || '');
          setFechaEmision(c.fecha_emision); setNumPax(c.num_pax);
          const esDescuentoFijo = Number(c.monto_descuento) > 0 && Number(c.descuento_porcentaje) === 0;
          setDescuentoTipo(esDescuentoFijo ? 'fijo' : 'porcentaje');
          setDescPct(esDescuentoFijo ? 0 : Number(c.descuento_porcentaje));
          setDescFijo(esDescuentoFijo ? Number(c.monto_descuento) : 0);
          setIvaPct(Number(c.iva_porcentaje));
          setCargoServ(Number(c.cargo_servicio));
          setNotasCliente(c.notas_cliente || ''); setNotasInternas(c.notas_internas || '');
        }
        if (its) {
          setItems((its as any).map((it: any) => ({ key: newKey(), nombre_producto: it.nombre_producto, precio_unitario: Number(it.precio_unitario), cantidad: it.cantidad, dia: it.dia ?? null })));
          const maxDia = Math.max(0, ...(its as any).map((it: any) => it.dia || 0));
          if (maxDia > 0) { setMultiDay(true); setNumDays(maxDia); }
        }
      }
      setLoaded(true);
    })();
  }, [id, isEdit]);

  const descuentoValor = descuentoTipo === 'porcentaje' ? descPct : descFijo;
  const totales = useMemo(
    () => calcularTotales(items, descuentoValor, ivaPct, cargoServ, descuentoTipo),
    [items, descuentoValor, ivaPct, cargoServ, descuentoTipo],
  );
  const cliente = clientes.find((c) => c.id === clienteId);

  const filteredMenu = (() => {
    const q = searchProd.trim().toLowerCase();
    const list = q
      ? menuItems.filter((m) =>
          m.nombre.toLowerCase().includes(q) ||
          m.categoria.toLowerCase().includes(q) ||
          (m.sucursal || '').toLowerCase().includes(q)
        )
      : menuItems;
    return list.slice(0, 20);
  })();

  const curDia = multiDay ? activeDay : null;
  const addFromMenu = (m: MenuItem) => {
    setItems((prev) => [...prev, { key: newKey(), nombre_producto: m.nombre, precio_unitario: Number(m.precio), cantidad: 1, dia: curDia }]);
    setSearchProd(''); setShowSearch(false);
  };
  const addEmpty = () => setItems((prev) => [...prev, { key: newKey(), nombre_producto: '', precio_unitario: 0, cantidad: 1, dia: curDia }]);
  const toggleMultiDay = (on: boolean) => {
    setMultiDay(on);
    setItems((prev) => prev.map((p) => ({ ...p, dia: on ? (p.dia ?? 1) : null })));
    if (on) { setActiveDay(1); setNumDays(Math.max(1, ...items.map((i) => i.dia || 1))); }
  };
  const duplicateDay = () => {
    const target = numDays + 1;
    const src = items.filter((i) => i.dia === activeDay);
    if (!src.length) { toast.error(`El Día ${activeDay} no tiene productos`); return; }
    setItems((prev) => [...prev, ...src.map((s) => ({ ...s, key: newKey(), dia: target }))]);
    setNumDays(target); setActiveDay(target);
  };

  const validate = (): string | null => {
    const errorContacto = validarContactoCotizacion({ tipoEvento, clienteId, clienteNombre, clienteTelefono });
    if (errorContacto) return errorContacto;
    if (!sucursal) return 'Selecciona la sucursal';
    if (!tipoEvento) return `Selecciona el ${giro.cotizacion.etiquetaTipo.toLowerCase()}`;
    if (items.length === 0) return 'Agrega al menos 1 producto';
    return null;
  };

  const persist = async (nuevoEstado?: 'borrador' | 'enviada'): Promise<string | null> => {
    const err = validate();
    if (err) { toast.error(err); return null; }
    setSaving(true);
    const payload: any = {
      cliente_id: pedidoEncargo ? null : clienteId, sucursal, tipo_evento: tipoEvento,
      fecha_evento: fechaEvento || null, hora_evento: horaEvento || null,
      cliente_nombre: pedidoEncargo ? clienteNombre.trim() : null,
      cliente_telefono: pedidoEncargo ? clienteTelefono.trim() : null,
      fecha_emision: fechaEmision, num_pax: pedidoEncargo || !conPersonas ? 1 : numPax,
      descuento_porcentaje: descuentoTipo === 'porcentaje' ? descPct : 0, iva_porcentaje: ivaPct, cargo_servicio: cargoServ,
      subtotal: totales.subtotal, monto_descuento: totales.monto_descuento,
      monto_iva: totales.monto_iva, total: totales.total,
      notas_cliente: notasCliente || null, notas_internas: notasInternas || null,
      estado: nuevoEstado || estado,
    };
    let cotId = savedId;
    if (savedId) {
      const { error } = await supabase.from('cotizaciones').update(payload).eq('id', savedId);
      if (error) { setSaving(false); toast.error(error.message); return null; }
    } else {
      const { data: { user } } = await supabase.auth.getUser();
      const { data, error } = await supabase.from('cotizaciones').insert({ ...payload, created_by: user?.id }).select('id,folio').maybeSingle();
      if (error || !data) { setSaving(false); toast.error(error?.message || 'Error'); return null; }
      cotId = data.id; setSavedId(data.id); setFolio((data as any).folio);
    }
    await supabase.from('cotizacion_items').delete().eq('cotizacion_id', cotId!);
    if (items.length) {
      await supabase.from('cotizacion_items').insert(sortedItems.map((it, idx) => ({
        cotizacion_id: cotId, nombre_producto: it.nombre_producto || 'Sin nombre',
        precio_unitario: it.precio_unitario, cantidad: it.cantidad, orden: idx, dia: multiDay ? (it.dia ?? 1) : null,
      })));
    }
    if (nuevoEstado) setEstado(nuevoEstado);
    setSaving(false);
    return cotId;
  };

  const buildPDFData = (overrideEstado?: 'borrador' | 'enviada' | 'aceptada' | 'rechazada' | 'cerrada'): CotizacionPDFData | null => {
    if (!pedidoEncargo && !cliente) return null;
    return {
      folio: folio || 'BORRADOR', fecha_emision: fechaEmision, fecha_evento: fechaEvento || null,
      hora_evento: horaEvento || null, num_pax: numPax, sucursal, tipo_evento: tipoEvento,
      estado: overrideEstado ?? (estado as any),
      cliente: pedidoEncargo
        ? { empresa: clienteNombre.trim() || '—', contacto_nombre: clienteNombre.trim(), contacto_email: '', contacto_telefono: clienteTelefono.trim() }
        : { empresa: cliente!.empresa, contacto_nombre: cliente!.contacto_nombre, contacto_email: cliente!.contacto_email, contacto_telefono: cliente!.contacto_telefono },
      items: sortedItems.map((it) => ({ nombre_producto: it.nombre_producto || 'Sin nombre', precio_unitario: it.precio_unitario, cantidad: it.cantidad, dia: multiDay ? it.dia ?? 1 : null })),
      subtotal: totales.subtotal, descuento_porcentaje: descuentoTipo === 'porcentaje' ? descPct : 0, monto_descuento: totales.monto_descuento,
      iva_porcentaje: ivaPct, monto_iva: totales.monto_iva, cargo_servicio: cargoServ, total: totales.total,
      notas_cliente: notasCliente,
    };
  };

  const handlePreview = async () => {
    const err = validate(); if (err) { toast.error(err); return; }
    const d = buildPDFData(); if (!d) return;
    if ((d.estado ?? estado) === 'borrador') {
      if (pdfPreviewUrl) {
        URL.revokeObjectURL(pdfPreviewUrl);
        setPdfPreviewUrl(null);
      }
      setOpenPdfPreview(true);
      return;
    }
    setPreviewing(true);
    try {
      const { generateCotizacionPDF } = await import('@/lib/generateCotizacionPDF');
      const blob = await generateCotizacionPDF(d);
      setPdfPreviewUrl(URL.createObjectURL(blob));
      setOpenPdfPreview(true);
    } catch {
      toast.error('No se pudo generar la vista previa');
    } finally {
      setPreviewing(false);
    }
  };

  const handleDownloadDraft = async () => {
    const d = buildPDFData(); if (!d) return;
    setPreviewing(true);
    try {
      const { generateCotizacionPDF } = await import('@/lib/generateCotizacionPDF');
      const blob = await generateCotizacionPDF(d);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${d.folio || 'cotizacion'}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast.error('No se pudo descargar el borrador');
    } finally {
      setPreviewing(false);
    }
  };

  const handleSaveDraft = async () => {
    if (cerrada) return;
    const newId = await persist(estado !== 'borrador' ? undefined : 'borrador');
    if (newId) { toast.success(estado !== 'borrador' ? 'Productos actualizados' : 'Cotización guardada'); if (!id) navigate(`/cotizaciones/${newId}`); }
  };

  const handleSendEmail = async () => {
    const newId = await persist('enviada');
    if (!newId) return;
    if (!id) navigate(`/cotizaciones/${newId}`, { replace: true });
    setOpenSendDialog(true);
  };

  const locked = isEdit && estado !== 'borrador';
  const cerrada = cotizacionCerrada(estado);

  const handleClose = async () => {
    if (!await confirm('Al cerrarla ya no se podrá editar ni cambiar sus productos, y el PDF saldrá sin la marca de borrador. Esta acción no se puede deshacer.', { title: '¿Cerrar cotización?', confirmLabel: 'Cerrar Cotización' })) return;
    // Primero se guardan los cambios en pantalla; una vez cerrada el servidor rechaza cualquier edición.
    const cotId = await persist();
    if (!cotId) return;
    setSaving(true);
    const { error } = await supabase.from('cotizaciones').update({ estado: 'cerrada' }).eq('id', cotId);
    setSaving(false);
    if (error) { toast.error('No se pudo cerrar la cotización'); return; }
    setEstado('cerrada');
    toast.success('Cotización cerrada');
    if (!id) navigate(`/cotizaciones/${cotId}`, { replace: true });
  };

  const handleDuplicate = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    const payload: any = {
      cliente_id: pedidoEncargo ? null : clienteId, sucursal, tipo_evento: tipoEvento,
      fecha_evento: fechaEvento || null, hora_evento: horaEvento || null,
      cliente_nombre: pedidoEncargo ? clienteNombre.trim() : null,
      cliente_telefono: pedidoEncargo ? clienteTelefono.trim() : null,
      fecha_emision: new Date().toISOString().slice(0, 10), num_pax: pedidoEncargo || !conPersonas ? 1 : numPax,
      descuento_porcentaje: descuentoTipo === 'porcentaje' ? descPct : 0, iva_porcentaje: ivaPct, cargo_servicio: cargoServ,
      subtotal: totales.subtotal, monto_descuento: totales.monto_descuento,
      monto_iva: totales.monto_iva, total: totales.total,
      notas_cliente: notasCliente || null, notas_internas: notasInternas || null,
      estado: 'borrador', created_by: user?.id,
    };
    const { data, error } = await supabase.from('cotizaciones').insert(payload).select('id').maybeSingle();
    if (error || !data) { toast.error(error?.message || 'Error al duplicar'); return; }
    if (items.length) {
      await supabase.from('cotizacion_items').insert(sortedItems.map((it, idx) => ({
        cotizacion_id: data.id, nombre_producto: it.nombre_producto || 'Sin nombre',
        precio_unitario: it.precio_unitario, cantidad: it.cantidad, orden: idx, dia: multiDay ? (it.dia ?? 1) : null,
      })));
    }
    toast.success('Cotización duplicada');
    navigate(`/cotizaciones/${data.id}`);
  };

  if (!loaded) return <div className="p-6 text-muted-foreground">Cargando...</div>;

  const pdfData = buildPDFData();
  const pdfDataParaEnvio = buildPDFData('enviada');
  const isDraft = estado === 'borrador';
  const sellos = cotizacionSellos(estado, tipoEvento);

  return (
    <div className="space-y-6 pb-52 lg:pb-28">
      <PageHeader title={<>{isEdit ? `Cotización ${folio}` : 'Nueva cotización'}</>} description={<>Estado:{' '}<span className="font-medium">{estado}</span></>} leading={<><Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Volver a cotizaciones" onClick={() => navigate('/cotizaciones')}><ArrowLeft className="h-4 w-4" /></Button></>} />

      <fieldset disabled={cerrada} className="m-0 min-w-0 space-y-6 border-0 p-0">
      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">{pedidoEncargo ? 'Datos del pedido' : giro.cotizacion.tituloDatos}</CardTitle>
          {locked && <span className="text-xs text-muted-foreground flex items-center gap-1"><Lock className="h-3 w-3" /> {cerrada ? 'Bloqueado: cotización cerrada' : 'Bloqueado: cotización ya enviada'}</span>}
        </CardHeader>
        <CardContent className={`grid grid-cols-1 md:grid-cols-2 ${pedidoEncargo ? 'lg:grid-cols-4' : 'lg:grid-cols-4 xl:grid-cols-5'} gap-4`}>
          <div><Label>Sucursal *</Label>
            <Select value={sucursal} onValueChange={setSucursal} disabled={locked}>
              <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
              <SelectContent className="rounded-xl shadow-elev-lg">{sucursales.map((s) => <SelectItem key={s.nombre} value={s.nombre}>{s.nombre}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label htmlFor="tipo-evento">{giro.cotizacion.etiquetaTipo} *</Label>
            <Select value={tipoEvento} onValueChange={setTipoEvento} disabled={locked}>
              <SelectTrigger id="tipo-evento" className="admin-field rounded-lg"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
              <SelectContent className="rounded-xl shadow-elev-lg">{tipos.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>{pedidoEncargo ? 'Fecha del pedido' : giro.cotizacion.etiquetaFecha}</Label><Input className="admin-field rounded-lg" type="date" value={fechaEvento} onChange={(e) => setFechaEvento(e.target.value)} disabled={locked} /></div>
          <div><Label>Hora</Label><Hora12Field value={horaEvento} onChange={setHoraEvento} disabled={locked} /></div>
          {!pedidoEncargo && conPersonas && <div><Label>N° de personas *</Label><Input className="admin-field rounded-lg" type="number" min={1} value={numPax === 0 ? '' : numPax} onChange={(e) => { const v = e.target.value; setNumPax(v === '' ? 0 : parseInt(v) || 0); }} onBlur={() => { if (!numPax || numPax < 1) setNumPax(1); }} disabled={locked} /></div>}
        </CardContent>
      </Card>

      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">{pedidoEncargo ? 'Persona que solicita' : 'Cliente'}</CardTitle>
          {locked && <span className="text-xs text-muted-foreground flex items-center gap-1"><Lock className="h-3 w-3" /> Bloqueado</span>}
        </CardHeader>
        {pedidoEncargo ? (
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="pedido-nombre">Nombre de la persona *</Label>
              <Input id="pedido-nombre" className="admin-field rounded-lg" autoComplete="name" maxLength={120} value={clienteNombre} onChange={(e) => setClienteNombre(e.target.value)} disabled={locked} placeholder="Nombre y apellido" />
            </div>
            <div>
              <Label htmlFor="pedido-celular">Número de celular *</Label>
              <Input id="pedido-celular" className="admin-field rounded-lg" type="tel" inputMode="tel" autoComplete="tel" maxLength={25} value={clienteTelefono} onChange={(e) => setClienteTelefono(e.target.value)} disabled={locked} placeholder="55 1234 5678" />
            </div>
          </CardContent>
        ) : (
          <CardContent className={adminVisual ? "flex flex-col gap-2 sm:flex-row sm:items-end" : "flex gap-2 items-end"}>
            <div className="flex-1">
              <Label>Cliente *</Label>
              <ClienteSearchSelect
                clientes={clientes}
                value={clienteId}
                onChange={setClienteId}
                disabled={locked}
              />
            </div>
            <Button variant="outline" onClick={() => setOpenClienteDialog(true)} className="gap-2 admin-touch" disabled={locked}><Plus className="h-4 w-4" /> Nuevo cliente</Button>
          </CardContent>
        )}
      </Card>


      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader><CardTitle className="text-base">Productos</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="relative" ref={searchRef}>
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9 admin-field"
              placeholder={`Buscar en ${giro.catalogo.toLowerCase()} (escribe para filtrar)...`}
              value={searchProd}
              onChange={(e) => { setSearchProd(e.target.value); setShowSearch(true); setHighlightIdx(0); }}
              onFocus={() => { setShowSearch(true); setHighlightIdx(0); }}
              onKeyDown={(e) => {
                if (!showSearch) return;
                if (e.key === 'ArrowDown') { e.preventDefault(); setHighlightIdx((i) => Math.min(filteredMenu.length - 1, i + 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlightIdx((i) => Math.max(0, i - 1)); }
                else if (e.key === 'Enter' && filteredMenu[highlightIdx]) { e.preventDefault(); addFromMenu(filteredMenu[highlightIdx]); }
                else if (e.key === 'Escape') { setShowSearch(false); }
              }}
            />
            {showSearch && (
              <div className="absolute z-20 mt-1 w-full bg-popover border rounded-lg shadow-elev-lg max-h-72 overflow-auto">
                {filteredMenu.length === 0 ? (
                  <div className="px-3 py-3 text-sm text-muted-foreground">
                    {menuItems.length === 0 ? `Todavía no hay nada cargado. Agrégalo en Configuración → ${giro.catalogo} y precios.` : 'Sin coincidencias'}
                  </div>
                ) : filteredMenu.map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    onMouseEnter={() => setHighlightIdx(i)}
                    onClick={() => addFromMenu(m)}
                    className={`w-full px-3 py-2 text-left flex justify-between items-center text-sm ${i === highlightIdx ? 'bg-accent' : 'hover:bg-accent/60'}`}
                  >
                    <span className="truncate pr-2">
                      {m.sucursal && <span className="inline-block text-[10px] font-semibold uppercase mr-2 px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                        {m.sucursal}
                      </span>}
                      {m.nombre}
                      <span className="text-muted-foreground text-xs ml-2">{m.categoria}</span>
                    </span>
                    <span className="font-mono whitespace-nowrap">{formatMXN(m.precio)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border p-3 bg-muted/30">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={multiDay} disabled={locked} onChange={(e) => toggleMultiDay(e.target.checked)} className="h-4 w-4 accent-primary" />
              {conPersonas ? 'Evento de varios días' : 'Varios días'}
            </label>
            {multiDay && (
              <>
                <span className="text-sm text-muted-foreground">Agregar productos al:</span>
                <select value={activeDay} onChange={(e) => setActiveDay(parseInt(e.target.value))} className="h-9 rounded-lg border bg-background px-2 text-sm">
                  {Array.from({ length: numDays }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Día {d}</option>)}
                </select>
                <Button type="button" variant="outline" size="sm" onClick={() => { setNumDays(numDays + 1); setActiveDay(numDays + 1); }} className="gap-1 admin-touch"><Plus className="h-3 w-3" /> Agregar día</Button>
                <Button className="admin-touch rounded-lg" type="button" variant="outline" size="sm" onClick={duplicateDay}>Duplicar Día {activeDay} → Día {numDays + 1}</Button>
              </>
            )}
          </div>
          {cardItems ? <ul className="space-y-3">
            {sortedItems.map((it, idx) => {
              const next = sortedItems[idx + 1];
              const endOfDay = multiDay && (!next || next.dia !== it.dia);
              return <Fragment key={it.key}>
                <ItemCard item={it} idx={idx} multiDay={multiDay} numDays={numDays}
                  onChange={(n) => setItems((prev) => prev.map((p) => p.key === it.key ? n : p))}
                  onRemove={() => setItems((prev) => prev.filter((p) => p.key !== it.key))} />
                {endOfDay && <li className="flex justify-between rounded-lg bg-muted/50 px-4 py-2 text-sm font-semibold"><span>Subtotal Día {it.dia}</span><span className="tabular-nums">{formatMXN(sortedItems.filter((x) => x.dia === it.dia).reduce((a, x) => a + x.precio_unitario * x.cantidad, 0))}</span></li>}
              </Fragment>;
            })}
            {items.length === 0 && <li className="rounded-xl border border-dashed border-border py-6 text-center text-sm text-muted-foreground">Sin productos</li>}
          </ul> :
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow><TableHead className="w-8"></TableHead><TableHead className="w-8">#</TableHead>{multiDay && <TableHead className="w-24">Día</TableHead>}<TableHead>Producto</TableHead><TableHead>Precio unit.</TableHead><TableHead>Cantidad</TableHead><TableHead className="text-right">Subtotal</TableHead><TableHead></TableHead></TableRow>
              </TableHeader>
              <TableBody>
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
                  if (over && active.id !== over.id) {
                    const oldI = sortedItems.findIndex((i) => i.key === active.id);
                    const newI = sortedItems.findIndex((i) => i.key === over.id);
                    setItems(arrayMove(sortedItems, oldI, newI));
                  }
                }}>
                  <SortableContext items={sortedItems.map((i) => i.key)} strategy={verticalListSortingStrategy}>
                    {sortedItems.map((it, idx) => {
                      const next = sortedItems[idx + 1];
                      const endOfDay = multiDay && (!next || next.dia !== it.dia);
                      return (
                        <Fragment key={it.key}>
                          <SortableRow item={it} idx={idx} multiDay={multiDay} numDays={numDays}
                            onChange={(n) => setItems((prev) => prev.map((p) => p.key === it.key ? n : p))}
                            onRemove={() => setItems((prev) => prev.filter((p) => p.key !== it.key))} />
                          {endOfDay && (
                            <TableRow className="bg-muted/50"><TableCell colSpan={6} className="text-right text-sm font-semibold">Subtotal Día {it.dia}</TableCell><TableCell className="text-right font-mono font-semibold">{formatMXN(sortedItems.filter((x) => x.dia === it.dia).reduce((a, x) => a + x.precio_unitario * x.cantidad, 0))}</TableCell><TableCell /></TableRow>
                          )}
                        </Fragment>
                      );
                    })}
                  </SortableContext>
                </DndContext>
                {items.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-6">Sin productos</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>}
          <Button variant="outline" onClick={addEmpty} className="gap-2 admin-touch"><Plus className="h-4 w-4" /> Agregar producto{multiDay ? ` al Día ${activeDay}` : ''}</Button>
        </CardContent>
      </Card>

      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader><CardTitle className="text-base">Totales</CardTitle></CardHeader>
        <CardContent className="space-y-2 max-w-md ml-auto">
          <div className="flex justify-between"><span>Subtotal:</span><span className="font-mono">{formatMXN(totales.subtotal)}</span></div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="descuento-valor" className="m-0">Descuento:</Label>
              <div className="flex items-center gap-2 text-xs font-medium">
                <span className={descuentoTipo === 'porcentaje' ? 'text-foreground' : 'text-muted-foreground'}>%</span>
                <Switch
                  checked={descuentoTipo === 'fijo'}
                  onCheckedChange={(fijo) => setDescuentoTipo(fijo ? 'fijo' : 'porcentaje')}
                  aria-label="Cambiar entre descuento por porcentaje y monto fijo"
                />
                <span className={descuentoTipo === 'fijo' ? 'text-foreground' : 'text-muted-foreground'}>$ fijo</span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Input
                id="descuento-valor"
                type="number"
                min={0}
                max={descuentoTipo === 'porcentaje' ? 100 : totales.subtotal}
                step="0.01"
                placeholder="0"
                className="h-9 w-28 text-right"
                value={descuentoValor === 0 ? '' : descuentoValor}
                onChange={(e) => {
                  const valor = e.target.value === '' ? 0 : Number(e.target.value) || 0;
                  if (descuentoTipo === 'porcentaje') setDescPct(valor); else setDescFijo(valor);
                }}
                onBlur={() => {
                  const maximo = descuentoTipo === 'porcentaje' ? 100 : totales.subtotal;
                  const valor = Math.min(maximo, Math.max(0, descuentoValor));
                  if (descuentoTipo === 'porcentaje') setDescPct(valor); else setDescFijo(valor);
                }}
              />
              <span className="w-10 text-xs text-muted-foreground">{descuentoTipo === 'porcentaje' ? '%' : 'MXN'}</span>
              {totales.monto_descuento > 0 && <span className="w-24 text-right font-mono text-destructive">-{formatMXN(totales.monto_descuento)}</span>}
            </div>
          </div>
          <div className="border-t pt-2 flex justify-between"><span>Base gravable:</span><span className="font-mono">{formatMXN(totales.base_gravable)}</span></div>
          <div className="flex justify-between items-center gap-2">
            <Label className="m-0 flex items-center gap-2">
              <input
                type="checkbox"
                className="h-4 w-4 accent-emerald-600"
                checked={ivaPct > 0}
                onChange={(e) => setIvaPct(e.target.checked ? 16 : 0)}
              />
              Aplicar IVA (16%)
            </Label>
            {ivaPct > 0 && (
              <span className="font-mono w-24 text-right">{formatMXN(totales.monto_iva)}</span>
            )}
          </div>
          <div className="flex justify-between items-center gap-2">
            <Label className="m-0">Servicio:</Label>
            <Input type="number" min={0} step="0.01" className="w-24 h-8 text-right" value={cargoServ === 0 ? '' : cargoServ} onChange={(e) => { const v = e.target.value; setCargoServ(v === '' ? 0 : Number(v) || 0); }} onBlur={() => { if (!cargoServ || cargoServ < 0) setCargoServ(0); }} />
            <span className="font-mono w-24 text-right">{formatMXN(cargoServ)}</span>
          </div>
          <div className="border-t pt-3 flex justify-between text-lg font-bold"><span>TOTAL:</span><span className="font-mono">{formatMXN(totales.total)}</span></div>
        </CardContent>
      </Card>

      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader><CardTitle className="text-base">Notas</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><Label>Notas para el cliente (aparecen en el PDF)</Label><Textarea className="admin-field rounded-lg" rows={4} value={notasCliente} onChange={(e) => setNotasCliente(e.target.value)} /></div>
          <div><Label>Notas internas</Label><Textarea className="admin-field rounded-lg" rows={4} value={notasInternas} onChange={(e) => setNotasInternas(e.target.value)} /></div>
        </CardContent>
      </Card>

      </fieldset>

      {savedId && isDraft && (
        <div className="rounded-lg border border-warm/30 bg-warm/10 text-warm px-3 py-2 text-sm">
          Esta vista previa es <strong>solo interna</strong>. El PDF llevará el sello <strong>BORRADOR — NO ENVIADO</strong> hasta que {pedidoEncargo ? 'cierres la cotización' : 'envíes la cotización al cliente o la cierres'}.
        </div>
      )}
      {cerrada && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Lock className="h-4 w-4 shrink-0" /> Cotización cerrada: ya no se puede editar. Puedes consultarla, descargar el PDF o copiarla.
        </div>
      )}

      {adminVisual ? (
        <div className="fixed bottom-[calc(4.0625rem+env(safe-area-inset-bottom,0px))] left-0 right-0 z-20 border-t border-border bg-background p-3 shadow-elev-lg lg:bottom-0 lg:left-[232px]">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-baseline justify-between gap-3 lg:justify-start">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="text-xl font-bold tabular-nums">{formatMXN(totales.total)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 lg:flex">
              {locked && <Button variant="outline" onClick={handleDuplicate} className="h-11 gap-2 rounded-lg"><Copy className="h-4 w-4" /> Copiar</Button>}
              {savedId && <Button variant="outline" onClick={handlePreview} disabled={saving || previewing} className="h-11 gap-2 rounded-lg"><Eye className="h-4 w-4" /> {previewing ? 'Generando...' : pedidoEncargo ? 'Vista previa' : isDraft ? 'Vista previa (borrador)' : 'Vista previa PDF'}</Button>}
              {!cerrada && <Button variant={locked ? 'default' : 'outline'} onClick={handleSaveDraft} disabled={saving} className="h-11 gap-2 rounded-lg"><Save className="h-4 w-4" /> {locked ? 'Guardar productos' : 'Guardar cotización'}</Button>}
              {savedId && !cerrada && <Button variant="outline" onClick={handleClose} disabled={saving} className="h-11 gap-2 rounded-lg"><Lock className="h-4 w-4" /> Cerrar Cotización</Button>}
              {!locked && !pedidoEncargo && <Button onClick={handleSendEmail} disabled={saving} className="col-span-2 h-11 gap-2 rounded-lg lg:col-span-1"><Send className="h-4 w-4" /> Guardar y enviar</Button>}
            </div>
          </div>
        </div>
      ) : (
      <div className="fixed bottom-[calc(4.0625rem+env(safe-area-inset-bottom,0px))] left-0 right-0 lg:bottom-0 lg:left-[232px] bg-background/95 backdrop-blur border-t p-3 flex justify-end gap-2 z-20 flex-wrap">
        {locked && (
          <Button variant="outline" onClick={handleDuplicate} className="gap-2 admin-touch"><Copy className="h-4 w-4" /> Copiar cotización</Button>
        )}
        {!cerrada && <Button variant="outline" onClick={handleSaveDraft} disabled={saving} className="gap-2 admin-touch"><Save className="h-4 w-4" /> {locked ? 'Guardar productos' : 'Guardar cotización'}</Button>}
        {savedId && !cerrada && <Button variant="outline" onClick={handleClose} disabled={saving} className="gap-2 admin-touch"><Lock className="h-4 w-4" /> Cerrar Cotización</Button>}
        {savedId && <Button variant="outline" onClick={handlePreview} disabled={saving || previewing} className="gap-2 admin-touch"><Eye className="h-4 w-4" /> {previewing ? 'Generando...' : pedidoEncargo ? 'Vista previa' : isDraft ? 'Vista previa (borrador)' : 'Vista previa PDF'}</Button>}
        {!locked && !pedidoEncargo && (
          <Button onClick={handleSendEmail} disabled={saving} className="gap-2 bg-primary hover:bg-primary admin-touch"><Send className="h-4 w-4" /> Guardar y enviar</Button>
        )}
      </div>
      )}

      <ClienteDialog open={openClienteDialog} onOpenChange={setOpenClienteDialog} onSaved={(c) => { setClientes((prev) => [...prev.filter((p) => p.id !== c.id), c as Cliente]); if (c.id) setClienteId(c.id); }} />
      <Dialog open={openPdfPreview} onOpenChange={setOpenPdfPreview}>
        <DialogContent className="sm:max-w-5xl h-[92dvh] sm:h-[90vh] p-0 gap-0 overflow-hidden rounded-xl shadow-elev-lg">
          <DialogHeader className="px-4 py-3 border-b pr-12">
            <div className="flex items-center justify-between gap-3">
              <div>
                <DialogTitle>{isDraft ? 'Vista previa de borrador' : 'Vista previa PDF'}</DialogTitle>
                <DialogDescription>{folio || 'Cotización'}{isDraft ? (pedidoEncargo ? ' · BORRADOR' : ' · BORRADOR — NO ENVIADO') : ''}</DialogDescription>
              </div>
              <Button variant="outline" size="sm" className="gap-2 admin-touch" onClick={handleDownloadDraft} disabled={previewing}>
                <Download className="h-4 w-4" /> {previewing ? 'Generando...' : isDraft ? 'Descargar borrador' : 'Descargar PDF'}
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 min-h-0 bg-muted overflow-auto">
            {pdfData ? (
              <div className="min-h-full p-4 sm:p-8">
                <div className="mx-auto max-w-3xl bg-background text-foreground shadow-elev-sm border relative overflow-hidden px-8 py-10 sm:px-12 sm:py-12">
                  {isDraft && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
                      <div className="-rotate-[28deg] text-5xl sm:text-7xl font-bold text-muted-foreground/10 whitespace-nowrap">BORRADOR — NO ENVIADO</div>
                    </div>
                  )}
                  <div className="relative z-10 space-y-6">
                    {sellos.banner && (
                      <div className="rounded-sm border border-warm/30 bg-warm/10 px-3 py-2 text-center text-xs font-semibold uppercase tracking-wide text-warm">
                        Representación gráfica interna — pendiente de envío al cliente
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-6">
                      <div>
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">{nombreEmpresa()}</div>
                        <h2 className="mt-3 text-xl font-bold">{cotizacionTitulo(pdfData.tipo_evento, pdfData.num_pax, conPersonas)}</h2>
                      </div>
                      <div className="text-right text-sm text-muted-foreground whitespace-nowrap">
                        <div>Folio: <span className="font-mono text-foreground">{pdfData.folio}</span></div>
                        <div>Fecha: {new Date(pdfData.fecha_emision + 'T12:00:00').toLocaleDateString('es-MX')}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div><span className="text-muted-foreground">Cliente:</span> <strong>{pdfData.cliente.empresa}</strong></div>
                      {pedidoEncargo ? (
                        <div><span className="text-muted-foreground">Celular:</span> {pdfData.cliente.contacto_telefono || '—'}</div>
                      ) : <>
                        <div><span className="text-muted-foreground">Contacto:</span> {pdfData.cliente.contacto_nombre}</div>
                        <div><span className="text-muted-foreground">Email:</span> {pdfData.cliente.contacto_email}</div>
                      </>}
                      <div><span className="text-muted-foreground">Sucursal:</span> {pdfData.sucursal}</div>
                      {pdfData.fecha_evento && <div><span className="text-muted-foreground">{pedidoEncargo ? 'Fecha del pedido' : giro.cotizacion.etiquetaFecha}:</span> {new Date(pdfData.fecha_evento + 'T12:00:00').toLocaleDateString('es-MX')}</div>}
                      {pdfData.hora_evento && <div><span className="text-muted-foreground">Hora:</span> {formatHora12(pdfData.hora_evento)}</div>}
                    </div>
                    <p className="text-sm text-muted-foreground">El motivo del presente es hacerle llegar la cotización solicitada a {nombreEmpresa()}, donde podrá encontrar el detalle del servicio solicitado.</p>
                    <div className="rounded-lg border overflow-hidden">
                      <Table>
                        <TableHeader><TableRow>{multiDay && <TableHead>Día</TableHead>}<TableHead>{giro.articulo}</TableHead><TableHead className="text-center">Cantidad</TableHead><TableHead className="text-right">Precio unit.</TableHead><TableHead className="text-right">Subtotal</TableHead></TableRow></TableHeader>
                        <TableBody>{pdfData.items.map((it, idx) => {
                          const next = pdfData.items[idx + 1];
                          const endOfDay = multiDay && (!next || next.dia !== it.dia);
                          const daySub = endOfDay ? pdfData.items.filter((x) => x.dia === it.dia).reduce((a, x) => a + x.precio_unitario * x.cantidad, 0) : 0;
                          return (<Fragment key={idx}>
                            <TableRow key={`${it.nombre_producto}-${idx}`}>{multiDay && <TableCell>Día {it.dia}</TableCell>}<TableCell>{it.nombre_producto}</TableCell><TableCell className="text-center">{it.cantidad}</TableCell><TableCell className="text-right font-mono">{formatMXN(it.precio_unitario)}</TableCell><TableCell className="text-right font-mono">{formatMXN(it.precio_unitario * it.cantidad)}</TableCell></TableRow>
                            {endOfDay && <TableRow key={`sub-${idx}`} className="bg-muted/50"><TableCell colSpan={4} className="text-right font-semibold">Subtotal Día {it.dia}</TableCell><TableCell className="text-right font-mono font-semibold">{formatMXN(daySub)}</TableCell></TableRow>}
                          </Fragment>);
                        })}</TableBody>
                      </Table>
                    </div>
                    <div className="ml-auto max-w-xs space-y-2 text-sm">
                      <div className="flex justify-between"><span>Subtotal:</span><span className="font-mono">{formatMXN(pdfData.subtotal)}</span></div>
                      {pdfData.monto_descuento > 0 && <div className="flex justify-between"><span>{pdfData.descuento_porcentaje > 0 ? `Descuento ${pdfData.descuento_porcentaje}%:` : 'Descuento fijo:'}</span><span className="font-mono text-destructive">-{formatMXN(pdfData.monto_descuento)}</span></div>}
                      {pdfData.iva_porcentaje > 0 && pdfData.monto_iva > 0 && <div className="flex justify-between"><span>IVA {pdfData.iva_porcentaje}%:</span><span className="font-mono">{formatMXN(pdfData.monto_iva)}</span></div>}
                      <div className="flex justify-between"><span>Servicio y Presentación:</span><span className="font-mono">{formatMXN(pdfData.cargo_servicio)}</span></div>
                      <div className="border-t pt-2 flex justify-between text-base font-bold"><span>TOTAL:</span><span className="font-mono">{formatMXN(pdfData.total)}</span></div>
                    </div>
                    {pdfData.notas_cliente?.trim() && <div className="text-sm"><h3 className="font-semibold mb-1">Observaciones</h3><p className="text-muted-foreground whitespace-pre-wrap">{pdfData.notas_cliente}</p></div>}
                    <div className="border-t pt-4 text-xs text-muted-foreground space-y-1">
                      <div className="font-semibold text-foreground">Condiciones de pago</div>
                      <div>• Se deberá abonar con un máximo de 5 días luego de la fecha del servicio.</div>
                      <div>• Los precios son en moneda nacional MXN.</div>
                      <div>• Se abona por Tarjeta de Crédito / Transferencia bancaria.</div>
                      <div>• Se requiere CSF para facturar el servicio.</div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Cargando vista previa...</div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      {!pedidoEncargo && pdfDataParaEnvio && savedId && <EnviarCotizacionDialog open={openSendDialog} onOpenChange={setOpenSendDialog} cotizacionId={savedId} pdfData={pdfDataParaEnvio} onSent={() => navigate('/cotizaciones')} />}
    </div>
  );
};

export default CotizacionForm;
