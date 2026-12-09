import { PageHeader } from '@/components/admin/PageHeader';
import { QuickSheet, FilterChips, SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { EmptyState } from '@/components/admin/EmptyState';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useConfirm } from '@/hooks/useConfirm';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Package, Send, Loader2, CheckCircle2, ChevronDown, ChevronRight, Trash2, Undo2, Plus, FileDown, History, RotateCcw, MoreHorizontal } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { generateConsolidatedPDF, generateBreakdownPDF } from '@/lib/generateSupplyConsolidationPDF';

interface PendingOrder {
  id: string;
  employee_id: string;
  sucursal: string;
  submitted_at: string | null;
  employees?: { nombre: string; apellido: string | null } | null;
  itemsCount: number;
}

interface OrderLine {
  id: string;
  supply_item_id: string;
  cantidad: number;
  unidad: string;
  itemName: string;
  supplierName: string;
  unidades_permitidas: string[];
}

interface Consolidation {
  id: string;
  estado: string;
  enviado_at: string | null;
  recipient_email: string | null;
  created_at: string;
  ordersCount: number;
}

interface ConsolidatedRow {
  supplierName: string;
  itemName: string;
  unidad: string;
  total: number;
  desglose: { sucursal: string; empleado: string; cantidad: number }[];
}

