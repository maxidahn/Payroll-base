import { PageHeader } from '@/components/admin/PageHeader';
import { useConfirm } from '@/hooks/useConfirm';
import { QuickSheet, QuickDetails, FilterChips } from '@/components/admin/QuickSheet';
import { EmptyState } from '@/components/admin/EmptyState';
import { ErrorState } from '@/components/admin/ErrorState';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { useReducedMotion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChevronLeft, ChevronRight, Plus, Repeat, Trash2, CalendarDays, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { occurrencesBetween, recurrenceLabel, recurrenceSettings } from '@/lib/calendarRecurrence';
import { calendarProviderId } from '@/lib/calendarProvider';
import { calendarBranches, calendarBranchPayload } from '@/lib/calendarBranches';

type Ev = {
  id: string; titulo: string; descripcion: string | null; fecha: string; hora: string | null;
  recurrencia: string; fecha_fin_recurrencia: string | null; sucursal: string | null;
  recurrence_interval: number;
  sucursales: string[] | null;
  provider_id: string | null;
  alerta_lideres: boolean;
  provider: { nombre: string; profesion: string; email: string | null; celular: string | null } | null;
};

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const DIAS = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
const pad = (n: number) => String(n).padStart(2, '0');
const todayMx = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());

const empty = { titulo: '', descripcion: '', fecha: todayMx(), hora: '', recurrencia: 'ninguna', recurrence_interval: '1', fecha_fin_recurrencia: '', allBranches: true, sucursales: [] as string[], provider_id: 'ninguno', alerta_lideres: false };

