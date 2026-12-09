import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Save, Send, Package, AlertCircle, CheckCircle2, CalendarClock, Undo2, RotateCcw, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';

interface TrackLine {
  id: string; supply_item_id: string; nombre: string; cantidad: number; unidad: string;
  estado: 'pendiente' | 'en_transito' | 'recibido'; comprado_at: string | null; nota_compra: string | null;
  cantidad_comprada: number | null; cantidad_recibida: number | null; presentacion_id: string | null;
  presentacion: string | null; factor: number | null;
}

interface Supplier {
  id: string;
  nombre: string;
  cutoff_day_of_week: number | null;
}

interface SupplyItem {
  id: string;
  nombre: string;
  supplier_id: string | null;
  unidades_permitidas: string[];
  orden: number;
}

interface OrderItemRow {
  supply_item_id: string;
  cantidad: string;
  unidad: string;
}

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const cutoffLabel = (day: number | null): string | null => {
  if (day === null) return null;
  const today = new Date().getDay();
  const diff = (day - today + 7) % 7;
  if (diff === 0) return `Cierra hoy (${DAY_NAMES[day]})`;
  if (diff === 1) return `Cierra mañana (${DAY_NAMES[day]})`;
  return `Cierra ${DAY_NAMES[day]} (en ${diff} días)`;
};