const SupplyOrders = () => {
  const confirm = useConfirm();
  const { user } = useAuth();
  const [tab, setTab] = useState('pending');
  const [pending, setPending] = useState<PendingOrder[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [consolidations, setConsolidations] = useState<Consolidation[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detailRows, setDetailRows] = useState<ConsolidatedRow[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [sending, setSending] = useState(false);

  // Pending order detail/edit
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [sucFilter, setSucFilter] = useState('todas');
  const [pendingSort, setPendingSort] = useState<SortState<'sucursal' | 'empleado' | 'fecha' | 'lineas'>>({ key: 'fecha', direction: 'desc' });
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [orderLines, setOrderLines] = useState<OrderLine[]>([]);
  const [loadingLines, setLoadingLines] = useState(false);
  const [savingLines, setSavingLines] = useState(false);
  const [returnDialogOpen, setReturnDialogOpen] = useState(false);
  const [returnOrderId, setReturnOrderId] = useState<string | null>(null);
  const [returnComment, setReturnComment] = useState('');
  const [returning, setReturning] = useState(false);

  // Add orphan to existing consolidation
  const [addOrderId, setAddOrderId] = useState<string | null>(null);
  const [addTargetCons, setAddTargetCons] = useState<string>('');
  const [addingToCons, setAddingToCons] = useState(false);

  // Historial
  const HISTORY_LIMIT = 8;
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<Consolidation[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState<string | null>(null);
  const [historyDetail, setHistoryDetail] = useState<ConsolidatedRow[]>([]);
  const [loadingHistoryDetail, setLoadingHistoryDetail] = useState(false);
  const [reordering, setReordering] = useState<string | null>(null);

  // Pedido manual (Plan B)
  const [manualOpen, setManualOpen] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualEmployees, setManualEmployees] = useState<{ id: string; nombre: string; apellido: string | null; sucursal: string }[]>([]);
  const [manualSuppliers, setManualSuppliers] = useState<{ id: string; nombre: string }[]>([]);
  const [manualItems, setManualItems] = useState<{ id: string; nombre: string; supplier_id: string | null; unidades_permitidas: string[]; orden: number }[]>([]);
  const [manualEmployeeId, setManualEmployeeId] = useState<string>('');
  const [manualSupplierFilter, setManualSupplierFilter] = useState<string>('all');
  const [manualRows, setManualRows] = useState<Record<string, { cantidad: string; unidad: string }>>({});

  const loadPending = async () => {
    const { data } = await supabase
      .from('supply_orders')
      .select('id, employee_id, sucursal, submitted_at, employees:employee_id(nombre, apellido), supply_order_items(count)')
      .eq('estado', 'enviado')
      .is('consolidation_id', null)
      .order('submitted_at', { ascending: false });
    const formatted: PendingOrder[] = (data || []).map((o: any) => ({
      id: o.id,
      employee_id: o.employee_id,
      sucursal: o.sucursal,
      submitted_at: o.submitted_at,
      employees: o.employees,
      itemsCount: o.supply_order_items?.[0]?.count ?? 0,
    }));
    setPending(formatted);
  };

  const loadConsolidations = async () => {
    const { data } = await supabase
      .from('supply_consolidations')
      .select('id, estado, enviado_at, recipient_email, created_at, supply_orders(count)')
      .order('created_at', { ascending: false });
    const formatted: Consolidation[] = (data || []).map((c: any) => ({
      id: c.id,
      estado: c.estado,
      enviado_at: c.enviado_at,
      recipient_email: c.recipient_email,
      created_at: c.created_at,
      ordersCount: c.supply_orders?.[0]?.count ?? 0,
    }));
    setConsolidations(formatted);
  };

  useEffect(() => {
    loadPending();
    loadConsolidations();
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const loadOrderLines = async (orderId: string) => {
    setLoadingLines(true);
    setExpandedOrder(orderId);
    const { data } = await supabase
      .from('supply_order_items')
      .select('id, supply_item_id, cantidad, unidad, supply_items:supply_item_id(nombre, unidades_permitidas, suppliers:supplier_id(nombre))')
      .eq('order_id', orderId)
      .order('created_at');
    const lines: OrderLine[] = (data || []).map((l: any) => ({
      id: l.id,
      supply_item_id: l.supply_item_id,
      cantidad: Number(l.cantidad),
      unidad: l.unidad,
      itemName: l.supply_items?.nombre || 'Insumo',
      supplierName: l.supply_items?.suppliers?.nombre || 'Sin proveedor',
      unidades_permitidas: l.supply_items?.unidades_permitidas || [],
    }));
    setOrderLines(lines);
    setLoadingLines(false);
  };

  const updateLine = (id: string, field: 'cantidad' | 'unidad', value: string) => {
    setOrderLines((prev) =>
      prev.map((l) => (l.id === id ? { ...l, [field]: field === 'cantidad' ? Number(value) || 0 : value } : l))
    );
  };

  const removeLine = async (id: string) => {
    if (!await confirm('¿Eliminar esta línea del pedido?')) return;
    const { error } = await supabase.from('supply_order_items').delete().eq('id', id);
    if (error) {
      toast.error('No se pudo eliminar');
      return;
    }
    setOrderLines((prev) => prev.filter((l) => l.id !== id));
    toast.success('Línea eliminada');
    loadPending();
  };

  const saveLineEdits = async () => {
    setSavingLines(true);
    const invalid = orderLines.find((l) => !l.cantidad || l.cantidad <= 0 || !l.unidad);
    if (invalid) {
      toast.error('Todas las líneas deben tener cantidad y unidad válidas');
      setSavingLines(false);
      return;
    }
    const updates = orderLines.map((l) =>
      supabase.from('supply_order_items').update({ cantidad: l.cantidad, unidad: l.unidad }).eq('id', l.id)
    );
    const results = await Promise.all(updates);
    setSavingLines(false);
    if (results.some((r) => r.error)) {
      toast.error('Algunos cambios no se guardaron');
      return;
    }
    toast.success('Cambios guardados');
  };

  const openReturnDialog = (orderId: string) => {
    setReturnOrderId(orderId);
    setReturnComment('');
    setReturnDialogOpen(true);
  };

  const confirmReturn = async () => {
    if (!returnOrderId) return;
    setReturning(true);
    const { error } = await supabase
      .from('supply_orders')
      .update({ estado: 'devuelto' })
      .eq('id', returnOrderId);
    setReturning(false);
    if (error) {
      toast.error('No se pudo devolver el pedido');
      return;
    }
    toast.success('Pedido devuelto al empleado para edición');
    setReturnDialogOpen(false);
    setExpandedOrder(null);
    setOrderLines([]);
    loadPending();
  };

  const createConsolidation = async () => {
    if (selected.size === 0) {
      toast.error('Selecciona al menos un pedido');
      return;
    }
    setCreating(true);

    const { data: cfg } = await supabase
      .from('configuraciones')
      .select('valor')
      .eq('clave', 'supply_orders_recipient_email')
      .maybeSingle();
    const recipient = cfg?.valor || null;

    const { data: cons, error } = await supabase
      .from('supply_consolidations')
      .insert({
        created_by: user?.id,
        estado: 'pendiente',
        recipient_email: recipient,
      })
      .select('id')
      .single();
    if (error || !cons) {
      toast.error('No se pudo crear el consolidado');
      setCreating(false);
      return;
    }

    const ids = Array.from(selected);
    const { error: updErr } = await supabase
      .from('supply_orders')
      .update({ estado: 'consolidado', consolidation_id: cons.id })
      .in('id', ids);

    setCreating(false);
    if (updErr) {
      toast.error('No se pudieron asociar los pedidos');
      return;
    }
    toast.success('Consolidado creado');
    setSelected(new Set());
    await Promise.all([loadPending(), loadConsolidations()]);
    setTab('consolidated');
  };

  const addOrderToConsolidation = async () => {
    if (!addOrderId || !addTargetCons) return;
    setAddingToCons(true);
    const { error } = await supabase
      .from('supply_orders')
      .update({ estado: 'consolidado', consolidation_id: addTargetCons })
      .eq('id', addOrderId);
    setAddingToCons(false);
    if (error) {
      toast.error('No se pudo agregar al consolidado');
      return;
    }
    toast.success('Pedido agregado al consolidado existente');
    setAddOrderId(null);
    setAddTargetCons('');
    await Promise.all([loadPending(), loadConsolidations()]);
    if (expanded === addTargetCons) loadDetail(addTargetCons);
  };

  const loadHistory = async () => {
    setLoadingHistory(true);
    setHistoryExpanded(null);
    setHistoryDetail([]);
    // Tomar todos los consolidados enviados
    const { data: all } = await supabase
      .from('supply_consolidations')
      .select('id, estado, enviado_at, recipient_email, created_at, supply_orders(count)')
      .eq('estado', 'enviado')
      .order('enviado_at', { ascending: false });

    const list: Consolidation[] = (all || []).map((c: any) => ({
      id: c.id,
      estado: c.estado,
      enviado_at: c.enviado_at,
      recipient_email: c.recipient_email,
      created_at: c.created_at,
      ordersCount: c.supply_orders?.[0]?.count ?? 0,
    }));

    // Conservar los HISTORY_LIMIT más recientes y descartar el resto
    const keep = list.slice(0, HISTORY_LIMIT);
    const drop = list.slice(HISTORY_LIMIT);
    if (drop.length > 0) {
      const dropIds = drop.map((c) => c.id);
      // Recolectar las órdenes vinculadas para eliminar primero los items
      const { data: ordersToDrop } = await supabase
        .from('supply_orders')
        .select('id')
        .in('consolidation_id', dropIds);
      const orderIds = (ordersToDrop || []).map((o: any) => o.id);
      if (orderIds.length > 0) {
        await supabase.from('supply_order_items').delete().in('order_id', orderIds);
        await supabase.from('supply_orders').delete().in('id', orderIds);
      }
      await supabase.from('supply_consolidations').delete().in('id', dropIds);
    }

    setHistory(keep);
    setLoadingHistory(false);
  };

  const openHistory = async () => {
    setHistoryOpen(true);
    await loadHistory();
  };

  const loadHistoryDetail = async (consolidationId: string) => {
    if (historyExpanded === consolidationId) {
      setHistoryExpanded(null);
      setHistoryDetail([]);
      return;
    }
    setLoadingHistoryDetail(true);
    setHistoryExpanded(consolidationId);

    const { data: orders } = await supabase
      .from('supply_orders')
      .select('id, sucursal, employees:employee_id(nombre, apellido)')
      .eq('consolidation_id', consolidationId);

    const orderIds = (orders || []).map((o) => o.id);
    if (orderIds.length === 0) {
      setHistoryDetail([]);
      setLoadingHistoryDetail(false);
      return;
    }

    const { data: items } = await supabase
      .from('supply_order_items')
      .select('order_id, supply_item_id, cantidad, unidad, supply_items:supply_item_id(nombre, supplier_id, suppliers:supplier_id(nombre))')
      .in('order_id', orderIds);

    const orderMap = new Map<string, any>();
    (orders || []).forEach((o: any) => orderMap.set(o.id, o));

    const grouped: Record<string, ConsolidatedRow> = {};
    (items || []).forEach((it: any) => {
      const key = `${it.supply_item_id}__${it.unidad}`;
      if (!grouped[key]) {
        grouped[key] = {
          supplierName: it.supply_items?.suppliers?.nombre || 'Sin proveedor',
          itemName: it.supply_items?.nombre || 'Insumo',
          unidad: it.unidad,
          total: 0,
          desglose: [],
        };
      }
      const ord = orderMap.get(it.order_id);
      grouped[key].total += Number(it.cantidad);
      grouped[key].desglose.push({
        sucursal: ord?.sucursal || '—',
        empleado: ord ? `${ord.employees?.nombre || ''} ${ord.employees?.apellido || ''}`.trim() : '—',
        cantidad: Number(it.cantidad),
      });
    });

    const rows = Object.values(grouped).sort((a, b) => {
      if (a.supplierName !== b.supplierName) return a.supplierName.localeCompare(b.supplierName);
      return a.itemName.localeCompare(b.itemName);
    });
    setHistoryDetail(rows);
    setLoadingHistoryDetail(false);
  };

  const reorderFromHistory = async (consolidationId: string) => {
    setReordering(consolidationId);
    try {
      // Tomar las órdenes originales con sus items
      const { data: orders } = await supabase
        .from('supply_orders')
        .select('id, employee_id, sucursal')
        .eq('consolidation_id', consolidationId);
      if (!orders || orders.length === 0) {
        toast.error('Este pedido no tiene órdenes asociadas');
        return;
      }
      const orderIds = orders.map((o) => o.id);
      const { data: items } = await supabase
        .from('supply_order_items')
        .select('order_id, supply_item_id, cantidad, unidad')
        .in('order_id', orderIds);

      // Agrupar items por orden original
      const itemsByOrder: Record<string, { supply_item_id: string; cantidad: number; unidad: string }[]> = {};
      (items || []).forEach((it: any) => {
        if (!itemsByOrder[it.order_id]) itemsByOrder[it.order_id] = [];
        itemsByOrder[it.order_id].push({
          supply_item_id: it.supply_item_id,
          cantidad: Number(it.cantidad),
          unidad: it.unidad,
        });
      });

      // Crear nuevas órdenes (estado 'enviado', sin consolidation) clonadas
      const now = new Date().toISOString();
      const inserts = orders.map((o: any) => ({
        employee_id: o.employee_id,
        sucursal: o.sucursal,
        estado: 'enviado',
        submitted_at: now,
      }));
      const { data: newOrders, error: insErr } = await supabase
        .from('supply_orders')
        .insert(inserts)
        .select('id');
      if (insErr || !newOrders) {
        toast.error('No se pudieron crear las nuevas órdenes');
        return;
      }

      // Mapear orden vieja -> nueva por índice
      const newItemsPayload: any[] = [];
      orders.forEach((oldOrder: any, idx: number) => {
        const newId = newOrders[idx].id;
        const lines = itemsByOrder[oldOrder.id] || [];
        lines.forEach((l) => {
          newItemsPayload.push({
            order_id: newId,
            supply_item_id: l.supply_item_id,
            cantidad: l.cantidad,
            unidad: l.unidad,
          });
        });
      });

      if (newItemsPayload.length > 0) {
        const { error: itErr } = await supabase.from('supply_order_items').insert(newItemsPayload);
        if (itErr) {
          toast.error('No se pudieron clonar las líneas');
          return;
        }
      }

      toast.success('Pedido recreado en pendientes. Revísalo y consolida.');
      setHistoryOpen(false);
      await loadPending();
      setTab('pending');
    } finally {
      setReordering(null);
    }
  };

  const openManualDialog = async () => {
    setManualOpen(true);
    setManualEmployeeId('');
    setManualSupplierFilter('all');
    setManualRows({});
    // Cargar empleados con permiso, proveedores e insumos activos
    const [{ data: emps }, { data: supps }, { data: its }] = await Promise.all([
      supabase.from('employees').select('id, nombre, apellido, sucursal').eq('activo', true).eq('puede_pedir_insumos', true).order('nombre'),
      supabase.from('suppliers').select('id, nombre').eq('activo', true).order('nombre'),
      supabase.from('supply_items').select('id, nombre, supplier_id, unidades_permitidas, orden').eq('activo', true).neq('costeo_comprable', false).order('orden'),
    ]);
    setManualEmployees(emps || []);
    setManualSuppliers(supps || []);
    setManualItems(its || []);
  };

  const updateManualRow = (itemId: string, field: 'cantidad' | 'unidad', value: string) => {
    setManualRows((prev) => {
      const cur = prev[itemId] || { cantidad: '', unidad: '' };
      return { ...prev, [itemId]: { ...cur, [field]: value } };
    });
  };

  const submitManualOrder = async () => {
    if (!manualEmployeeId) {
      toast.error('Selecciona un empleado / sucursal');
      return;
    }
    const validLines = Object.entries(manualRows)
      .filter(([, r]) => r.cantidad && Number(r.cantidad) > 0 && r.unidad)
      .map(([itemId, r]) => ({ supply_item_id: itemId, cantidad: Number(r.cantidad), unidad: r.unidad }));
    if (validLines.length === 0) {
      toast.error('Agrega al menos un insumo con cantidad y unidad');
      return;
    }
    const emp = manualEmployees.find((e) => e.id === manualEmployeeId);
    if (!emp) return;

    setManualSaving(true);
    const { data: created, error } = await supabase
      .from('supply_orders')
      .insert({
        employee_id: emp.id,
        sucursal: emp.sucursal,
        estado: 'enviado',
        submitted_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    if (error || !created) {
      toast.error('No se pudo crear el pedido manual');
      setManualSaving(false);
      return;
    }
    const payload = validLines.map((l) => ({ ...l, order_id: created.id }));
    const { error: itErr } = await supabase.from('supply_order_items').insert(payload);
    setManualSaving(false);
    if (itErr) {
      toast.error('Pedido creado pero las líneas fallaron');
      return;
    }
    toast.success('Pedido manual creado y agregado a pendientes');
    setManualOpen(false);
    await loadPending();
    setTab('pending');
  };

  const loadDetail = async (consolidationId: string) => {
    setLoadingDetail(true);
    setExpanded(consolidationId);

    const { data: orders } = await supabase
      .from('supply_orders')
      .select('id, sucursal, employees:employee_id(nombre, apellido)')
      .eq('consolidation_id', consolidationId);

    const orderIds = (orders || []).map((o) => o.id);
    if (orderIds.length === 0) {
      setDetailRows([]);
      setLoadingDetail(false);
      return;
    }

    const { data: items } = await supabase
      .from('supply_order_items')
      .select('order_id, supply_item_id, cantidad, unidad, supply_items:supply_item_id(nombre, supplier_id, suppliers:supplier_id(nombre))')
      .in('order_id', orderIds);

    const orderMap = new Map<string, any>();
    (orders || []).forEach((o: any) => orderMap.set(o.id, o));

    const grouped: Record<string, ConsolidatedRow> = {};
    (items || []).forEach((it: any) => {
      const key = `${it.supply_item_id}__${it.unidad}`;
      if (!grouped[key]) {
        grouped[key] = {
          supplierName: it.supply_items?.suppliers?.nombre || 'Sin proveedor',
          itemName: it.supply_items?.nombre || 'Insumo',
          unidad: it.unidad,
          total: 0,
          desglose: [],
        };
      }
      const ord = orderMap.get(it.order_id);
      grouped[key].total += Number(it.cantidad);
      grouped[key].desglose.push({
        sucursal: ord?.sucursal || '—',
        empleado: ord ? `${ord.employees?.nombre || ''} ${ord.employees?.apellido || ''}`.trim() : '—',
        cantidad: Number(it.cantidad),
      });
    });

    const rows = Object.values(grouped).sort((a, b) => {
      if (a.supplierName !== b.supplierName) return a.supplierName.localeCompare(b.supplierName);
      return a.itemName.localeCompare(b.itemName);
    });
    setDetailRows(rows);
    setLoadingDetail(false);
  };

  const sendConsolidation = async (id: string) => {
    setSending(true);
    const { error } = await supabase.functions.invoke('send-supply-consolidation', {
      body: { consolidationId: id },
    });
    setSending(false);
    if (error) {
      toast.error(error.message || 'Error al enviar');
      return;
    }
    toast.success('Pedido enviado por correo');
    loadConsolidations();
  };

  const pendingConsolidations = consolidations.filter((c) => c.estado !== 'enviado');

  // ---- Solo presentación ----
  const orderBy = (p: PendingOrder) => p.employees ? `${p.employees.nombre} ${p.employees.apellido || ''}`.trim() : '—';
  const orderDate = (p: PendingOrder) => p.submitted_at ? format(parseISO(p.submitted_at), "d MMM yyyy HH:mm", { locale: es }) : '—';
  const pendingSucursales = [...new Set(pending.map(p => p.sucursal))].sort((a, b) => a.localeCompare(b, 'es'));
  const pendingValue = (p: PendingOrder) => ({ sucursal: p.sucursal, empleado: orderBy(p), fecha: p.submitted_at ?? '', lineas: p.itemsCount })[pendingSort.key];
  const visiblePending = pending.filter(p => sucFilter === 'todas' || p.sucursal === sucFilter)
    .map((p, i) => ({ p, i })).sort((a, b) => compareValues(pendingValue(a.p), pendingValue(b.p)) * (pendingSort.direction === 'asc' ? 1 : -1) || a.i - b.i).map(x => x.p);
  const openOrder = pending.find(p => p.id === expandedOrder) ?? null;
  const toggleGroup = (key: string) => setCollapsed(prev => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  /** Líneas consolidadas agrupadas por proveedor (mismo orden que hoy); tarjetas en móvil y tabla en escritorio. */
  const consolidatedRows = (rows: ConsolidatedRow[], desglose: boolean, scope: string) => {
    if (rows.length === 0) return <p className="py-4 text-center text-sm text-muted-foreground">Sin líneas</p>;
    const groups: { name: string; rows: ConsolidatedRow[] }[] = [];
    rows.forEach(r => { const g = groups[groups.length - 1]; if (g && g.name === r.supplierName) g.rows.push(r); else groups.push({ name: r.supplierName, rows: [r] }); });
    return <div className="space-y-2">{groups.map((g, gi) => { const key = `${scope}-${gi}`; const open = !collapsed.has(key); return <section key={key} className="overflow-hidden rounded-xl border border-border">
      <button type="button" onClick={() => toggleGroup(key)} aria-expanded={open} className="flex min-h-11 w-full items-center justify-between gap-3 bg-muted/40 px-3 text-left text-sm font-semibold">
        <span className="flex min-w-0 items-center gap-2">{open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}<span className="truncate">{g.name}</span></span>
        <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">{g.rows.length} insumo{g.rows.length !== 1 ? 's' : ''}</span>
      </button>
      {open && <ul className="divide-y divide-border">{g.rows.map((r, idx) => <li key={idx} className="flex flex-col gap-1 px-3 py-2.5 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,3fr)] lg:items-start lg:gap-4">
        <div className="flex items-baseline justify-between gap-3 lg:contents"><span className="min-w-0 break-words font-medium">{r.itemName}</span><span className="shrink-0 font-bold tabular-nums lg:text-right">{r.total} <span className="font-normal text-muted-foreground">{r.unidad}</span></span></div>
        {desglose && <div className="text-xs text-muted-foreground">{r.desglose.map((d, i) => <div key={i} className="break-words">{d.sucursal} · {d.empleado}: <span className="tabular-nums">{d.cantidad}</span></div>)}</div>}
      </li>)}</ul>}
    </section>; })}</div>;
  };

  return (
    <div className="space-y-4">
      <PageHeader title={<>Pedidos de Insumos</>} description={<>Consolida pedidos de sucursales y envía por correo</>} actions={<div className="grid w-full grid-cols-[1fr_auto] gap-2 lg:flex lg:w-auto">
        <Button className="admin-touch rounded-lg" onClick={createConsolidation} disabled={creating || selected.size === 0}>
          {creating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}Crear consolidado ({selected.size})
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" className="admin-touch gap-1 rounded-lg" aria-label="Más acciones"><MoreHorizontal className="h-4 w-4" /><span className="hidden sm:inline">Más acciones</span></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-xl shadow-elev-lg">
            <DropdownMenuItem className="admin-touch" onSelect={openManualDialog}><Plus className="h-4 w-4 mr-2" />Crear pedido manual</DropdownMenuItem>
            <DropdownMenuItem className="admin-touch" onSelect={openHistory}><History className="h-4 w-4 mr-2" />Historial de pedidos</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="-mx-4 flex h-auto w-[calc(100%+2rem)] justify-start gap-1 overflow-x-auto rounded-none border-b border-border bg-transparent px-4 pb-1 lg:mx-0 lg:w-full lg:px-0">
          <TabsTrigger className="min-h-11 shrink-0 rounded-lg" value="pending">Pedidos pendientes ({pending.length})</TabsTrigger>
          <TabsTrigger className="min-h-11 shrink-0 rounded-lg" value="consolidated">Consolidados ({consolidations.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-3">
          <p className="text-sm text-muted-foreground">Toca un pedido para revisar, ajustar o devolver al empleado. Marca varios para consolidar.</p>
          {pendingSucursales.length > 1 && <FilterChips<string> label="Sucursal" value={sucFilter} onChange={setSucFilter} options={[{ value: 'todas', label: 'Todas las sucursales', count: pending.length }, ...pendingSucursales.map(s => ({ value: s, label: s, count: pending.filter(p => p.sucursal === s).length }))]} />}
          {pending.length === 0 ? (
            <div className="rounded-xl border border-border bg-card shadow-elev-sm"><EmptyState icon={Package} text={<>Sin pedidos pendientes</>} /></div>
          ) : (<>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:hidden">{visiblePending.map(p => <li key={p.id} className="flex items-center">
              <label className="flex h-16 w-12 shrink-0 cursor-pointer items-center justify-center"><Checkbox className="admin-checkbox" aria-label={`Seleccionar pedido de ${p.sucursal}`} checked={selected.has(p.id)} onCheckedChange={() => toggle(p.id)} /></label>
              <button type="button" onClick={() => loadOrderLines(p.id)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pr-4 text-left hover:bg-muted/40">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.sucursal}</span><span className="block truncate text-sm text-muted-foreground">{orderBy(p)} · {orderDate(p)}</span><StatusIndicator tone="warm">Sin consolidar</StatusIndicator></span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{p.itemsCount} líneas</span>
              </button>
            </li>)}</ul>
            <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:block"><table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/40"><tr>
                <th className="w-12" aria-label="Seleccionar" />
                <SortHeader sort={pendingSort} sortKey="sucursal" onSort={k => setPendingSort(s => toggleSort(s, k))}>Sucursal</SortHeader>
                <SortHeader sort={pendingSort} sortKey="empleado" onSort={k => setPendingSort(s => toggleSort(s, k))}>Pidió</SortHeader>
                <SortHeader sort={pendingSort} sortKey="fecha" onSort={k => setPendingSort(s => toggleSort(s, k))}>Fecha</SortHeader>
                <SortHeader sort={pendingSort} sortKey="lineas" onSort={k => setPendingSort(s => toggleSort(s, k))} className="text-right">Líneas</SortHeader>
                <th scope="col" className="h-11 px-3 text-left text-xs font-medium text-muted-foreground">Estado</th>
              </tr></thead>
              <tbody className="divide-y divide-border">{visiblePending.map(p => <tr key={p.id} onClick={() => loadOrderLines(p.id)} className="cursor-pointer hover:bg-muted/40">
                <td className="px-3" onClick={e => e.stopPropagation()}><Checkbox className="admin-checkbox" aria-label={`Seleccionar pedido de ${p.sucursal}`} checked={selected.has(p.id)} onCheckedChange={() => toggle(p.id)} /></td>
                <td className="px-3 py-3 font-semibold">{p.sucursal}</td>
                <td className="px-3 py-3 text-muted-foreground">{orderBy(p)}</td>
                <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{orderDate(p)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{p.itemsCount}</td>
                <td className="px-3 py-3"><StatusIndicator tone="warm">Sin consolidar</StatusIndicator></td>
              </tr>)}</tbody>
            </table></div>
          </>)}
        </TabsContent>

        <TabsContent value="consolidated" className="space-y-3">
          {consolidations.length === 0 && <div className="rounded-xl border border-border bg-card shadow-elev-sm"><EmptyState icon={Package} text={<>Sin consolidados</>} /></div>}
          {consolidations.map((c) => (
            <Card className="rounded-xl shadow-elev-sm" key={c.id}>
              <CardHeader>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <button
                    className="flex items-center gap-2 text-left"
                    onClick={() => (expanded === c.id ? setExpanded(null) : loadDetail(c.id))}
                  >
                    {expanded === c.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    <div>
                      <p className="font-medium">
                        Consolidado {format(parseISO(c.created_at), "d MMM yyyy HH:mm", { locale: es })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {c.ordersCount} pedidos · destinatario: {c.recipient_email || 'no configurado'}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <StatusIndicator tone={c.estado === 'enviado' ? 'primary' : 'warm'}>{c.estado === 'enviado' ? 'Enviado' : c.estado === 'borrador' ? 'Borrador' : c.estado}</StatusIndicator>
                    {c.estado !== 'enviado' && (
                      <Button className="admin-touch rounded-lg" size="sm" onClick={() => sendConsolidation(c.id)} disabled={sending || !c.recipient_email}>
                        {sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                        Aprobar y enviar
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              {expanded === c.id && (
                <CardContent>
                  {loadingDetail ? (
                    <div className="py-6 text-center"><Loader2 className="h-5 w-5 animate-spin inline" /></div>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2 mb-3 justify-end">
                        <Button className="admin-touch rounded-lg"
                          size="sm"
                          variant="outline"
                          onClick={() => generateConsolidatedPDF(detailRows, format(parseISO(c.created_at), "d MMM yyyy", { locale: es }))}
                          disabled={detailRows.length === 0}
                        >
                          <FileDown className="h-4 w-4 mr-2" />
                          PDF Consolidado
                        </Button>
                        <Button className="admin-touch rounded-lg"
                          size="sm"
                          variant="outline"
                          onClick={() => generateBreakdownPDF(detailRows, format(parseISO(c.created_at), "d MMM yyyy", { locale: es }))}
                          disabled={detailRows.length === 0}
                        >
                          <FileDown className="h-4 w-4 mr-2" />
                          PDF Desglose por sucursal
                        </Button>
                      </div>
                      {consolidatedRows(detailRows, true, c.id)}
                    </>
                  )}
                </CardContent>
              )}
            </Card>
          ))}
        </TabsContent>
      </Tabs>

      <QuickSheet open={!!expandedOrder} onClose={() => setExpandedOrder(null)} title={openOrder ? openOrder.sucursal : 'Pedido'} description={openOrder ? `${orderBy(openOrder)} · ${orderDate(openOrder)} · ${openOrder.itemsCount} líneas` : undefined}>
        <div className="mt-5 space-y-3">
          {loadingLines ? <div className="py-6 text-center"><Loader2 className="inline h-5 w-5 animate-spin" /></div>
            : orderLines.length === 0 ? <p className="py-3 text-center text-sm text-muted-foreground">Sin líneas</p>
            : <ul className="space-y-2">{orderLines.map(l => <li key={l.id} className="rounded-xl border border-border p-3">
              <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words font-semibold">{l.itemName}</p><p className="text-xs text-muted-foreground">{l.supplierName}</p></div>
                <Button size="icon" variant="ghost" className="h-11 w-11 shrink-0" aria-label={`Eliminar ${l.itemName}`} onClick={() => removeLine(l.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input type="number" min="0" step="0.01" aria-label="Cantidad" value={l.cantidad === 0 ? '' : l.cantidad} onChange={(e) => updateLine(l.id, 'cantidad', e.target.value)} className="admin-field h-11 rounded-lg text-base tabular-nums lg:h-10 lg:text-sm" />
                <Select value={l.unidad} onValueChange={(v) => updateLine(l.id, 'unidad', v)}>
                  <SelectTrigger aria-label="Unidad" className="admin-field h-11 rounded-lg text-base lg:h-10 lg:text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl shadow-elev-lg">{l.unidades_permitidas.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </li>)}</ul>}
          {orderLines.length > 0 && !loadingLines && <Button className="admin-touch w-full rounded-lg" onClick={saveLineEdits} disabled={savingLines}>{savingLines && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Guardar cambios</Button>}
          {openOrder && <div className="grid grid-cols-2 gap-2">
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => { toggle(openOrder.id); }}>{selected.has(openOrder.id) ? 'Quitar de selección' : 'Marcar para consolidar'}</Button>
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => { const id = openOrder.id; setExpandedOrder(null); openReturnDialog(id); }}><Undo2 className="mr-1 h-4 w-4" />Devolver</Button>
            {pendingConsolidations.length > 0 && <Button className="admin-touch col-span-2 rounded-lg" variant="outline" onClick={() => { const id = openOrder.id; setExpandedOrder(null); setAddOrderId(id); setAddTargetCons(''); }}><Plus className="mr-1 h-4 w-4" />Agregar a consolidado</Button>}
          </div>}
        </div>
      </QuickSheet>

      {/* Devolver al empleado */}
      <Dialog open={returnDialogOpen} onOpenChange={setReturnDialogOpen}>
        <DialogContent className="rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle>Devolver pedido al empleado</DialogTitle>
            <DialogDescription>
              El empleado podrá editar el pedido y volver a enviarlo. ¿Continuar?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setReturnDialogOpen(false)} disabled={returning}>Cancelar</Button>
            <Button className="admin-touch rounded-lg" onClick={confirmReturn} disabled={returning}>
              {returning ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Undo2 className="h-4 w-4 mr-2" />}
              Devolver
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Agregar a consolidado existente */}
      <Dialog open={!!addOrderId} onOpenChange={(o) => { if (!o) { setAddOrderId(null); setAddTargetCons(''); } }}>
        <DialogContent className="rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle>Agregar al consolidado existente</DialogTitle>
            <DialogDescription>Selecciona un consolidado pendiente para agregar este pedido.</DialogDescription>
          </DialogHeader>
          <Select value={addTargetCons} onValueChange={setAddTargetCons}>
            <SelectTrigger className="admin-field rounded-lg">
              <SelectValue placeholder="Selecciona consolidado" />
            </SelectTrigger>
            <SelectContent className="rounded-xl shadow-elev-lg">
              {pendingConsolidations.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {format(parseISO(c.created_at), "d MMM yyyy HH:mm", { locale: es })} ({c.ordersCount} pedidos)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setAddOrderId(null)} disabled={addingToCons}>Cancelar</Button>
            <Button className="admin-touch rounded-lg" onClick={addOrderToConsolidation} disabled={addingToCons || !addTargetCons}>
              {addingToCons ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
              Agregar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Historial de pedidos */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              Historial de pedidos enviados
            </DialogTitle>
            <DialogDescription>
              Se conservan los últimos {HISTORY_LIMIT} consolidados enviados. Los más antiguos se descartan automáticamente.
            </DialogDescription>
          </DialogHeader>

          {loadingHistory ? (
            <div className="py-8 text-center"><Loader2 className="h-5 w-5 animate-spin inline" /></div>
          ) : history.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground text-sm">Aún no hay pedidos enviados</p>
          ) : (
            <div className="space-y-2">
              {history.map((c) => (
                <Card key={c.id} className="border-border rounded-xl shadow-elev-sm">
                  <CardHeader className="py-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <button
                        className="flex items-center gap-2 text-left flex-1 min-w-0"
                        onClick={() => loadHistoryDetail(c.id)}
                      >
                        {historyExpanded === c.id ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                        <div className="min-w-0">
                          <p className="font-medium text-sm truncate">
                            Enviado {c.enviado_at ? format(parseISO(c.enviado_at), "d MMM yyyy HH:mm", { locale: es }) : '—'}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {c.ordersCount} pedidos · {c.recipient_email || 'sin destinatario'}
                          </p>
                        </div>
                      </button>
                      <Button className="admin-touch rounded-lg"
                        size="sm"
                        onClick={() => reorderFromHistory(c.id)}
                        disabled={reordering === c.id}
                      >
                        {reordering === c.id ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RotateCcw className="h-4 w-4 mr-2" />}
                        Volver a pedir
                      </Button>
                    </div>
                  </CardHeader>
                  {historyExpanded === c.id && (
                    <CardContent className="pt-0">
                      {loadingHistoryDetail ? (
                        <div className="py-4 text-center"><Loader2 className="h-4 w-4 animate-spin inline" /></div>
                      ) : historyDetail.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center py-3">Sin líneas</p>
                      ) : (
                        consolidatedRows(historyDetail, false, 'h' + c.id)
                      )}
                    </CardContent>
                  )}
                </Card>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Pedido manual (Plan B) */}
      <Dialog open={manualOpen} onOpenChange={(o) => { if (!manualSaving) setManualOpen(o); }}>
        <DialogContent className="sm:max-w-3xl rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Crear pedido manual (Plan B)
            </DialogTitle>
            <DialogDescription>
              Arma un pedido en nombre de un empleado/sucursal cuando ellos no puedan hacerlo. Se agregará a pendientes listo para consolidar.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Empleado / Sucursal</label>
                <Select value={manualEmployeeId} onValueChange={setManualEmployeeId}>
                  <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Selecciona empleado" /></SelectTrigger>
                  <SelectContent className="rounded-xl shadow-elev-lg">
                    {manualEmployees.length === 0 && (
                      <div className="px-2 py-3 text-xs text-muted-foreground">Sin empleados habilitados</div>
                    )}
                    {manualEmployees.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.nombre} {e.apellido || ''} · {e.sucursal}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Filtrar proveedor</label>
                <Select value={manualSupplierFilter} onValueChange={setManualSupplierFilter}>
                  <SelectTrigger className="admin-field rounded-lg"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl shadow-elev-lg">
                    <SelectItem value="all">Todos los proveedores</SelectItem>
                    {manualSuppliers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
                    ))}
                    <SelectItem value="sin_proveedor">Sin proveedor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="border rounded-lg max-h-[50vh] overflow-y-auto divide-y divide-border">
              {(() => {
                const grouped: Record<string, { name: string; items: typeof manualItems }> = {};
                manualItems.forEach((it) => {
                  const key = it.supplier_id || 'sin_proveedor';
                  if (manualSupplierFilter !== 'all' && key !== manualSupplierFilter) return;
                  if (!grouped[key]) {
                    const sup = manualSuppliers.find((s) => s.id === it.supplier_id);
                    grouped[key] = { name: sup?.nombre || 'Sin proveedor', items: [] };
                  }
                  grouped[key].items.push(it);
                });
                const entries = Object.entries(grouped);
                if (entries.length === 0) {
                  return <div className="py-6 text-center text-sm text-muted-foreground">Sin insumos para este filtro</div>;
                }
                return entries.map(([key, group]) => (
                  <div key={key}>
                    <div className="bg-muted/50 px-3 py-2 text-xs font-semibold sticky top-0">{group.name}</div>
                    <div className="p-2 space-y-1.5">
                      {group.items.map((it) => {
                        const r = manualRows[it.id] || { cantidad: '', unidad: '' };
                        return (
                          <div key={it.id} className="grid grid-cols-12 gap-2 items-center">
                            <div className="col-span-12 sm:col-span-6 text-sm">{it.nombre}</div>
                            <div className="col-span-6 sm:col-span-3">
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="Cantidad"
                                value={r.cantidad}
                                onChange={(e) => updateManualRow(it.id, 'cantidad', e.target.value)}
                                className="h-8"
                              />
                            </div>
                            <div className="col-span-6 sm:col-span-3">
                              <Select value={r.unidad} onValueChange={(v) => updateManualRow(it.id, 'unidad', v)}>
                                <SelectTrigger className="h-8"><SelectValue placeholder="Unidad" /></SelectTrigger>
                                <SelectContent className="rounded-xl shadow-elev-lg">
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
                  </div>
                ));
              })()}
            </div>

            <p className="text-xs text-muted-foreground">
              {Object.values(manualRows).filter((r) => r.cantidad && Number(r.cantidad) > 0 && r.unidad).length} insumos con cantidad y unidad
            </p>
          </div>

          <DialogFooter>
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setManualOpen(false)} disabled={manualSaving}>Cancelar</Button>
            <Button className="admin-touch rounded-lg" onClick={submitManualOrder} disabled={manualSaving}>
              {manualSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
              Crear pedido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SupplyOrders;
