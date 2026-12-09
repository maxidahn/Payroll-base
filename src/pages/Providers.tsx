import { PageHeader, AdminVisualContext } from '@/components/admin/PageHeader';
import { QuickSheet, QuickDetails, FilterChips, SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { useContext, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';

const PROVIDERS_KEY = ['admin', 'providers'] as const;
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import { Contact, Mail, Phone, Plus, Search, Pencil, Trash2, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { canManageProviders, providerContactPayload, validateProviderContact } from '@/lib/providerPermissions';

type Provider = {
  id: string; profesion: string; nombre: string; email: string | null; celular: string | null;
  nota: string | null;
  created_by: string; created_by_nombre: string; created_at: string;
};

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const initials = (s: string) => s.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '—';
const empty = { profesion: '', nombre: '', email: '', celular: '', nota: '' };

export default function Providers() {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  // Búsqueda en la URL: sobrevive a recarga y botón atrás
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const setQ = (v: string) => setSearchParams(prev => {
    const next = new URLSearchParams(prev);
    if (v) next.set('q', v); else next.delete('q');
    return next;
  }, { replace: true });
  const [editing, setEditing] = useState<Provider | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Provider | null>(null);

  const providersQuery = useQuery({ ...SCREEN_QUERY, queryKey: PROVIDERS_KEY, queryFn: async (): Promise<Provider[]> => {
    const [{ data, error }, authors] = await Promise.all([
      (supabase as any).from('service_providers')
        .select('id, profesion, nombre, email, celular, nota, created_by, created_by_nombre, created_at')
        .order('profesion').order('nombre'),
      supabase.rpc('get_provider_author_names'),
    ]);
    if (error) toast.error('No se pudieron cargar los proveedores');
    const names = new Map((authors.data ?? []).map((a) => [a.provider_id, a.author_name]));
    return (data || []).map((p: Provider) => ({ ...p, created_by_nombre: names.get(p.id) ?? p.created_by_nombre }));
  } });
  const items = useMemo(() => providersQuery.data ?? [], [providersQuery.data]);
  const loading = providersQuery.isPending;
  const load = () => queryClient.invalidateQueries({ queryKey: PROVIDERS_KEY });

  const filtered = useMemo(() => {
    const t = norm(q.trim());
    if (!t) return items;
    return items.filter((p) => norm(`${p.profesion} ${p.nombre} ${p.email || ''} ${p.celular || ''} ${p.nota || ''}`).includes(t));
  }, [items, q]);

  const canManage = canManageProviders({ isAdmin });
  // Presentación solo dentro del admin; el portal de empleados conserva su vista.
  const admin = useContext(AdminVisualContext);
  const [cat, setCat] = useState('todas');
  const [sort, setSort] = useState<SortState<'nombre' | 'profesion'>>({ key: 'profesion', direction: 'asc' });
  const [sheet, setSheet] = useState<Provider | null>(null);
  const categorias = useMemo(() => [...new Set(items.map(p => p.profesion))].sort((a, b) => a.localeCompare(b, 'es')), [items]);
  const visible = (cat === 'todas' ? filtered : filtered.filter(p => p.profesion === cat))
    .map((p, i) => ({ p, i })).sort((a, b) => compareValues(a.p[sort.key], b.p[sort.key]) * (sort.direction === 'asc' ? 1 : -1) || a.i - b.i).map(x => x.p);
  const contactLinks = (p: Provider, labeled = false) => <>
    {p.celular && <Button asChild variant="outline" size={labeled ? 'default' : 'icon'} className={labeled ? 'admin-touch flex-1 gap-2 rounded-lg' : 'h-11 w-11 rounded-lg lg:h-9 lg:w-9'}><a href={`tel:${p.celular.replace(/\s/g, '')}`} aria-label={`Llamar a ${p.nombre}`} onClick={e => e.stopPropagation()}><Phone className="h-4 w-4" />{labeled && 'Llamar'}</a></Button>}
    {p.email && <Button asChild variant="outline" size={labeled ? 'default' : 'icon'} className={labeled ? 'admin-touch flex-1 gap-2 rounded-lg' : 'h-11 w-11 rounded-lg lg:h-9 lg:w-9'}><a href={`mailto:${p.email}`} aria-label={`Escribir a ${p.nombre}`} onClick={e => e.stopPropagation()}><Mail className="h-4 w-4" />{labeled && 'Correo'}</a></Button>}
  </>;

  const openNew = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (p: Provider) => {
    if (!canManage) return;
    setEditing(p);
    setForm({ profesion: p.profesion, nombre: p.nombre, email: p.email || '', celular: p.celular || '', nota: p.nota || '' });
    setOpen(true);
  };

  const save = async () => {
    if (editing && !canManage) return;
    const payload = providerContactPayload(form);
    const problem = validateProviderContact(form);
    if (problem) { toast.error(problem); return; }
    setSaving(true);
    const tbl = (supabase as any).from('service_providers');
    const { error } = editing
      ? await tbl.update(payload).eq('id', editing.id).select('id').single()
      : await tbl.insert({ ...payload, created_by: user?.id });
    setSaving(false);
    if (error) { toast.error('No se pudo guardar'); return; }
    toast.success(editing ? 'Proveedor actualizado' : 'Proveedor agregado');
    setOpen(false);
    load();
  };

  const remove = async () => {
    if (!toDelete || !canManage) return;
    const { error } = await (supabase as any).from('service_providers').delete().eq('id', toDelete.id).select('id').single();
    if (error) toast.error('No se pudo eliminar');
    else { toast.success('Proveedor eliminado'); load(); }
    setToDelete(null);
  };

  return (
    <div className={admin ? 'min-w-0 space-y-4' : 'space-y-5 max-w-4xl'}>
      <PageHeader title={<>Agenda Proveedores</>} description={<>Directorio de contactos de servicios: profesión, nombre, correo, celular y nota</>} leading={<><Contact className="h-7 w-7 text-primary" /></>} actions={<><Button onClick={openNew} className="admin-touch w-full rounded-lg lg:w-auto"><Plus className="h-4 w-4 mr-1" />Agregar proveedor</Button></>} legacy={<div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <Contact className="h-7 w-7 text-primary" />
          <div>
            <h1 className="text-2xl font-bold text-foreground">Agenda Proveedores</h1>
            <p className="text-sm text-muted-foreground">Directorio de contactos de servicios: profesión, nombre, correo, celular y nota</p>
          </div>
        </div>
        <Button onClick={openNew}><Plus className="h-4 w-4 mr-1" />Agregar proveedor</Button>
      </div>} />

      <div className="relative">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className={admin ? 'admin-field h-11 rounded-lg pl-9 pr-12 text-base lg:h-10 lg:text-sm' : 'pl-9 pr-10'} placeholder="Buscar por profesión, nombre, correo, celular o nota" value={q} onChange={(e) => setQ(e.target.value)} />
        {q && (
          <Button variant="ghost" size="icon" className="h-7 w-7 absolute right-1.5 top-1/2 -translate-y-1/2" aria-label="Limpiar búsqueda" onClick={() => setQ('')}>
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      <p className="text-xs text-muted-foreground -mt-2">
        {q.trim()
          ? `${filtered.length} ${filtered.length === 1 ? 'resultado' : 'resultados'} para "${q.trim()}"`
          : `${items.length} ${items.length === 1 ? 'contacto' : 'contactos'}`}
      </p>

      {admin ? (<>
        {categorias.length > 1 && <FilterChips<string> label="Profesión" value={cat} onChange={setCat} options={[{ value: 'todas', label: 'Todas', count: filtered.length }, ...categorias.map(c => ({ value: c, label: c, count: filtered.filter(p => p.profesion === c).length }))]} />}
        {loading ? <PageSkeleton rows={6} /> : visible.length === 0 ? (
          <div className="rounded-xl border border-border bg-card shadow-elev-sm"><EmptyState icon={Contact} text={<>{items.length === 0 ? 'Todavía no hay proveedores. Agrega el primero.' : 'No hay resultados'}</>} action={q || cat !== 'todas' ? <Button variant="ghost" className="admin-touch rounded-lg" onClick={() => { setQ(''); setCat('todas'); }}>Limpiar filtros</Button> : undefined} /></div>
        ) : (<>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:hidden">{visible.map(p => <li key={p.id} className="flex items-center">
            <button type="button" onClick={() => setSheet(p)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-2 text-left hover:bg-muted/40">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{initials(p.nombre)}</span>
              <span className="min-w-0"><span className="block truncate font-semibold">{p.nombre}</span><span className="block truncate text-sm text-muted-foreground">{p.profesion}</span></span>
            </button>
            <span className="flex shrink-0 gap-1 pr-2">{contactLinks(p)}</span>
          </li>)}</ul>
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:block"><table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/40"><tr>
              <SortHeader sort={sort} sortKey="nombre" onSort={k => setSort(s => toggleSort(s, k))} className="pl-4">Nombre</SortHeader>
              <SortHeader sort={sort} sortKey="profesion" onSort={k => setSort(s => toggleSort(s, k))}>Profesión</SortHeader>
              <th scope="col" className="h-11 px-3 text-left text-xs font-medium text-muted-foreground">Contacto</th>
              <th scope="col" className="h-11 px-4 text-right text-xs font-medium text-muted-foreground">Accesos</th>
            </tr></thead>
            <tbody className="divide-y divide-border">{visible.map(p => <tr key={p.id} onClick={() => setSheet(p)} className="cursor-pointer hover:bg-muted/40">
              <td className="px-4 py-3 font-semibold">{p.nombre}</td>
              <td className="px-3 py-3 text-muted-foreground">{p.profesion}</td>
              <td className="px-3 py-3 text-muted-foreground"><span className="block tabular-nums">{p.celular || '—'}</span>{p.email && <span className="block break-all text-xs">{p.email}</span>}</td>
              <td className="px-4 py-2" onClick={e => e.stopPropagation()}><span className="flex justify-end gap-1">{contactLinks(p)}</span></td>
            </tr>)}</tbody>
          </table></div>
        </>)}
        <QuickSheet open={!!sheet} onClose={() => setSheet(null)} title={sheet?.nombre ?? ''} description={sheet?.profesion}>
          {sheet && <>
            <QuickDetails items={[
              ['Celular', sheet.celular ? <a className="text-primary underline-offset-2 hover:underline" href={`tel:${sheet.celular.replace(/\s/g, '')}`}>{sheet.celular}</a> : '—'],
              ['Correo', sheet.email ? <a className="break-all text-primary underline-offset-2 hover:underline" href={`mailto:${sheet.email}`}>{sheet.email}</a> : '—'],
              ['Nota', sheet.nota ? <span className="whitespace-pre-line">{sheet.nota}</span> : '—'],
              ['Subido por', `${sheet.created_by_nombre || '—'} · ${format(new Date(sheet.created_at), 'dd/MM/yyyy')}`],
            ]} />
            <div className="mt-5 flex gap-2">{contactLinks(sheet, true)}</div>
            {canManage && <div className="mt-3 grid grid-cols-2 gap-2">
              <Button variant="outline" className="admin-touch gap-2 rounded-lg" onClick={() => { const p = sheet; setSheet(null); openEdit(p); }}><Pencil className="h-4 w-4" />Editar</Button>
              <Button variant="outline" className="admin-touch gap-2 rounded-lg text-destructive hover:text-destructive" onClick={() => { const p = sheet; setSheet(null); setToDelete(p); }}><Trash2 className="h-4 w-4" />Eliminar</Button>
            </div>}
          </>}
        </QuickSheet>
      </>) : loading ? (

        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : filtered.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">
          {items.length === 0 ? 'Todavía no hay proveedores. Agrega el primero.' : 'No hay resultados'}
        </CardContent></Card>
      ) : (
        <Card className="overflow-hidden">
          <CardContent className="p-0 divide-y divide-border">
            {filtered.map((p) => (
              <div key={p.id} className="flex items-start gap-3 p-3 sm:p-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                  {initials(p.nombre)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="font-semibold text-foreground break-words">{p.profesion}</p>
                    <Badge variant="secondary" className="text-xs">{p.nombre}</Badge>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                    {p.celular && (
                      <a href={`tel:${p.celular.replace(/\s/g, '')}`} className="flex items-center gap-1.5 text-sm text-primary hover:underline">
                        <Phone className="h-4 w-4" />{p.celular}
                      </a>
                    )}
                    {p.email && (
                      <a href={`mailto:${p.email}`} className="flex items-center gap-1.5 text-sm text-primary hover:underline break-all">
                        <Mail className="h-4 w-4 shrink-0" />{p.email}
                      </a>
                    )}
                    {!p.celular && !p.email && (
                      <span className="text-sm text-muted-foreground">Sin correo ni celular</span>
                    )}
                  </div>
                  {p.nota && (
                    <p className="mt-1 text-sm text-muted-foreground whitespace-pre-line break-words">{p.nota}</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    Subido por {p.created_by_nombre || '—'} · {format(new Date(p.created_at), 'dd/MM/yyyy')}
                  </p>
                </div>
                {canManage && (
                  <div className="flex shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Editar" onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" aria-label="Eliminar" onClick={() => setToDelete(p)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? 'Editar proveedor' : 'Agregar proveedor'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Profesión *</Label><Input maxLength={80} placeholder="Ej. Plomero" value={form.profesion} onChange={(e) => setForm({ ...form, profesion: e.target.value })} /></div>
            <div><Label>Nombre *</Label><Input maxLength={120} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></div>
            <div><Label>Correo</Label><Input type="email" maxLength={160} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label>Celular</Label><Input type="tel" maxLength={30} value={form.celular} onChange={(e) => setForm({ ...form, celular: e.target.value })} /></div>
            <div><Label>Nota</Label><Textarea maxLength={500} rows={3} placeholder="Instrucciones, horarios, cómo pedirle cotización…" value={form.nota} onChange={(e) => setForm({ ...form, nota: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar proveedor</AlertDialogTitle>
            <AlertDialogDescription>¿Eliminar a {toDelete?.nombre}? Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