const PortalSupplyOrders = () => {
  const { employeeId } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [employeeSucursal, setEmployeeSucursal] = useState<string>('');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [items, setItems] = useState<SupplyItem[]>([]);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [orderEstado, setOrderEstado] = useState<'borrador' | 'enviado' | 'devuelto' | 'consolidado' | null>(null);
  const [rows, setRows] = useState<Record<string, OrderItemRow>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [tracking, setTracking] = useState<{ id: string; submitted_at: string | null; lines: TrackLine[] }[]>([]);
  const [recv, setRecv] = useState<TrackLine | null>(null);
  const [recvForm, setRecvForm] = useState({ cantidad: '', pres: null as string | null, factor: null as number | null });
  const [recvBusy, setRecvBusy] = useState(false);

  const openReceive = (l: TrackLine) => {
    setRecv(l);
    setRecvForm({ cantidad: String(l.cantidad_comprada ?? l.cantidad), pres: l.presentacion_id, factor: l.factor });
  };

  const confirmReceive = async () => {
    if (!recv) return;
    const cant = Number(recvForm.cantidad);
    if (!Number.isFinite(cant) || cant < 0) return toast.error('Pon la cantidad recibida');
    setRecvBusy(true);
    // Recibido solo confirma la llegada; no mueve inventario.
    const { error } = await supabase.rpc('mark_supply_received', { p_line_id: recv.id, p_cantidad: cant });
    setRecvBusy(false);
    if (error) return toast.error(error.message || 'No se pudo registrar');
    toast.success('Recibido', { description: 'Se registró la llegada del insumo.' });
    setRecv(null);
    loadTracking();
  };

  const loadTracking = async () => {
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const { data } = await supabase
      .from('supply_orders')
      .select('id, submitted_at, supply_order_items(id, supply_item_id, cantidad, unidad, estado, comprado_at, nota_compra, cantidad_comprada, cantidad_recibida, presentacion_id, supply_items(nombre), supply_item_presentations(nombre, factor_base))')
      .eq('employee_id', employeeId!)
      .eq('estado', 'consolidado')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(5);
    const list = (data || []).map((o: any) => ({
      id: o.id,
      submitted_at: o.submitted_at,
      lines: (o.supply_order_items || []).map((l: any) => ({
        ...l, nombre: l.supply_items?.nombre || '',
        presentacion: l.supply_item_presentations?.nombre || null,
        factor: l.supply_item_presentations?.factor_base ?? null,
      })),
    }));
    setTracking(list);
    // Aviso de novedades desde la última visita
    const key = `supply_tracking_seen_${employeeId}`;
    const seen = localStorage.getItem(key) || '';
    const newest = list.flatMap((o) => o.lines).map((l: TrackLine) => l.comprado_at || '').sort().pop() || '';
    if (newest && newest > seen) {
      if (seen) toast.info('Tienes insumos en tránsito hacia tu sucursal');
      localStorage.setItem(key, newest);
    }
  };

  useEffect(() => {
    if (!employeeId) return;
    loadAll();
    loadTracking();
  }, [employeeId]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const { data: emp } = await supabase
        .from('employees')
        .select('puede_pedir_insumos, sucursal')
        .eq('id', employeeId!)
        .maybeSingle();

      if (!emp?.puede_pedir_insumos) {
        setAllowed(false);
        setLoading(false);
        return;
      }
      setAllowed(true);
      setEmployeeSucursal(emp.sucursal || '');

      const [{ data: supps }, { data: its }] = await Promise.all([
        supabase.from('suppliers').select('id, nombre, cutoff_day_of_week').eq('activo', true).order('nombre'),
        supabase.from('supply_items').select('id, nombre, supplier_id, unidades_permitidas, orden').eq('activo', true).neq('costeo_comprable', false).order('orden'),
      ]);
      setSuppliers((supps as Supplier[]) || []);
      setItems(its || []);

      // Pedido editable: el más reciente que sea borrador o devuelto.
      // Si solo hay un 'enviado' sin consolidar, también lo cargamos para mostrarlo (read-only del estado).
      const { data: editable } = await supabase
        .from('supply_orders')
        .select('id, estado')
        .eq('employee_id', employeeId!)
        .in('estado', ['borrador', 'devuelto'])
        .order('created_at', { ascending: false })
        .limit(1);

      let target = editable && editable.length > 0 ? editable[0] : null;

      if (!target) {
        const { data: enviados } = await supabase
          .from('supply_orders')
          .select('id, estado')
          .eq('employee_id', employeeId!)
          .eq('estado', 'enviado')
          .is('consolidation_id', null)
          .order('created_at', { ascending: false })
          .limit(1);
        if (enviados && enviados.length > 0) target = enviados[0];
      }

      if (target) {
        setOrderId(target.id);
        setOrderEstado(target.estado as any);
        const { data: lineas } = await supabase
          .from('supply_order_items')
          .select('supply_item_id, cantidad, unidad')
          .eq('order_id', target.id);
        const map: Record<string, OrderItemRow> = {};
        (lineas || []).forEach((l) => {
          map[l.supply_item_id] = { supply_item_id: l.supply_item_id, cantidad: String(l.cantidad ?? ''), unidad: l.unidad || '' };
        });
        setRows(map);
      } else {
        setOrderId(null);
        setOrderEstado(null);
        setRows({});
      }
    } finally {
      setLoading(false);
    }
  };

  const groupedItems = useMemo(() => {
    const grouped: Record<string, { supplier: Supplier | null; items: SupplyItem[] }> = {};
    items.forEach((it) => {
      const key = it.supplier_id || 'sin_proveedor';
      if (!grouped[key]) {
        const supplier = suppliers.find((s) => s.id === it.supplier_id) || null;
        grouped[key] = { supplier, items: [] };
      }
      grouped[key].items.push(it);
    });
    return grouped;
  }, [items, suppliers]);

  const updateRow = (itemId: string, field: 'cantidad' | 'unidad', value: string) => {
    setRows((prev) => {
      const current = prev[itemId] || { supply_item_id: itemId, cantidad: '', unidad: '' };
      const next = { ...current, [field]: value };
      return { ...prev, [itemId]: next };
    });
  };

  const validRows = useMemo(() => {
    return Object.values(rows).filter((r) => r.cantidad && Number(r.cantidad) > 0 && r.unidad);
  }, [rows]);

  const isEditable = orderEstado === null || orderEstado === 'borrador' || orderEstado === 'devuelto';

  const persistOrder = async (estado: 'borrador' | 'enviado'): Promise<string | null> => {
    if (!employeeId) return null;
    let currentId = orderId;

    // Si el pedido actual es 'enviado' y se va a guardar borrador, crear uno nuevo (se merge al enviar)
    if (currentId && orderEstado === 'enviado' && estado === 'borrador') {
      currentId = null;
    }

    if (!currentId) {
      const { data: created, error: createErr } = await supabase
        .from('supply_orders')
        .insert({
          employee_id: employeeId,
          sucursal: employeeSucursal,
          estado,
          submitted_at: estado === 'enviado' ? new Date().toISOString() : null,
        })
        .select('id')
        .single();
      if (createErr || !created) {
        toast.error('No se pudo crear el pedido');
        return null;
      }
      currentId = created.id;
    } else {
      const { error: updErr } = await supabase
        .from('supply_orders')
        .update({
          estado,
          submitted_at: estado === 'enviado' ? new Date().toISOString() : null,
        })
        .eq('id', currentId);
      if (updErr) {
        toast.error('No se pudo actualizar el pedido');
        return null;
      }
      await supabase.from('supply_order_items').delete().eq('order_id', currentId);
    }

    if (validRows.length > 0) {
      const payload = validRows.map((r) => ({
        order_id: currentId!,
        supply_item_id: r.supply_item_id,
        cantidad: Number(r.cantidad),
        unidad: r.unidad,
      }));
      const { error: itemsErr } = await supabase.from('supply_order_items').insert(payload);
      if (itemsErr) {
        toast.error('No se pudieron guardar las líneas');
        return null;
      }
    }
    return currentId;
  };

  const mergeIntoExistingEnviadoIfAny = async (newOrderId: string) => {
    // Busca otro pedido 'enviado' sin consolidar del mismo empleado, distinto al actual
    const { data: others } = await supabase
      .from('supply_orders')
      .select('id')
      .eq('employee_id', employeeId!)
      .eq('estado', 'enviado')
      .is('consolidation_id', null)
      .neq('id', newOrderId)
      .order('created_at', { ascending: true });

    if (!others || others.length === 0) return newOrderId;

    // Mover líneas del nuevo al primer 'enviado' existente
    const targetId = others[0].id;
    const { data: newLines } = await supabase
      .from('supply_order_items')
      .select('supply_item_id, cantidad, unidad')
      .eq('order_id', newOrderId);
    if (newLines && newLines.length > 0) {
      const payload = newLines.map((l) => ({
        order_id: targetId,
        supply_item_id: l.supply_item_id,
        cantidad: l.cantidad,
        unidad: l.unidad,
      }));
      await supabase.from('supply_order_items').insert(payload);
    }
    // Marcar submitted_at más reciente
    await supabase.from('supply_orders').update({ submitted_at: new Date().toISOString() }).eq('id', targetId);
    // Borrar el nuevo pedido
    await supabase.from('supply_order_items').delete().eq('order_id', newOrderId);
    await supabase.from('supply_orders').delete().eq('id', newOrderId);
    return targetId;
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    const id = await persistOrder('borrador');
    setSaving(false);
    if (id) {
      toast.success('Borrador guardado');
      await loadAll();
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    const id = await persistOrder('enviado');
    if (!id) {
      setSubmitting(false);
      setPreviewOpen(false);
      return;
    }
    // Si es un pedido nuevo y ya existía otro 'enviado' sin consolidar, mergear
    const wasNew = orderEstado === null;
    if (wasNew) {
      await mergeIntoExistingEnviadoIfAny(id);
    }
    setSubmitting(false);
    setPreviewOpen(false);
    toast.success('Pedido enviado');
    await loadAll();
  };

  const handleRepeatLastOrder = async () => {
    if (!employeeId) return;
    if (!isEditable) {
      toast.error('No puedes repetir mientras hay un pedido enviado pendiente.');
      return;
    }
    // Buscar el último pedido del empleado que haya sido enviado o consolidado (no borrador)
    const { data: lastOrders, error } = await supabase
      .from('supply_orders')
      .select('id, created_at, estado')
      .eq('employee_id', employeeId)
      .in('estado', ['enviado', 'consolidado'])
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      toast.error('Error al buscar el pedido anterior');
      return;
    }
    if (!lastOrders || lastOrders.length === 0) {
      toast.info('No tienes pedidos anteriores para repetir');
      return;
    }

    const lastId = lastOrders[0].id;
    const { data: lastLines } = await supabase
      .from('supply_order_items')
      .select('supply_item_id, cantidad, unidad')
      .eq('order_id', lastId);

    if (!lastLines || lastLines.length === 0) {
      toast.info('El pedido anterior no tiene insumos');
      return;
    }

    // Solo cargar insumos que sigan activos
    const activeItemIds = new Set(items.map((i) => i.id));
    const merged: Record<string, OrderItemRow> = { ...rows };
    let added = 0;
    let skipped = 0;
    lastLines.forEach((l) => {
      if (!activeItemIds.has(l.supply_item_id)) {
        skipped++;
        return;
      }
      // Si ya hay una fila con cantidad, no la sobreescribe; sino la carga
      const existing = merged[l.supply_item_id];
      if (existing && existing.cantidad && Number(existing.cantidad) > 0) return;
      merged[l.supply_item_id] = {
        supply_item_id: l.supply_item_id,
        cantidad: String(l.cantidad ?? ''),
        unidad: l.unidad || '',
      };
      added++;
    });
    setRows(merged);
    if (added > 0) {
      toast.success(`Pedido anterior cargado (${added} insumos)${skipped > 0 ? ` · ${skipped} ya no disponibles` : ''}. Edítalo antes de enviar.`);
    } else {
      toast.info('No se cargaron insumos nuevos (ya estaban en el pedido actual).');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (allowed === false) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <AlertCircle className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">No tienes habilitada la función de pedido de insumos.</p>
        </CardContent>
      </Card>
    );
  }

  const itemNameById = (id: string) => items.find((i) => i.id === id)?.nombre || '';
  const supplierForItem = (id: string) => {
    const it = items.find((i) => i.id === id);
    if (!it?.supplier_id) return 'Sin proveedor';
    return suppliers.find((s) => s.id === it.supplier_id)?.nombre || 'Sin proveedor';
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Package className="h-6 w-6 text-primary" />
            Pedir Insumos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Sucursal: <span className="font-medium">{employeeSucursal}</span>
            {orderEstado === 'enviado' && (
              <Badge variant="secondary" className="ml-2">Pedido enviado · esperando consolidación</Badge>
            )}
            {orderEstado === 'devuelto' && (
              <Badge variant="destructive" className="ml-2">
                <Undo2 className="h-3 w-3 mr-1" />
                Pedido devuelto · edítalo y vuelve a enviarlo
              </Badge>
            )}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            variant="outline"
            onClick={handleRepeatLastOrder}
            disabled={saving || submitting || !isEditable}
            title="Carga los insumos del último pedido enviado"
          >
            <RotateCcw className="h-4 w-4 mr-2" />
            Repetir pedido
          </Button>
          <Button variant="outline" onClick={handleSaveDraft} disabled={saving || submitting}>
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Guardar borrador
          </Button>
          <Button onClick={() => setPreviewOpen(true)} disabled={saving || submitting || validRows.length === 0}>
            <Send className="h-4 w-4 mr-2" />
            Revisar y Enviar
          </Button>
        </div>
      </div>

      {suppliers.length > 0 && (
        <Card>
          <CardContent className="py-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-muted-foreground font-medium shrink-0">Filtrar proveedor:</span>
              <div className="flex-1 min-w-[180px] max-w-xs">
                <Select value={supplierFilter} onValueChange={setSupplierFilter}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los proveedores</SelectItem>
                    {suppliers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
                    ))}
                    <SelectItem value="sin_proveedor">Sin proveedor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {supplierFilter !== 'all' && (
                <Button variant="ghost" size="sm" onClick={() => setSupplierFilter('all')} className="h-9">
                  Limpiar
                </Button>
              )}
              {validRows.length > 0 && (
                <Badge variant="secondary" className="ml-auto">{validRows.length} con cantidad</Badge>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {items.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Aún no hay insumos configurados. Contacta a administración.
          </CardContent>
        </Card>
      )}

      {Object.entries(groupedItems)
        .filter(([key]) => supplierFilter === 'all' || key === supplierFilter)
        .map(([key, group]) => {
        const cutoff = group.supplier ? cutoffLabel(group.supplier.cutoff_day_of_week) : null;
        return (
          <Card key={key}>
            <CardHeader>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <CardTitle className="text-base">{group.supplier?.nombre || 'Sin proveedor'}</CardTitle>
                {cutoff && (
                  <Badge variant="outline" className="gap-1 text-xs">
                    <CalendarClock className="h-3 w-3" />
                    {cutoff}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {group.items.map((it) => {
                  const row = rows[it.id] || { supply_item_id: it.id, cantidad: '', unidad: '' };
                  return (
                    <div key={it.id} className="grid grid-cols-12 gap-2 items-center py-1.5 border-b border-border/50 last:border-0">
                      <div className="col-span-12 sm:col-span-6 text-sm">{it.nombre}</div>
                      <div className="col-span-6 sm:col-span-3">
                        <Input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          placeholder="Cantidad"
                          value={row.cantidad}
                          onChange={(e) => updateRow(it.id, 'cantidad', e.target.value)}
                          className="h-9"
                          disabled={!isEditable}
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-3">
                        <Select value={row.unidad} onValueChange={(v) => updateRow(it.id, 'unidad', v)} disabled={!isEditable}>
                          <SelectTrigger className="h-9">
                            <SelectValue placeholder="Unidad" />
                          </SelectTrigger>
                          <SelectContent>
                            {it.unidades_permitidas.map((u) => (
                              <SelectItem key={u} value={u}>{u}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        );
      })}

      {tracking.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Seguimiento de tus pedidos</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {tracking.map((o) => {
              const done = o.lines.filter((l) => l.estado === 'recibido').length;
              const transit = o.lines.filter((l) => l.estado === 'en_transito').length;
              return (
                <div key={o.id} className="rounded-lg border border-border">
                  <div className="flex justify-between items-center gap-2 px-3 pt-3 pb-2 text-sm">
                    <span className="font-medium">Pedido del {o.submitted_at ? new Date(o.submitted_at).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short' }) : '—'}</span>
                    <div className="flex gap-1">
                      {transit > 0 && <Badge>{transit} en tránsito</Badge>}
                      <Badge variant="outline">{done}/{o.lines.length} recibidos</Badge>
                    </div>
                  </div>
                  <div className="divide-y divide-border">
                    {o.lines.map((l) => (
                      <div key={l.id} className="px-3 py-3 text-sm">
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <div className={l.estado === 'recibido' ? 'text-muted-foreground' : 'font-medium'}>{l.nombre}</div>
                            <div className="text-xs text-muted-foreground">
                              Pediste {l.cantidad} {l.unidad}
                              {l.estado !== 'pendiente' && ` · compraron ${l.cantidad_comprada ?? l.cantidad}${l.presentacion ? ` (${l.presentacion})` : ''}`}
                              {l.estado === 'recibido' && ` · recibiste ${l.cantidad_recibida ?? '—'}`}
                            </div>
                          </div>
                          {l.estado === 'recibido' && <span className="text-primary text-xs flex items-center gap-1 whitespace-nowrap"><CheckCircle2 className="h-3 w-3" />Recibido</span>}
                          {l.estado === 'pendiente' && <span className="text-xs text-muted-foreground whitespace-nowrap">Pendiente</span>}
                          {l.estado === 'en_transito' && <span className="text-xs font-medium flex items-center gap-1 whitespace-nowrap"><Truck className="h-3 w-3" />En tránsito</span>}
                        </div>
                        {l.nota_compra && <div className="text-xs text-primary mt-1">Nota del comprador: {l.nota_compra}</div>}
                        {l.estado === 'en_transito' && (
                          <Button size="sm" className="w-full mt-2 h-10" onClick={() => openReceive(l)}>Marcar como recibido</Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Sheet open={!!recv} onOpenChange={(o) => !o && setRecv(null)}>
        <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {recv && (
            <>
              <SheetHeader className="text-left">
                <SheetTitle>Recibir {recv.nombre}</SheetTitle>
                <SheetDescription>Pediste {recv.cantidad} {recv.unidad}. Confirma lo que llegó. Solo registra la llegada.</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 mt-4">
                <div>
                  <Label>{`Cantidad recibida (${recv.unidad})`}</Label>
                  <Input className="h-12 text-lg" type="number" inputMode="decimal" min={0} value={recvForm.cantidad} onChange={(e) => setRecvForm({ ...recvForm, cantidad: e.target.value })} />
                </div>
                <Button className="w-full h-12 text-base" onClick={confirmReceive} disabled={recvBusy}>
                  {recvBusy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}Confirmar recibido
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Revisar pedido</DialogTitle>
            <DialogDescription>
              Solo se enviarán los insumos con cantidad y unidad ingresadas ({validRows.length}).
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[50vh] overflow-y-auto space-y-1 border rounded-md p-3">
            {validRows.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">Sin insumos para enviar</p>
            )}
            {validRows.map((r) => (
              <div key={r.supply_item_id} className="flex justify-between text-sm py-1 border-b border-border/50 last:border-0">
                <div>
                  <div className="font-medium">{itemNameById(r.supply_item_id)}</div>
                  <div className="text-xs text-muted-foreground">{supplierForItem(r.supply_item_id)}</div>
                </div>
                <div className="text-right whitespace-nowrap">
                  {r.cantidad} {r.unidad}
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewOpen(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={submitting || validRows.length === 0}>
              {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PortalSupplyOrders;