export default function Calendar() {
  const confirm = useConfirm();
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const t = todayMx();
  const [ym, setYm] = useState({ y: Number(t.slice(0, 4)), m: Number(t.slice(5, 7)) - 1 });
  const [selected, setSelected] = useState(t);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [branchFilter, setBranchFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'unico' | 'recurrente'>('all');
  const [providerFilter, setProviderFilter] = useState('all');
  const [mobileView, setMobileView] = useState<'agenda' | 'mes'>('agenda');
  const [quickEv, setQuickEv] = useState<(Ev & { day: string }) | null>(null);
  const reduced = useReducedMotion();

  const { data: events = [], isLoading, error, refetch } = useQuery({
    queryKey: ['calendar-events'],
    queryFn: async () => {
      const { data, error } = await supabase.from('calendar_events').select('*, provider:service_providers(nombre, profesion, email, celular)').order('fecha');
      if (error) throw error;
      return data as Ev[];
    },
  });
  const { data: sucursales = [], isLoading: branchesLoading, error: branchesError, refetch: refetchBranches } = useQuery({
    queryKey: ['sucursales-nombres'],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('sucursales').select('nombre').eq('activo', true).order('nombre');
      if (error) throw error;
      return (data || []).map((s) => s.nombre);
    },
  });

  const { data: providers = [], isLoading: providersLoading, error: providersError, refetch: refetchProviders } = useQuery({
    queryKey: ['calendar-providers'],
    enabled: isAdmin && open,
    queryFn: async () => {
      const { data, error } = await supabase.from('service_providers').select('id, profesion, nombre, email, celular').order('profesion').order('nombre');
      if (error) throw error;
      return data || [];
    },
  });

  const desde = `${ym.y}-${pad(ym.m + 1)}-01`;
  const lastDay = new Date(ym.y, ym.m + 1, 0).getDate();
  const hasta = `${ym.y}-${pad(ym.m + 1)}-${pad(lastDay)}`;

  const providerOptions = useMemo(() => {
    const m = new Map<string, string>();
    events.forEach(ev => { if (ev.provider_id) m.set(ev.provider_id, ev.provider ? `${ev.provider.profesion} · ${ev.provider.nombre}` : 'Proveedor vinculado'); });
    return Array.from(m, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'es'));
  }, [events]);
  const filteredEvents = useMemo(() => events.filter(ev => {
    if (branchFilter !== 'all') { const b = calendarBranches(ev); if (b.length && !b.includes(branchFilter)) return false; }
    if (typeFilter === 'unico' && ev.recurrencia !== 'ninguna') return false;
    if (typeFilter === 'recurrente' && ev.recurrencia === 'ninguna') return false;
    if (providerFilter === 'ninguno' && ev.provider_id) return false;
    if (providerFilter !== 'all' && providerFilter !== 'ninguno' && ev.provider_id !== providerFilter) return false;
    return true;
  }), [events, branchFilter, typeFilter, providerFilter]);

  const byDay = useMemo(() => {
    const map: Record<string, Ev[]> = {};
    for (const ev of filteredEvents) for (const d of occurrencesBetween(ev, desde, hasta)) (map[d] ||= []).push(ev);
    Object.values(map).forEach((l) => l.sort((a, b) => (a.hora || '').localeCompare(b.hora || '')));
    return map;
  }, [filteredEvents, desde, hasta]);

  const firstDow = (new Date(ym.y, ym.m, 1).getDay() + 6) % 7;
  const cells: (string | null)[] = [...Array(firstDow).fill(null), ...Array.from({ length: lastDay }, (_, i) => `${ym.y}-${pad(ym.m + 1)}-${pad(i + 1)}`)];

  const move = (delta: number) => setYm(({ y, m }) => { const n = m + delta; return { y: y + Math.floor(n / 12), m: ((n % 12) + 12) % 12 }; });

  const openNew = (fecha?: string) => { setEditId(null); setForm({ ...empty, fecha: fecha || selected }); setOpen(true); };
  const openEdit = (ev: Ev) => {
    setEditId(ev.id);
    const settings = recurrenceSettings(ev);
    const branches = calendarBranches(ev);
    setForm({ titulo: ev.titulo, descripcion: ev.descripcion || '', fecha: ev.fecha, hora: ev.hora?.slice(0, 5) || '', recurrencia: settings.unit, recurrence_interval: String(settings.interval), fecha_fin_recurrencia: ev.fecha_fin_recurrencia || '', allBranches: branches.length === 0, sucursales: branches, provider_id: ev.provider_id || 'ninguno', alerta_lideres: ev.alerta_lideres });
    setOpen(true);
  };

  const save = async () => {
    if (!form.titulo.trim() || !form.fecha) { toast.error('Escribe un título y una fecha'); return; }
    if (!form.allBranches && form.sucursales.length === 0) { toast.error('Selecciona al menos una sucursal'); return; }
    const interval = Number(form.recurrence_interval);
    if (form.recurrencia !== 'ninguna' && (!Number.isSafeInteger(interval) || interval < 1 || interval > 2147483647)) { toast.error('Escribe un número entero mayor que cero'); return; }
    if (form.fecha_fin_recurrencia && form.fecha_fin_recurrencia < form.fecha) { toast.error('La fecha de fin no puede ser antes del inicio'); return; }
    setSaving(true);
    const payload = {
      titulo: form.titulo.trim(), descripcion: form.descripcion.trim() || null, fecha: form.fecha,
      hora: form.hora || null, recurrencia: form.recurrencia,
      recurrence_interval: form.recurrencia === 'ninguna' ? 1 : interval,
      fecha_fin_recurrencia: form.recurrencia === 'ninguna' ? null : form.fecha_fin_recurrencia || null,
      ...calendarBranchPayload(form.allBranches, form.sucursales),
      provider_id: calendarProviderId(form.provider_id),
      alerta_lideres: form.alerta_lideres,
    };
    const { data: u } = await supabase.auth.getUser();
    const res = editId
      ? await supabase.from('calendar_events').update(payload).eq('id', editId)
      : await supabase.from('calendar_events').insert({ ...payload, created_by: u.user?.id });
    setSaving(false);
    if (res.error) { toast.error('No se pudo guardar el evento'); return; }
    toast.success(editId ? 'Evento actualizado' : 'Evento agregado');
    setOpen(false);
    qc.invalidateQueries({ queryKey: ['calendar-events'] });
  };

  const remove = async (id: string | null = editId) => {
    if (!id || !await confirm('¿Borrar este evento y todas sus repeticiones?')) return;
    const { error } = await supabase.from('calendar_events').delete().eq('id', id);
    if (error) { toast.error('No se pudo borrar'); return; }
    toast.success('Evento borrado');
    setOpen(false);
    qc.invalidateQueries({ queryKey: ['calendar-events'] });
  };

  const dayEvents = byDay[selected] || [];
  const agendaDays = Object.keys(byDay).sort();
  const goToday = () => {
    setYm({ y: Number(t.slice(0, 4)), m: Number(t.slice(5, 7)) - 1 }); setSelected(t);
    requestAnimationFrame(() => document.getElementById(`agenda-${t}`)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }));
  };
  const eventRow = (ev: Ev) => (
    <button type="button" onClick={() => setQuickEv({ ...ev, day: selected in byDay && byDay[selected].includes(ev) && mobileView !== 'agenda' ? selected : agendaDays.find(d => byDay[d].includes(ev)) || ev.fecha })}
      className="flex min-h-14 w-full min-w-0 items-start gap-3 px-4 py-3 text-left text-foreground transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <span className="w-12 shrink-0 pt-0.5 text-xs font-medium tabular-nums text-muted-foreground">{ev.hora ? ev.hora.slice(0, 5) : 'Todo el día'}</span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-semibold">{ev.titulo}</span>
        <span className="mt-0.5 flex flex-wrap gap-1">
          {ev.recurrencia !== 'ninguna' && <Badge variant="secondary" className="text-[10px]"><Repeat className="h-3 w-3 mr-1" />{recurrenceLabel(ev)}</Badge>}
          {(calendarBranches(ev).length ? calendarBranches(ev) : ['Todas las sucursales']).map((branch) => <Badge key={branch} variant="outline" className="text-[10px] break-words">{branch}</Badge>)}
        </span>
        {ev.provider && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{ev.provider.profesion} · {ev.provider.nombre}</span>}
      </span>
    </button>
  );
  const selDate = new Date(`${selected}T12:00:00`);

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader title={<><CalendarDays className="h-6 w-6 text-primary" />Calendario</>} description={<>Eventos y recordatorios de las sucursales</>} actions={<>{isAdmin && <Button onClick={() => openNew()} className="min-h-11 w-full rounded-lg lg:w-auto"><Plus className="h-4 w-4 mr-1" />Nuevo evento</Button>}</>} legacy={<div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2"><CalendarDays className="h-6 w-6 text-primary" />Calendario</h1>
          <p className="text-sm text-muted-foreground">Eventos y recordatorios de las sucursales</p>
        </div>
        {isAdmin && <Button onClick={() => openNew()} className="min-h-[44px]"><Plus className="h-4 w-4 mr-1" />Agregar nuevo evento</Button>}
      </div>} />

      <div className="flex min-w-0 flex-col gap-2">
        {sucursales.length > 0 && <FilterChips label="Sucursal" value={branchFilter} onChange={setBranchFilter}
          options={[{ value: 'all', label: 'Todas las sucursales' }, ...sucursales.map((s) => ({ value: s, label: s }))]} />}
        <FilterChips<"all" | "unico" | "recurrente"> label="Tipo" value={typeFilter} onChange={setTypeFilter}
          options={[{ value: 'all', label: 'Todos los tipos' }, { value: 'unico', label: 'Una vez' }, { value: 'recurrente', label: 'Se repiten' }]} />
        {providerOptions.length > 0 && <FilterChips label="Proveedor" value={providerFilter} onChange={setProviderFilter}
          options={[{ value: 'all', label: 'Todos los proveedores' }, { value: 'ninguno', label: 'Sin proveedor' }, ...providerOptions]} />}
      </div>

      {error ? (
        <Card className="rounded-xl shadow-elev-sm"><ErrorState message="No se pudo cargar el calendario." onRetry={() => refetch()} /></Card>
      ) : (<>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-lg" onClick={() => move(-1)} aria-label="Mes anterior"><ChevronLeft className="h-5 w-5" /></Button>
          <h2 className="whitespace-nowrap text-center font-semibold lg:w-40">{MESES[ym.m]} {ym.y}</h2>
          <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-lg" onClick={() => move(1)} aria-label="Mes siguiente"><ChevronRight className="h-5 w-5" /></Button>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" className="min-h-11 rounded-lg lg:min-h-9" onClick={goToday}>Hoy</Button>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/40 p-1 lg:hidden" role="group" aria-label="Vista">
            {([['agenda', 'Agenda'], ['mes', 'Mes']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={mobileView === k} onClick={() => setMobileView(k)}
              className={`min-h-9 rounded-lg px-3 text-[13px] font-medium ${mobileView === k ? 'bg-background text-foreground shadow-elev-sm' : 'text-muted-foreground'}`}>{l}</button>)}
          </div>
        </div>
      </div>

      {/* Agenda móvil */}
      {mobileView === 'agenda' && <div className="min-w-0 space-y-3 lg:hidden">
        {isLoading ? <PageSkeleton rows={3} /> : agendaDays.length === 0 ? (
          <Card className="rounded-xl shadow-elev-sm"><EmptyState icon={CalendarDays} title="Sin eventos este mes" text="No hay eventos con estos filtros." action={isAdmin ? <Button className="min-h-11 rounded-lg" onClick={() => openNew()}><Plus className="mr-1 h-4 w-4" />Nuevo evento</Button> : undefined} /></Card>
        ) : agendaDays.map(d => {
          const date = new Date(`${d}T12:00:00`);
          return (
            <section key={d} id={`agenda-${d}`} className={`overflow-hidden rounded-xl border bg-card shadow-elev-sm ${d === t ? 'border-primary' : 'border-border'}`}>
              <h3 className={`flex items-center justify-between px-4 py-2 text-sm font-semibold capitalize ${d === t ? 'bg-primary/10 text-primary' : 'bg-muted/40'}`}>
                {date.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}
                {d === t && <span className="text-xs font-medium normal-case">Hoy</span>}
              </h3>
              <ul className="divide-y divide-border">{byDay[d].map(ev => <li key={ev.id}>{eventRow(ev)}</li>)}</ul>
            </section>
          );
        })}
      </div>}

      <div className={`grid min-w-0 gap-5 lg:grid-cols-3 ${mobileView === 'agenda' ? 'max-lg:hidden' : ''}`}>
        <Card className="min-w-0 p-2 sm:p-4 lg:col-span-2 rounded-xl shadow-elev-sm">
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground mb-1">{DIAS.map((d) => <div key={d}>{d}</div>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => d === null ? <div key={i} /> : (
              <button key={d} onClick={() => setSelected(d)} onDoubleClick={() => isAdmin && openNew(d)} aria-pressed={d === selected}
                className={`min-h-[48px] min-w-0 sm:min-h-[84px] rounded-lg border p-1 text-left transition-colors ${d === selected ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/60'}`}>
                <div className={`text-xs font-semibold tabular-nums ${d === t ? 'text-warm' : 'text-foreground'}`}>{Number(d.slice(8))}</div>
                <div className="space-y-0.5 mt-0.5">
                  {(byDay[d] || []).slice(0, 2).map((ev) => <div key={ev.id} className="truncate rounded bg-primary/15 px-1 text-[10px] text-primary hidden sm:block">{ev.titulo}</div>)}
                  {(byDay[d] || []).length > 0 && <div className="sm:hidden h-1.5 w-1.5 rounded-full bg-primary mx-auto" />}
                  {(byDay[d] || []).length > 2 && <div className="text-[10px] text-muted-foreground hidden sm:block">+{byDay[d].length - 2} más</div>}
                </div>
              </button>
            ))}
          </div>
          {isLoading && <p className="text-xs text-muted-foreground mt-2">Cargando…</p>}
          {!isLoading && Object.keys(byDay).length === 0 && <EmptyState className="py-6" icon={CalendarDays} text="Sin eventos este mes con estos filtros." />}
        </Card>

        <Card className="min-w-0 overflow-hidden rounded-xl shadow-elev-sm">
          <h3 className="px-4 pt-4 pb-2 font-semibold capitalize">{selDate.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
          {dayEvents.length === 0 ? <EmptyState className="py-6" icon={CalendarDays} text="Sin eventos este día." /> : (
            <ul className="divide-y divide-border border-t border-border">{dayEvents.map((ev) => <li key={ev.id}>{eventRow(ev)}</li>)}</ul>
          )}
          {isAdmin && <div className="p-4"><Button variant="outline" className="min-h-11 w-full rounded-lg lg:min-h-9" onClick={() => openNew(selected)}><Plus className="h-4 w-4 mr-1" />Evento este día</Button></div>}
        </Card>
      </div>
      </>)}

      <QuickSheet open={!!quickEv} onClose={() => setQuickEv(null)} title={quickEv?.titulo || ''}
        description={quickEv ? <span className="capitalize">{new Date(`${quickEv.day}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}{quickEv.hora ? ` · ${quickEv.hora.slice(0, 5)}` : ''}</span> : undefined}>
        {quickEv && <>
          <QuickDetails items={[
            ['Sucursales', (calendarBranches(quickEv).length ? calendarBranches(quickEv) : ['Todas las sucursales']).join(', ')],
            ['Repetición', quickEv.recurrencia !== 'ninguna' ? recurrenceLabel(quickEv) : 'No se repite'],
            ['Proveedor', quickEv.provider ? <span>{quickEv.provider.profesion} · {quickEv.provider.nombre}{quickEv.provider.celular && <><br />Cel: {quickEv.provider.celular}</>}{quickEv.provider.email && <><br />{quickEv.provider.email}</>}</span> : quickEv.provider_id ? 'Proveedor vinculado' : 'Sin proveedor'],
            ['Aviso a líderes', quickEv.alerta_lideres ? 'Sí' : 'No'],
            ...(quickEv.descripcion ? [['Descripción', <span className="whitespace-pre-wrap">{quickEv.descripcion}</span>]] as [string, JSX.Element][] : []),
          ]} />
          {isAdmin && <div className="mt-6 flex flex-col gap-3">
            <Button className="min-h-11 rounded-lg" onClick={() => { const ev = quickEv; setQuickEv(null); openEdit(ev); }}><Pencil className="mr-1 h-4 w-4" />Editar evento</Button>
            <Button variant="outline" className="min-h-11 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { const id = quickEv.id; setQuickEv(null); void remove(id); }}><Trash2 className="mr-1 h-4 w-4" />Borrar</Button>
          </div>}
        </>}
      </QuickSheet>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editId ? 'Editar evento' : 'Nuevo evento'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Título</Label><Input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} placeholder="Ej. Inventario mensual" /></div>
            <div><Label>Descripción (opcional)</Label><Textarea value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} rows={2} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Fecha</Label><Input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} /></div>
              <div><Label>Hora (opcional)</Label><Input type="time" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} /></div>
            </div>
            <div className="space-y-3">
              <label className="flex items-center gap-2 min-h-9 cursor-pointer">
                <Checkbox checked={form.recurrencia !== 'ninguna'} onCheckedChange={(checked) => setForm({ ...form, recurrencia: checked === true ? 'diaria' : 'ninguna' })} />
                <span className="text-sm font-medium">Se repite</span>
              </label>
              {form.recurrencia !== 'ninguna' && <div className="flex items-center gap-2">
                <span className="text-sm">Cada</span>
                <Input className="w-24 shrink-0" type="number" min="1" step="1" aria-label="Número de repeticiones" value={form.recurrence_interval} onChange={(e) => setForm({ ...form, recurrence_interval: e.target.value })} />
                <Select value={form.recurrencia} onValueChange={(v) => setForm({ ...form, recurrencia: v })}>
                  <SelectTrigger aria-label="Unidad de repetición" className="flex-1"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="diaria">días</SelectItem><SelectItem value="semanal">semanas</SelectItem><SelectItem value="mensual">meses</SelectItem><SelectItem value="anual">años</SelectItem></SelectContent>
                </Select>
              </div>}
              {form.recurrencia !== 'ninguna' && <div><Label>Hasta (opcional)</Label><Input type="date" value={form.fecha_fin_recurrencia} onChange={(e) => setForm({ ...form, fecha_fin_recurrencia: e.target.value })} /></div>}
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Sucursales</legend>
              <label className="flex items-center gap-2 min-h-9 cursor-pointer">
                <Checkbox checked={form.allBranches} onCheckedChange={(checked) => setForm({ ...form, allBranches: checked === true, sucursales: [] })} />
                <span className="text-sm">Todas las sucursales</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 max-h-40 overflow-y-auto">
                {[...new Set([...sucursales, ...form.sucursales])].map((s) => <label key={s} className="flex items-center gap-2 min-h-9 cursor-pointer">
                  <Checkbox checked={form.allBranches || form.sucursales.includes(s)} onCheckedChange={(checked) => setForm({ ...form, allBranches: false, sucursales: checked === true ? [...new Set([...form.sucursales, s])] : (form.allBranches ? sucursales : form.sucursales).filter((branch) => branch !== s) })} />
                  <span className="text-sm break-words">{s}</span>
                </label>)}
              </div>
              {branchesLoading && <p className="text-xs text-muted-foreground">Cargando sucursales…</p>}
              {branchesError && <div className="flex items-center gap-2"><p className="text-xs text-destructive">No se pudieron cargar las sucursales.</p><Button variant="ghost" size="sm" onClick={() => refetchBranches()}>Reintentar</Button></div>}
            </fieldset>
            <div><Label htmlFor="calendar-provider">Proveedor (opcional)</Label>
              <Select value={form.provider_id} onValueChange={(v) => setForm({ ...form, provider_id: v })}>
                <SelectTrigger id="calendar-provider" className="[&>span]:truncate"><SelectValue placeholder="Sin proveedor" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ninguno">Sin proveedor</SelectItem>
                  {form.provider_id !== 'ninguno' && !providers.some((p) => p.id === form.provider_id) && <SelectItem value={form.provider_id}>Proveedor vinculado</SelectItem>}
                  {providers.map((p) => <SelectItem key={p.id} value={p.id}>{p.profesion} · {p.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
              {providersLoading && <p className="text-xs text-muted-foreground mt-1">Cargando proveedores…</p>}
              {providersError && <div className="mt-1 flex items-center gap-2"><p className="text-xs text-destructive">No se pudieron cargar los proveedores.</p><Button variant="ghost" size="sm" onClick={() => refetchProviders()}>Reintentar</Button></div>}
              {(() => { const p = providers.find((prov) => prov.id === form.provider_id); return p && (p.celular || p.email) ? (
                <div className="mt-1 text-xs text-muted-foreground space-y-0.5">
                  {p.celular && <p className="break-words">Cel: {p.celular}</p>}
                  {p.email && <p className="break-words">{p.email}</p>}
                </div>
              ) : null; })()}
            </div>
            <label className="flex items-start gap-2 min-h-9 cursor-pointer">
              <Checkbox checked={form.alerta_lideres} onCheckedChange={(checked) => setForm({ ...form, alerta_lideres: checked === true })} className="mt-0.5" />
              <span className="text-sm"><span className="font-medium">Avisar con pop-up a los líderes de sucursal</span><br /><span className="text-xs text-muted-foreground">El día del evento, los empleados con rol Gerente de Sucursal verán un aviso al entrar a su portal.</span></span>
            </label>
          </div>
          <DialogFooter className="gap-2">
            {editId && <Button variant="destructive" onClick={() => remove()} className="sm:mr-auto"><Trash2 className="h-4 w-4 mr-1" />Borrar</Button>}
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
