import { useCachedRead } from '@/hooks/useCachedRead';
import { SwitchRow, MobileSaveBar, DIALOG_SAVE_BAR } from '@/components/settings/SettingsForm';
import { RecordList, RowActions } from '@/components/admin/RecordList';
import { FilterChips, SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { EmptyState } from '@/components/admin/EmptyState';
import { cn } from '@/lib/utils';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { useConfirm } from '@/hooks/useConfirm';
import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Plus, Edit, Trash2, Search, Mail, Truck, Package, Users as UsersIcon, Loader2 } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Link } from 'react-router-dom';
import { accionEliminarInsumo, detectarRepetidos, ordenarRepetidos } from '@/lib/repetidos';

const UNIDADES = ['Unidad', 'Caja', 'Kg', 'Lts'];
type CatalogSort = 'nombre' | 'proveedor' | 'unidad' | 'orden' | 'estado';
const SELECT_CLASS = 'h-11 w-full rounded-lg border border-input bg-background px-3 text-base lg:h-10 lg:text-sm';
const RepetidoBadge = ({ sobra }: { sobra: boolean }) => (
  <Badge variant="outline" className={sobra
    ? 'bg-warm/10 text-warm border-warm/30'
    : 'bg-catalog-keeper/10 text-catalog-keeper border-catalog-keeper/30'}>
    Repetido · {sobra ? 'sobra' : 'se conserva'}
  </Badge>
);

const DAYS_OF_WEEK = [
  { value: 0, label: 'Domingo' },
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
];

interface Supplier {
  id: string;
  nombre: string;
  contacto_email: string | null;
  telefono: string | null;
  activo: boolean;
  cutoff_day_of_week: number | null;
}

interface Item {
  id: string;
  nombre: string;
  supplier_id: string | null;
  unidades_permitidas: string[];
  orden: number;
  activo: boolean;
  unidad_base?: string | null;
  reemplazado_por?: string | null;
  repetido_de?: string | null;
  costeo_articulo_id?: number | null;
}

interface Empleado {
  id: string;
  nombre: string;
  apellido: string | null;
  sucursal: string;
  puede_pedir_insumos: boolean;
  activo: boolean | null;
}

const RecipientEmailCard = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const reload = useCachedRead('supply_recipient_email', async () => {
      const { data } = await supabase
        .from('configuraciones')
        .select('valor')
        .eq('clave', 'supply_orders_recipient_email')
        .maybeSingle();
      return data ?? null;
    }, (data) => {
      if (data) setEmail(data.valor || '');
      setLoading(false);
    }, () => setLoading(false));

  const save = async () => {
    setSaving(true);
    const { data: existing } = await supabase
      .from('configuraciones')
      .select('id')
      .eq('clave', 'supply_orders_recipient_email')
      .maybeSingle();
    if (existing) {
      await supabase.from('configuraciones').update({ valor: email }).eq('clave', 'supply_orders_recipient_email');
    } else {
      await supabase.from('configuraciones').insert({
        clave: 'supply_orders_recipient_email',
        valor: email,
        descripcion: 'Correo destino para pedidos consolidados de insumos',
      });
    }
    setSaving(false);
    void reload().catch(() => {});
    toast.success('Correo destino guardado');
  };

  if (loading) return null;

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Mail className="h-5 w-5 text-primary" />
          <div>
            <CardTitle>Correo destino del pedido consolidado</CardTitle>
            <CardDescription>Dirección a la que se enviará el pedido final aprobado</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2 lg:flex-row">
          <Input className="admin-field rounded-lg"
            type="email"
            placeholder="compras@empresa.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <MobileSaveBar>
            <Button className="admin-touch w-full rounded-lg lg:w-auto" onClick={save} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Guardar'}
            </Button>
          </MobileSaveBar>
        </div>
      </CardContent>
    </Card>
  );
};

