import { useGiro } from '@/lib/empresa';
import { useCachedRead, settingsKey } from '@/hooks/useCachedRead';
import { useQueryClient } from '@tanstack/react-query';
import { SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { RowActions } from '@/components/admin/RecordList';
import { Power } from 'lucide-react';
import { useConfirm } from '@/hooks/useConfirm';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Search, Trash2, Upload, Download, Pencil } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { formatMXN } from '@/lib/cotizacionUtils';

interface MenuItem {
  id: string;
  nombre: string;
  categoria: string;
  subcategoria: string | null;
  precio: number;
  activo: boolean;
}

type BulkMode = 'set' | 'increase_pct' | 'decrease_pct' | 'increase_amt' | 'decrease_amt' | 'round';

const MenuItemsSettings = () => {
  const giro = useGiro();
  const confirm = useConfirm();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editingPrice, setEditingPrice] = useState<{ id: string; value: string } | null>(null);
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ nombre: '', categoria: '', subcategoria: '', precio: '' });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openBulk, setOpenBulk] = useState(false);
  const [bulkMode, setBulkMode] = useState<BulkMode>('increase_pct');
  const [bulkValue, setBulkValue] = useState('');
  const [openImport, setOpenImport] = useState(false);
  const [importPreview, setImportPreview] = useState<MenuItem[] | null>(null);
  const [importMode, setImportMode] = useState<'upsert_by_name' | 'replace_all'>('upsert_by_name');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCachedRead('menu_items', async () => {
    const { data } = await supabase.from('menu_items').select('*').order('categoria').order('nombre');
    return (data as MenuItem[]) || [];
  }, (data) => {
    setItems(data);
    setSelected(new Set());
    setLoading(false);
  }, () => setLoading(false));

  // Los cambios en línea (activo, precio) también actualizan lo guardado en caché.
  const queryClient = useQueryClient();
  const syncCache = (fn: (prev: MenuItem[]) => MenuItem[]) =>
    queryClient.setQueryData<MenuItem[]>(settingsKey('menu_items'), (prev) => (prev ? fn(prev) : prev));

  const toggleActive = async (item: MenuItem, value: boolean) => {
    const { error } = await supabase.from('menu_items').update({ activo: value }).eq('id', item.id);
    if (error) { toast.error('Error: ' + error.message); return; }
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, activo: value } : i)));
    syncCache((prev) => prev.map((i) => (i.id === item.id ? { ...i, activo: value } : i)));
  };

  const savePrice = async (id: string, raw: string) => {
    const precio = Number(raw);
    if (Number.isNaN(precio) || precio < 0) { setEditingPrice(null); return; }
    const { error } = await supabase.from('menu_items').update({ precio }).eq('id', id);
    if (error) { toast.error('Error: ' + error.message); return; }
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, precio } : i)));
    syncCache((prev) => prev.map((i) => (i.id === id ? { ...i, precio } : i)));
    setEditingPrice(null);
    toast.success('Precio actualizado');
  };

  const handleCreate = async () => {
    if (!form.nombre.trim() || !form.categoria.trim() || !form.precio) {
      toast.error('Nombre, categoría y precio son obligatorios');
      return;
    }
    const { error } = await supabase.from('menu_items').insert({
      nombre: form.nombre.trim(),
      categoria: form.categoria.trim(),
      subcategoria: form.subcategoria.trim() || null,
      precio: Number(form.precio),
    });
    if (error) { toast.error('Error: ' + error.message); return; }
    toast.success('Producto creado');
    setOpenNew(false);
    setForm({ nombre: '', categoria: '', subcategoria: '', precio: '' });
    load();
  };

  const handleDelete = async (id: string) => {
    if (!await confirm('¿Eliminar este producto del catálogo?')) return;
    const { error } = await supabase.from('menu_items').delete().eq('id', id);
    if (error) { toast.error('Error: ' + error.message); return; }
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const filtered = items.filter((i) =>
    !search.trim() ||
    i.nombre.toLowerCase().includes(search.toLowerCase()) ||
    i.categoria.toLowerCase().includes(search.toLowerCase())
  );
  const [menuSort, setMenuSort] = useState<SortState<'nombre' | 'categoria' | 'precio'>>({ key: 'nombre', direction: 'asc' });
  const onMenuSort = (k: 'nombre' | 'categoria' | 'precio') => setMenuSort(x => toggleSort(x, k));
  const sortedMenu = useMemo(() => [...filtered].sort((a: any, b: any) => compareValues(a[menuSort.key], b[menuSort.key]) * (menuSort.direction === 'asc' ? 1 : -1)), [filtered, menuSort]);

  const allFilteredSelected = filtered.length > 0 && filtered.every((i) => selected.has(i.id));
  const toggleAllFiltered = (checked: boolean) => {
    const next = new Set(selected);
    filtered.forEach((i) => { if (checked) next.add(i.id); else next.delete(i.id); });
    setSelected(next);
  };
  const toggleOne = (id: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(id); else next.delete(id);
    setSelected(next);
  };

  const computeNewPrice = (current: number, mode: BulkMode, val: number): number => {
    let p = current;
    if (mode === 'set') p = val;
    else if (mode === 'increase_pct') p = current * (1 + val / 100);
    else if (mode === 'decrease_pct') p = current * (1 - val / 100);
    else if (mode === 'increase_amt') p = current + val;
    else if (mode === 'decrease_amt') p = current - val;
    else if (mode === 'round') p = Math.round(current / val) * val;
    return Math.max(0, Math.round(p * 100) / 100);
  };

  const applyBulk = async () => {
    const val = Number(bulkValue);
    if (Number.isNaN(val)) { toast.error('Valor inválido'); return; }
    if (bulkMode === 'round' && val <= 0) { toast.error('El múltiplo debe ser > 0'); return; }
    const targets = items.filter((i) => selected.has(i.id));
    if (!targets.length) { toast.error('Selecciona al menos un producto'); return; }

    const updates = targets.map((it) => ({ id: it.id, precio: computeNewPrice(it.precio, bulkMode, val) }));
    // Update one by one (simple, reliable). Could be batched via RPC but volume is low.
    let ok = 0;
    for (const u of updates) {
      const { error } = await supabase.from('menu_items').update({ precio: u.precio }).eq('id', u.id);
      if (!error) ok++;
    }
    toast.success(`${ok} de ${updates.length} precios actualizados`);
    setOpenBulk(false);
    setBulkValue('');
    load();
  };

  const downloadTemplate = () => {
    // BOM for Excel UTF-8 compatibility
    const header = 'nombre,categoria,subcategoria,precio,activo';
    const rows = items.length
      ? items.map((i) => [
          csvEscape(i.nombre),
          csvEscape(i.categoria),
          csvEscape(i.subcategoria || ''),
          i.precio,
          i.activo ? 'true' : 'false',
        ].join(','))
      : giro.ejemplosCatalogo.map(([nombre, categoria, subcategoria, precio]) =>
          [csvEscape(nombre), csvEscape(categoria), csvEscape(subcategoria), precio, 'true'].join(','));
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${giro.catalogo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}-precios-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const csvEscape = (v: string) => {
    if (v == null) return '';
    const s = String(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const parseCSV = (text: string): MenuItem[] => {
    // Strip BOM
    text = text.replace(/^\uFEFF/, '').trim();
    const rows: string[][] = [];
    let cur: string[] = [];
    let val = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"' && text[i + 1] === '"') { val += '"'; i++; }
        else if (c === '"') inQuotes = false;
        else val += c;
      } else {
        if (c === '"') inQuotes = true;
        else if (c === ',') { cur.push(val); val = ''; }
        else if (c === '\n' || c === '\r') {
          if (val !== '' || cur.length) { cur.push(val); rows.push(cur); cur = []; val = ''; }
          if (c === '\r' && text[i + 1] === '\n') i++;
        } else val += c;
      }
    }
    if (val !== '' || cur.length) { cur.push(val); rows.push(cur); }

    if (!rows.length) return [];
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const idx = {
      nombre: header.indexOf('nombre'),
      categoria: header.indexOf('categoria'),
      subcategoria: header.indexOf('subcategoria'),
      precio: header.indexOf('precio'),
      activo: header.indexOf('activo'),
    };
    if (idx.nombre < 0 || idx.categoria < 0 || idx.precio < 0) {
      throw new Error('El CSV debe tener al menos columnas: nombre, categoria, precio');
    }
    const out: MenuItem[] = [];
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row.length || row.every((c) => !c.trim())) continue;
      const nombre = (row[idx.nombre] || '').trim();
      const categoria = (row[idx.categoria] || '').trim();
      const precio = Number((row[idx.precio] || '').replace(/[$,\s]/g, ''));
      if (!nombre || !categoria || Number.isNaN(precio)) continue;
      out.push({
        id: '',
        nombre,
        categoria,
        subcategoria: idx.subcategoria >= 0 ? ((row[idx.subcategoria] || '').trim() || null) : null,
        precio,
        activo: idx.activo >= 0 ? !/^(false|0|no)$/i.test((row[idx.activo] || '').trim()) : true,
      });
    }
    return out;
  };

  const onFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseCSV(text);
      if (!parsed.length) { toast.error('No se encontraron filas válidas en el CSV'); return; }
      setImportPreview(parsed);
      setOpenImport(true);
    } catch (e: any) {
      toast.error(e.message || 'Error al leer el CSV');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const confirmImport = async () => {
    if (!importPreview) return;
    try {
      if (importMode === 'replace_all') {
        if (!await confirm('Esto eliminará TODOS los productos actuales y los reemplazará por los del CSV. ¿Continuar?', { requiredWord: 'ELIMINAR' })) return;
        const { error: delErr } = await supabase.from('menu_items').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        if (delErr) { toast.error('Error al limpiar: ' + delErr.message); return; }
        const payload = importPreview.map(({ nombre, categoria, subcategoria, precio, activo }) => ({ nombre, categoria, subcategoria, precio, activo }));
        const { error } = await supabase.from('menu_items').insert(payload);
        if (error) { toast.error('Error al insertar: ' + error.message); return; }
        toast.success(`${payload.length} productos importados`);
      } else {
        // upsert by nombre: update existing, insert missing
        let upd = 0, ins = 0;
        for (const it of importPreview) {
          const existing = items.find((x) => x.nombre.toLowerCase() === it.nombre.toLowerCase());
          if (existing) {
            const { error } = await supabase.from('menu_items').update({
              categoria: it.categoria,
              subcategoria: it.subcategoria,
              precio: it.precio,
              activo: it.activo,
            }).eq('id', existing.id);
            if (!error) upd++;
          } else {
            const { error } = await supabase.from('menu_items').insert({
              nombre: it.nombre, categoria: it.categoria, subcategoria: it.subcategoria, precio: it.precio, activo: it.activo,
            });
            if (!error) ins++;
          }
        }
        toast.success(`Importado: ${ins} nuevos, ${upd} actualizados`);
      }
      setOpenImport(false);
      setImportPreview(null);
      load();
    } catch (e: any) {
      toast.error(e.message || 'Error al importar');
    }
  };

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <CardTitle>{giro.catalogo} y precios</CardTitle>
            <CardDescription>{giro.articulo}s que aparecen al crear cotizaciones. Doble click en el precio para editarlo.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={downloadTemplate} className="gap-2 admin-touch">
              <Download className="h-4 w-4" /> Descargar CSV
            </Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()} className="gap-2 admin-touch">
              <Upload className="h-4 w-4" /> Importar CSV
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }}
            />
            <Button onClick={() => setOpenNew(true)} className="gap-2 admin-touch"><Plus className="h-4 w-4" /> Agregar producto</Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-3 items-center mb-4">
          <div className="relative w-full flex-1 lg:min-w-[240px]">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input className="h-11 pl-9 text-base lg:text-sm admin-field" aria-label="Buscar productos" placeholder="Buscar por nombre o categoría..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {selected.size > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">{selected.size} seleccionado(s)</span>
              <Button size="sm" onClick={() => setOpenBulk(true)} className="gap-2 admin-touch">
                <Pencil className="h-4 w-4" /> Editar precios masivo
              </Button>
              <Button className="admin-touch rounded-lg" size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Limpiar</Button>
            </div>
          )}
        </div>
        {/* Móvil: lista; toca el precio para editarlo (Enter guarda, Escape cancela) */}
        <ul className="space-y-2 lg:hidden">
          {loading ? <li className="py-8 text-center text-muted-foreground">Cargando...</li> : sortedMenu.length === 0 ? <li className="py-8 text-center text-muted-foreground">Sin productos</li> : sortedMenu.map((it) => (
            <li key={it.id} className="flex min-h-16 items-center gap-2 rounded-xl border border-border bg-card px-2 shadow-elev-sm">
              <label className="flex h-11 w-11 shrink-0 items-center justify-center"><Checkbox className="admin-checkbox" checked={selected.has(it.id)} onCheckedChange={(v) => toggleOne(it.id, Boolean(v))} aria-label={`Seleccionar ${it.nombre}`} /></label>
              <div className="min-w-0 flex-1 py-3"><p className="truncate font-medium">{it.nombre}</p><p className="truncate text-xs text-muted-foreground">{it.categoria}{it.subcategoria ? ` · ${it.subcategoria}` : ''}</p></div>
              {editingPrice?.id === it.id
                ? <Input autoFocus type="number" step="0.01" inputMode="decimal" aria-label={`Precio de ${it.nombre}`} className="h-11 w-24 rounded-lg text-right text-base tabular-nums" value={editingPrice.value} onChange={(e) => setEditingPrice({ id: it.id, value: e.target.value })} onBlur={() => savePrice(it.id, editingPrice.value)} onKeyDown={(e) => { if (e.key === 'Enter') savePrice(it.id, editingPrice.value); if (e.key === 'Escape') setEditingPrice(null); }} />
                : <button type="button" aria-label={`Editar precio de ${it.nombre}`} className="min-h-11 shrink-0 rounded-lg px-2 font-semibold tabular-nums hover:bg-accent/40" onClick={() => setEditingPrice({ id: it.id, value: String(it.precio) })}>{formatMXN(it.precio)}</button>}
              <RowActions label={it.nombre} actions={[{ label: it.activo ? 'Desactivar' : 'Activar', icon: Power, onClick: () => toggleActive(it, !it.activo) }, { label: 'Eliminar', icon: Trash2, destructive: true, onClick: () => handleDelete(it.id) }]} />
            </li>))}
        </ul>
        <div className="hidden rounded-lg border lg:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox className="admin-checkbox"
                    checked={allFilteredSelected}
                    onCheckedChange={(v) => toggleAllFiltered(Boolean(v))}
                    aria-label="Seleccionar todos"
                  />
                </TableHead>
                <SortHeader sort={menuSort} sortKey="nombre" onSort={onMenuSort}>Nombre</SortHeader>
                <SortHeader sort={menuSort} sortKey="categoria" onSort={onMenuSort}>Categoría</SortHeader>
                <SortHeader sort={menuSort} sortKey="precio" onSort={onMenuSort} className="text-right">Precio</SortHeader>
                <TableHead className="text-center">Activo</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Cargando...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Sin productos</TableCell></TableRow>
              ) : sortedMenu.map((it) => (
                <TableRow key={it.id} data-state={selected.has(it.id) ? 'selected' : undefined}>
                  <TableCell>
                    <Checkbox className="admin-checkbox"
                      checked={selected.has(it.id)}
                      onCheckedChange={(v) => toggleOne(it.id, Boolean(v))}
                      aria-label={`Seleccionar ${it.nombre}`}
                    />
                  </TableCell>
                  <TableCell className="font-medium">{it.nombre}</TableCell>
                  <TableCell className="text-muted-foreground">{it.categoria}{it.subcategoria ? ` · ${it.subcategoria}` : ''}</TableCell>
                  <TableCell
                    className="text-right cursor-pointer hover:bg-accent/40"
                    onDoubleClick={() => setEditingPrice({ id: it.id, value: String(it.precio) })}
                  >
                    {editingPrice?.id === it.id ? (
                      <Input
                        autoFocus
                        type="number"
                        step="0.01"
                        className="h-8 w-24 ml-auto text-right"
                        value={editingPrice.value}
                        onChange={(e) => setEditingPrice({ id: it.id, value: e.target.value })}
                        onBlur={() => savePrice(it.id, editingPrice.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') savePrice(it.id, editingPrice.value); if (e.key === 'Escape') setEditingPrice(null); }}
                      />
                    ) : (
                      <span className="tabular-nums">{formatMXN(it.precio)}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    <Switch checked={it.activo} onCheckedChange={(v) => toggleActive(it, v)} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(it.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <Dialog open={openNew} onOpenChange={setOpenNew}>
        <DialogContent className="max-w-md rounded-xl shadow-elev-lg">
          <DialogHeader><DialogTitle>Nuevo producto</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div><Label>Nombre *</Label><Input className="admin-field rounded-lg" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></div>
            <div><Label>Categoría *</Label><Input className="admin-field rounded-lg" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} /></div>
            <div><Label>Subcategoría</Label><Input className="admin-field rounded-lg" value={form.subcategoria} onChange={(e) => setForm({ ...form, subcategoria: e.target.value })} /></div>
            <div><Label>Precio *</Label><Input className="admin-field rounded-lg" type="number" step="0.01" value={form.precio} onChange={(e) => setForm({ ...form, precio: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setOpenNew(false)}>Cancelar</Button>
            <Button className="admin-touch rounded-lg" onClick={handleCreate}>Crear</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={openBulk} onOpenChange={setOpenBulk}>
        <DialogContent className="max-w-md rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle>Editar precios masivamente</DialogTitle>
            <DialogDescription>Aplicará el cambio a {selected.size} producto(s) seleccionado(s).</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label>Acción</Label>
              <Select value={bulkMode} onValueChange={(v) => setBulkMode(v as BulkMode)}>
                <SelectTrigger className="admin-field rounded-lg"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl shadow-elev-lg">
                  <SelectItem value="increase_pct">Aumentar por porcentaje (%)</SelectItem>
                  <SelectItem value="decrease_pct">Disminuir por porcentaje (%)</SelectItem>
                  <SelectItem value="increase_amt">Aumentar por monto fijo ($)</SelectItem>
                  <SelectItem value="decrease_amt">Disminuir por monto fijo ($)</SelectItem>
                  <SelectItem value="set">Fijar precio exacto ($)</SelectItem>
                  <SelectItem value="round">Redondear al múltiplo más cercano</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Valor</Label>
              <Input className="admin-field rounded-lg" type="number" step="0.01" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} placeholder={bulkMode === 'round' ? 'Ej: 5' : 'Ej: 10'} />
            </div>
            {bulkValue && !Number.isNaN(Number(bulkValue)) && selected.size > 0 && (
              <div className="text-xs text-muted-foreground border rounded-lg p-2 max-h-32 overflow-auto">
                <div className="font-medium mb-1">Vista previa (primeros 5):</div>
                {items.filter((i) => selected.has(i.id)).slice(0, 5).map((i) => (
                  <div key={i.id} className="flex justify-between">
                    <span className="truncate pr-2">{i.nombre}</span>
                    <span className="font-mono">{formatMXN(i.precio)} → {formatMXN(computeNewPrice(i.precio, bulkMode, Number(bulkValue)))}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setOpenBulk(false)}>Cancelar</Button>
            <Button className="admin-touch rounded-lg" onClick={applyBulk}>Aplicar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={openImport} onOpenChange={(v) => { setOpenImport(v); if (!v) setImportPreview(null); }}>
        <DialogContent className="max-w-2xl rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle>Importar CSV</DialogTitle>
            <DialogDescription>
              Se detectaron {importPreview?.length || 0} filas válidas. Elige cómo aplicar la importación.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label>Modo de importación</Label>
              <Select value={importMode} onValueChange={(v) => setImportMode(v as any)}>
                <SelectTrigger className="admin-field rounded-lg"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl shadow-elev-lg">
                  <SelectItem value="upsert_by_name">Actualizar por nombre (recomendado): actualiza existentes y agrega nuevos</SelectItem>
                  <SelectItem value="replace_all">Reemplazar todo el catálogo (elimina lo actual)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {importPreview && importPreview.length > 0 && (
              <div className="border rounded-lg max-h-64 overflow-auto text-xs">
                <table className="w-full">
                  <thead className="bg-muted sticky top-0">
                    <tr>
                      <th className="text-left p-2">Nombre</th>
                      <th className="text-left p-2">Categoría</th>
                      <th className="text-left p-2">Subcat.</th>
                      <th className="text-right p-2">Precio</th>
                      <th className="text-center p-2">Activo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.slice(0, 50).map((it, i) => (
                      <tr key={i} className="border-t">
                        <td className="p-2">{it.nombre}</td>
                        <td className="p-2">{it.categoria}</td>
                        <td className="p-2 text-muted-foreground">{it.subcategoria || '—'}</td>
                        <td className="p-2 text-right font-mono">{formatMXN(it.precio)}</td>
                        <td className="p-2 text-center">{it.activo ? 'Sí' : 'No'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {importPreview.length > 50 && (
                  <div className="p-2 text-center text-muted-foreground">... y {importPreview.length - 50} fila(s) más</div>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setOpenImport(false)}>Cancelar</Button>
            <Button className="admin-touch rounded-lg" onClick={confirmImport}>Confirmar importación</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default MenuItemsSettings;