const SuppliersManager = () => {
  const confirm = useConfirm();
  const [list, setList] = useState<Supplier[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState<{ nombre: string; contacto_email: string; telefono: string; activo: boolean; cutoff_day_of_week: number | null }>({
    nombre: '', contacto_email: '', telefono: '', activo: true, cutoff_day_of_week: null,
  });

  const load = useCachedRead('suppliers', async () => {
    const { data } = await supabase.from('suppliers').select('*').order('nombre');
    return data || [];
  }, setList);

  const openNew = () => {
    setEditing(null);
    setForm({ nombre: '', contacto_email: '', telefono: '', activo: true, cutoff_day_of_week: null });
    setOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setForm({
      nombre: s.nombre,
      contacto_email: s.contacto_email || '',
      telefono: s.telefono || '',
      activo: s.activo,
      cutoff_day_of_week: s.cutoff_day_of_week,
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.nombre.trim()) {
      toast.error('Nombre requerido');
      return;
    }
    const payload = {
      nombre: form.nombre.trim(),
      contacto_email: form.contacto_email.trim() || null,
      telefono: form.telefono.trim() || null,
      activo: form.activo,
      cutoff_day_of_week: form.cutoff_day_of_week,
    };
    if (editing) {
      const { error } = await supabase.from('suppliers').update(payload).eq('id', editing.id);
      if (error) return toast.error('Error al actualizar');
    } else {
      const { error } = await supabase.from('suppliers').insert(payload);
      if (error) return toast.error('Error al crear');
    }
    setOpen(false);
    toast.success('Guardado');
    load();
  };

  const del = async (id: string) => {
    if (!await confirm('¿Eliminar proveedor?')) return;
    const { error } = await supabase.from('suppliers').delete().eq('id', id);
    if (error) return toast.error('Error al eliminar');
    toast.success('Eliminado');
    load();
  };

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Proveedores</CardTitle>
              <CardDescription>A quién se le pide cada insumo y qué día.</CardDescription>
            </div>
          </div>
          <Button className="admin-touch rounded-lg" size="sm" onClick={openNew}>
            <Plus className="h-4 w-4 mr-2" />
            Agregar
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <RecordList rows={list} rowKey={(x) => x.id} label={(x) => x.nombre} empty="Sin proveedores"
          columns={[
            { key: 'nombre', label: 'Nombre', value: (x) => x.nombre, className: 'font-medium' },
            { key: 'tel', label: 'Teléfono', value: (x) => x.telefono || '—', className: 'text-muted-foreground' },
            { key: 'email', label: 'Email', value: (x) => x.contacto_email || '—', className: 'text-muted-foreground' },
            { key: 'dia', label: 'Día límite', value: (x) => x.cutoff_day_of_week ?? 99, render: (x) => x.cutoff_day_of_week !== null ? DAYS_OF_WEEK[x.cutoff_day_of_week].label : '—' },
            { key: 'activo', label: 'Activo', value: (x) => x.activo ? 'Sí' : 'No', render: (x) => <StatusIndicator tone={x.activo ? 'primary' : 'muted'}>{x.activo ? 'Sí' : 'No'}</StatusIndicator> },
          ]}
          mobile={(x) => <><p className="truncate font-semibold">{x.nombre}</p><p className="truncate text-xs text-muted-foreground">{x.telefono || 'Sin teléfono'} · {x.cutoff_day_of_week !== null ? `Límite ${DAYS_OF_WEEK[x.cutoff_day_of_week].label}` : 'Sin día límite'}</p><StatusIndicator tone={x.activo ? 'primary' : 'muted'}>{x.activo ? 'Activo' : 'Inactivo'}</StatusIndicator></>}
          actions={(x) => [{ label: 'Editar', icon: Edit, onClick: () => openEdit(x) }, { label: 'Eliminar', icon: Trash2, destructive: true, onClick: () => del(x.id) }]}
        />

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="rounded-xl shadow-elev-lg">
            <DialogHeader>
              <DialogTitle>{editing ? 'Editar' : 'Nuevo'} Proveedor</DialogTitle>
              <DialogDescription>Datos del proveedor</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Nombre *</Label>
                <Input className="admin-field rounded-lg" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
              </div>
              <div>
                <Label>Teléfono</Label>
                <Input className="admin-field rounded-lg" type="tel" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
              </div>
              <div>
                <Label>Email de contacto</Label>
                <Input className="admin-field rounded-lg" type="email" value={form.contacto_email} onChange={(e) => setForm({ ...form, contacto_email: e.target.value })} />
              </div>
              <div>
                <Label>Día límite semanal para pedidos</Label>
                <select
                  className={SELECT_CLASS}
                  value={form.cutoff_day_of_week === null ? '' : String(form.cutoff_day_of_week)}
                  onChange={(e) => setForm({ ...form, cutoff_day_of_week: e.target.value === '' ? null : Number(e.target.value) })}
                >
                  <option value="">— Sin límite —</option>
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground mt-1">Se mostrará a los empleados habilitados como recordatorio.</p>
              </div>
              <SwitchRow label="Activo">
                <Switch checked={form.activo} onCheckedChange={(v) => setForm({ ...form, activo: v })} />
              </SwitchRow>
            </div>
            <DialogFooter className={DIALOG_SAVE_BAR}>
              <Button className="admin-touch flex-1 rounded-lg sm:flex-none" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button className="admin-touch flex-1 rounded-lg sm:flex-none" onClick={save}>Guardar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};

const ItemsManager = () => {
  const [list, setList] = useState<Item[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState<{ nombre: string; supplier_id: string | null; unidades_permitidas: string[]; orden: number; activo: boolean; unidad_base?: string }>({
    nombre: '',
    supplier_id: null,
    unidades_permitidas: [...UNIDADES],
    orden: 0,
    activo: true,
  });

  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [sortDuplicates, setSortDuplicates] = useState(() => {
    try { return localStorage.getItem('supply-catalog-sort-duplicates') === 'true'; }
    catch { return false; }
  });
  const [removal, setRemoval] = useState<{ item: Item; pedidos: number } | null>(null);
  const [checkingRemoval, setCheckingRemoval] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const repetidos = useMemo(() => detectarRepetidos(list), [list]);
  const grupos = new Set([...repetidos.values()].map(it => it.grupo)).size;

  useEffect(() => {
    try { localStorage.setItem('supply-catalog-sort-duplicates', String(sortDuplicates)); }
    catch { /* Storage may be unavailable on this device. */ }
  }, [sortDuplicates]);

  const load = useCachedRead('supply_items', async () => {
    const [{ data: items }, { data: supps }] = await Promise.all([
      supabase.from('supply_items').select('*').order('orden').order('nombre'),
      supabase.from('suppliers').select('*').order('nombre'),
    ]);
    return { items: (items as Item[]) || [], supps: supps || [] };
  }, ({ items, supps }) => {
    setList(items);
    setSuppliers(supps);
  });

  const enBusqueda = list.filter((it) => it.nombre.toLowerCase().includes(search.toLowerCase()));
  const filtered = enBusqueda.filter((it) => showInactive || it.activo);
  // Solo presentación: el orden por columna aplica cuando no se agrupan los repetidos.
  const [sort, setSort] = useState<SortState<CatalogSort>>({ key: 'orden', direction: 'asc' });
  const proveedorDe = (it: Item) => suppliers.find((s) => s.id === it.supplier_id)?.nombre || 'Sin proveedor';
  const unidadDe = (it: Item) => it.unidad_base || (it.unidades_permitidas || []).join(', ');
  const valorOrden = (it: Item) => sort.key === 'nombre' ? it.nombre : sort.key === 'proveedor' ? proveedorDe(it) : sort.key === 'unidad' ? unidadDe(it) : sort.key === 'estado' ? (it.activo ? 'Activo' : 'Inactivo') : it.orden;
  const visible = sortDuplicates
    ? ordenarRepetidos(filtered, repetidos)
    : sort.key === 'orden' && sort.direction === 'asc' ? filtered
    : [...filtered].sort((a, b) => compareValues(valorOrden(a), valorOrden(b)) * (sort.direction === 'asc' ? 1 : -1));
  const ordenar = (k: CatalogSort) => { setSortDuplicates(false); setSort((prev) => toggleSort(prev, k)); };
  const meta = (it: Item, index: number) => {
    const repetido = repetidos.get(it.id);
    const anterior = index > 0 ? repetidos.get(visible[index - 1].id) : undefined;
    return {
      repetido, proveedor: proveedorDe(it), unidad: unidadDe(it),
      parent: it.reemplazado_por ? list.find((x) => x.id === it.reemplazado_por) : null,
      separador: !!(sortDuplicates && index > 0 && anterior && anterior.grupo !== repetido?.grupo),
    };
  };
  const accionesDe = (it: Item) => [
    { label: 'Editar', icon: Edit, onClick: () => openEdit(it) },
    { label: 'Eliminar', icon: Trash2, destructive: true, disabled: checkingRemoval !== null || removing, onClick: () => del(it) },
  ];

  const openNew = async () => {
    setEditing(null);
    setForm({ nombre: '', supplier_id: null, unidades_permitidas: [...UNIDADES], orden: 0, activo: true });
    const { data: supps } = await supabase.from('suppliers').select('*').eq('activo', true).order('nombre');
    setSuppliers(supps || []);
    setOpen(true);
  };

  const openEdit = async (it: Item) => {
    setEditing(it);
    setForm({
      nombre: it.nombre,
      supplier_id: it.supplier_id,
      unidades_permitidas: it.unidades_permitidas || [],
      unidad_base: it.unidad_base || '',
      orden: it.orden,
      activo: it.activo,
    });
    const { data: supps } = await supabase.from('suppliers').select('*').eq('activo', true).order('nombre');
    setSuppliers(supps || []);
    setOpen(true);
  };

  const save = async () => {
    if (!form.nombre.trim()) return toast.error('Nombre requerido');
    if (form.unidades_permitidas.length === 0) return toast.error('Selecciona al menos una unidad');

    const payload = {
      nombre: form.nombre,
      supplier_id: form.supplier_id,
      unidades_permitidas: form.unidades_permitidas,
      unidad_base: form.unidad_base || null,
      orden: form.orden,
      activo: form.activo,
    };
    if (editing) {
      const { error } = await supabase.from('supply_items').update(payload).eq('id', editing.id);
      if (error) return toast.error('Error al actualizar');
    } else {
      const { error } = await supabase.from('supply_items').insert(payload);
      if (error) return toast.error('Error al crear');
    }
    setOpen(false);
    toast.success('Guardado');
    load();
  };

  const countOrders = async (id: string) => {
    const { count, error } = await supabase.from('supply_order_items')
      .select('id', { count: 'exact', head: true }).eq('supply_item_id', id);
    if (error || count === null) throw new Error('No se pudo consultar el historial. No se modificó el insumo.');
    return count;
  };

  const del = async (item: Item) => {
    setCheckingRemoval(item.id);
    try { setRemoval({ item, pedidos: await countOrders(item.id) }); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'No se pudo consultar el historial'); }
    finally { setCheckingRemoval(null); }
  };

  const confirmRemoval = async () => {
    if (!removal) return;
    setRemoving(true);
    try {
      // Re-check after confirmation so newly added orders aren't silently deleted.
      const pedidos = await countOrders(removal.item.id);
      if (pedidos > 0 && removal.pedidos === 0) {
        setRemoval({ ...removal, pedidos });
        return;
      }
      const action = accionEliminarInsumo(Math.max(pedidos, removal.pedidos));
      const { error } = action === 'desactivar'
        ? await supabase.from('supply_items').update({ activo: false }).eq('id', removal.item.id)
        : await supabase.from('supply_items').delete().eq('id', removal.item.id);
      if (error) throw new Error(action === 'desactivar' ? 'Error al desactivar' : 'Error al eliminar');
      setRemoval(null);
      toast.success(action === 'desactivar' ? 'Insumo desactivado; historial conservado' : 'Insumo eliminado');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo modificar el insumo');
    } finally { setRemoving(false); }
  };

  const toggleUnidad = (u: string) => {
    setForm((prev) => ({
      ...prev,
      unidades_permitidas: prev.unidades_permitidas.includes(u)
        ? prev.unidades_permitidas.filter((x) => x !== u)
        : [...prev.unidades_permitidas, u],
    }));
  };

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Catálogo de Insumos</CardTitle>
              <CardDescription>Artículos que las sucursales pueden pedir.</CardDescription>
            </div>
          </div>
          <Button className="admin-touch rounded-lg" size="sm" onClick={openNew}>
            <Plus className="h-4 w-4 mr-2" />
            Agregar
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar insumo..." aria-label="Buscar insumo" value={search} onChange={(e) => setSearch(e.target.value)} className="h-11 rounded-lg pl-9 text-base lg:h-10 lg:text-sm" />
          </div>
          <FilterChips label="Mostrar insumos" value={showInactive ? 'todos' : 'activos'} onChange={(v) => setShowInactive(v === 'todos')} options={[
            { value: 'activos', label: 'Activos', count: enBusqueda.filter((it) => it.activo).length },
            { value: 'todos', label: 'Con inactivos y movidos', count: enBusqueda.length },
          ]} />
          <FilterChips label="Orden de la lista" value={sortDuplicates ? 'repetidos' : 'catalogo'} onChange={(v) => setSortDuplicates(v === 'repetidos')} options={[
            { value: 'catalogo', label: 'Orden del catálogo' },
            { value: 'repetidos', label: 'Repetidos juntos' },
          ]} />
          <p className="text-xs text-muted-foreground tabular-nums">{repetidos.size} repetidos en {grupos} grupos</p>
        </div>
        {visible.length === 0 ? <EmptyState icon={Package} text={search ? 'Ningún insumo coincide con la búsqueda.' : 'Sin insumos'} /> : <>
          <ul className="mt-2 divide-y divide-border lg:hidden">
            {visible.map((it, index) => {
              const m = meta(it, index);
              return (
                <li key={it.id} className={cn('flex min-h-16 items-center gap-2 py-2.5', m.separador && 'mt-3 border-t-2 border-border pt-3')}>
                  <div className={cn('min-w-0 flex-1', !it.activo && 'opacity-60')}>
                    <p className="break-words text-sm font-semibold">{it.nombre}</p>
                    <p className="text-xs text-muted-foreground">{m.proveedor} · {m.unidad}{m.parent && ` · presentación de ${m.parent.nombre}`}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <StatusIndicator tone={it.activo ? 'primary' : 'muted'}>{it.activo ? 'Activo' : 'Inactivo'}</StatusIndicator>
                      {m.repetido && <RepetidoBadge sobra={m.repetido.sobra} />}
                    </div>
                    {m.repetido?.sobra && <p className="mt-0.5 text-xs text-muted-foreground">mismo insumo que {m.repetido.conserva.nombre}</p>}
                  </div>
                  <div className="shrink-0">{checkingRemoval === it.id
                    ? <span className="flex h-11 w-11 items-center justify-center"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /></span>
                    : <RowActions label={it.nombre} actions={accionesDe(it)} />}</div>
                </li>
              );
            })}
          </ul>
          <div className="mt-2 hidden overflow-hidden rounded-xl border border-border lg:block">
            <table className="w-full text-sm">
              <thead className="border-b border-border"><tr>
                <SortHeader sort={sort} sortKey="nombre" onSort={ordenar}>Insumo</SortHeader>
                <SortHeader sort={sort} sortKey="proveedor" onSort={ordenar}>Proveedor</SortHeader>
                <SortHeader sort={sort} sortKey="unidad" onSort={ordenar}>Unidad</SortHeader>
                <SortHeader sort={sort} sortKey="orden" onSort={ordenar}>Orden</SortHeader>
                <SortHeader sort={sort} sortKey="estado" onSort={ordenar}>Estado</SortHeader>
                <th className="w-14 px-3"><span className="sr-only">Acciones</span></th>
              </tr></thead>
              <tbody>
                {visible.map((it, index) => {
                  const m = meta(it, index);
                  return (
                    <tr key={it.id} className={cn('border-b border-border last:border-0', m.separador && 'border-t-2', !it.activo && 'text-muted-foreground')}>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-2 font-medium">{it.nombre}{m.repetido && <RepetidoBadge sobra={m.repetido.sobra} />}</div>
                        {m.parent && <p className="text-xs text-muted-foreground">presentación de {m.parent.nombre}</p>}
                        {m.repetido?.sobra && <p className="text-xs text-muted-foreground">mismo insumo que {m.repetido.conserva.nombre}</p>}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">{m.proveedor}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{m.unidad}</td>
                      <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{it.orden}</td>
                      <td className="px-4 py-2.5"><StatusIndicator tone={it.activo ? 'primary' : 'muted'}>{it.activo ? 'Activo' : 'Inactivo'}</StatusIndicator></td>
                      <td className="px-2 py-1 text-right">{checkingRemoval === it.id
                        ? <span className="inline-flex h-11 w-11 items-center justify-center"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /></span>
                        : <RowActions label={it.nombre} actions={accionesDe(it)} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>}

        <Dialog open={removal !== null} onOpenChange={(value) => { if (!value && !removing) setRemoval(null); }}>
          <DialogContent className="rounded-xl shadow-elev-lg">
            <DialogHeader>
              <DialogTitle>{removal && removal.pedidos > 0 ? 'Desactivar insumo' : 'Eliminar insumo'}</DialogTitle>
              <DialogDescription>
                {removal && removal.pedidos > 0
                  ? `Este insumo tiene ${removal.pedidos} pedidos en el historial. Para no perderlos, se desactivará en lugar de borrarse.`
                  : `¿Confirmas eliminar «${removal?.item.nombre ?? ''}»? No tiene pedidos en el historial.`}
              </DialogDescription>
            </DialogHeader>
            {removal && repetidos.get(removal.item.id)?.sobra === false && (
              <p className="text-sm text-warm">
                Este es el insumo que se conserva en su grupo
                {removal.item.repetido_de == null ? '; es la referencia para los repetidos' : ''}.
                Confirma que deseas {removal.pedidos > 0 ? 'desactivarlo' : 'eliminarlo'}.
              </p>
            )}
            <DialogFooter>
              <Button className="admin-touch rounded-lg" variant="outline" disabled={removing} onClick={() => setRemoval(null)}>Cancelar</Button>
              <Button className="admin-touch rounded-lg" variant={removal && removal.pedidos > 0 ? 'default' : 'destructive'} disabled={removing} onClick={confirmRemoval}>
                {removing && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {removal && removal.pedidos > 0 ? 'Desactivar' : 'Eliminar'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="rounded-xl shadow-elev-lg">
            <DialogHeader>
              <DialogTitle>{editing ? 'Editar' : 'Nuevo'} Insumo</DialogTitle>
              <DialogDescription>Datos del insumo</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Nombre *</Label>
                <Input className="admin-field rounded-lg" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
              </div>
              <div>
                <Label>Proveedor</Label>
                <select
                  className={SELECT_CLASS}
                  value={form.supplier_id || ''}
                  onChange={(e) => setForm({ ...form, supplier_id: e.target.value || null })}
                >
                  <option value="">— Sin proveedor —</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.nombre}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Unidad de consumo</Label>
                <select className={cn(SELECT_CLASS, 'mb-3')}
                  value={form.unidad_base || ''} onChange={(e) => setForm({ ...form, unidad_base: e.target.value })}>
                  <option value="">— Sin definir —</option>
                  {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
                <Label>Unidades permitidas</Label>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {UNIDADES.map((u) => (
                    <label key={u} className="flex min-h-11 items-center gap-2 text-sm cursor-pointer lg:min-h-0">
                      <Checkbox className="admin-checkbox" checked={form.unidades_permitidas.includes(u)} onCheckedChange={() => toggleUnidad(u)} />
                      {u}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <Label>Orden</Label>
                <Input className="admin-field rounded-lg" type="number" value={form.orden === 0 ? '' : form.orden} onChange={(e) => { const v = e.target.value; setForm({ ...form, orden: v === '' ? 0 : Number(v) || 0 }); }} onBlur={() => { if (form.orden === undefined || form.orden === null || isNaN(form.orden as any)) setForm({ ...form, orden: 0 }); }} />
              </div>
              <SwitchRow label="Activo">
                <Switch checked={form.activo} onCheckedChange={(v) => setForm({ ...form, activo: v })} />
              </SwitchRow>
            </div>
            <DialogFooter className={DIALOG_SAVE_BAR}>
              <Button className="admin-touch flex-1 rounded-lg sm:flex-none" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button className="admin-touch flex-1 rounded-lg sm:flex-none" onClick={save}>Guardar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};

const AccessSummary = () => {
  const [emps, setEmps] = useState<(Empleado & { puede_comprar_insumos: boolean; es_lider_sucursal: boolean })[] | null>(null);
  useCachedRead('supply_access', async () => {
    const { data } = await supabase.from('employees')
      .select('id, nombre, apellido, sucursal, puede_pedir_insumos, puede_comprar_insumos, es_lider_sucursal, activo')
      .eq('activo', true).or('puede_pedir_insumos.eq.true,puede_comprar_insumos.eq.true,es_lider_sucursal.eq.true').order('nombre');
    return (data as any[]) || [];
  }, (data) => setEmps(data as any), () => setEmps([]));
  const groups = [
    { title: 'Pueden pedir insumos', list: (emps || []).filter((e) => e.puede_pedir_insumos) },
    { title: 'Compradores', list: (emps || []).filter((e) => e.puede_comprar_insumos) },
    { title: 'Líderes de sucursal', list: (emps || []).filter((e) => e.es_lider_sucursal) },
  ];
  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex items-center gap-2">
          <UsersIcon className="h-5 w-5 text-primary" />
          <div>
            <CardTitle>Quién tiene acceso</CardTitle>
            <CardDescription>Los permisos se encienden o apagan en la ficha de cada empleado. Toca un nombre para abrirla.</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {!emps ? <div className="py-6 text-center"><Loader2 className="h-5 w-5 animate-spin inline" /></div> : (
          <div className="grid gap-4 md:grid-cols-3">
            {groups.map((g) => (
              <div key={g.title} className="rounded-lg border border-border p-3">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-semibold">{g.title}</h4>
                  <span className="text-xs text-muted-foreground">{g.list.length}</span>
                </div>
                {g.list.length === 0 && <p className="text-xs text-muted-foreground">Nadie todavía</p>}
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {g.list.map((e) => (
                    <Link key={e.id} to={`/employees/${e.id}`} className="block rounded px-2 py-1.5 text-sm hover:bg-muted">
                      {e.nombre} {e.apellido} <span className="text-xs text-muted-foreground">· {e.sucursal}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

const SupplySettings = () => {
  return (
    <Tabs defaultValue="resumen" className="space-y-4">
      <TabsList className="flex h-auto w-full max-w-full justify-start overflow-x-auto rounded-lg lg:w-auto">
        <TabsTrigger className="admin-touch min-h-11 shrink-0 rounded-lg" value="resumen">Resumen</TabsTrigger>
        <TabsTrigger className="admin-touch min-h-11 shrink-0 rounded-lg" value="catalogo">Catálogo</TabsTrigger>
        <TabsTrigger className="admin-touch min-h-11 shrink-0 rounded-lg" value="proveedores">Proveedores</TabsTrigger>
      </TabsList>
      <TabsContent value="resumen" className="space-y-6"><AccessSummary /><RecipientEmailCard /></TabsContent>
      <TabsContent value="catalogo"><ItemsManager /></TabsContent>
      <TabsContent value="proveedores"><SuppliersManager /></TabsContent>
    </Tabs>
  );
};

export default SupplySettings;
