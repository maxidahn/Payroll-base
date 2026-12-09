import { useCachedRead } from '@/hooks/useCachedRead';
import { SwitchRow, MobileSaveBar } from '@/components/settings/SettingsForm';
import { RecordList } from '@/components/admin/RecordList';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { useConfirm } from '@/hooks/useConfirm';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Edit, Trash2, MessageSquareWarning } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

interface Popup {
  id: string;
  titulo: string;
  emoji: string;
  mensaje: string;
  fecha_inicio: string;
  fecha_fin: string;
  activo: boolean;
  sucursales: string[];
}

const EMOJI_OPTIONS = [
  { value: '⚠️', label: 'Alerta' },
  { value: '📢', label: 'Atención' },
  { value: '✅', label: 'Aprobado' },
  { value: '🟢', label: 'Símbolo verde' },
  { value: '🎉', label: 'Celebración' },
  { value: 'ℹ️', label: 'Información' },
  { value: '🔔', label: 'Aviso' },
  { value: '🚨', label: 'Urgente' },
];

const today = () => new Date().toISOString().slice(0, 10);

const empty = (): Omit<Popup, 'id'> => ({
  titulo: '',
  emoji: '📢',
  mensaje: '',
  fecha_inicio: today(),
  fecha_fin: today(),
  activo: true,
  sucursales: [],
});

const PopupSettings = () => {
  const confirm = useConfirm();
  const [items, setItems] = useState<Popup[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Popup | null>(null);
  const [form, setForm] = useState(empty());
  const [saving, setSaving] = useState(false);
  const [sucursales, setSucursales] = useState<{ id: string; nombre: string }[]>([]);

  const load = useCachedRead('popups', async () => {
    const { data, error } = await supabase
      .from('portal_popups')
      .select('*')
      .order('created_at', { ascending: false });
    const { data: sucs } = await supabase
      .from('sucursales')
      .select('id, nombre')
      .eq('activo', true)
      .order('nombre');
    if (error) toast.error('Error al cargar popups');
    return { data, sucs };
  }, ({ data, sucs }) => {
    setItems(((data as any) || []).map((p: any) => ({ ...p, sucursales: p.sucursales || [] })));
    setSucursales((sucs as any) || []);
    setLoading(false);
  }, () => setLoading(false));

  const openNew = () => { setEditing(null); setForm(empty()); setOpen(true); };
  const openEdit = (p: Popup) => {
    setEditing(p);
    setForm({
      titulo: p.titulo, emoji: p.emoji, mensaje: p.mensaje,
      fecha_inicio: p.fecha_inicio, fecha_fin: p.fecha_fin, activo: p.activo,
      sucursales: p.sucursales || [],
    });
    setOpen(true);
  };

  const toggleSucursal = (nombre: string) => {
    setForm(f => ({
      ...f,
      sucursales: f.sucursales.includes(nombre)
        ? f.sucursales.filter(s => s !== nombre)
        : [...f.sucursales, nombre],
    }));
  };
  const setAllSucursales = (all: boolean) => {
    setForm(f => ({ ...f, sucursales: all ? [] : sucursales.map(s => s.nombre) }));
  };

  const save = async () => {
    if (!form.titulo.trim()) return toast.error('Ingresa un título');
    if (!form.mensaje.trim()) return toast.error('Ingresa un mensaje');
    if (form.fecha_fin < form.fecha_inicio) return toast.error('La fecha fin debe ser igual o posterior a la fecha inicio');
    if (form.titulo.length > 120) return toast.error('Título muy largo (máx 120)');
    if (form.mensaje.length > 500) return toast.error('Mensaje muy largo (máx 500)');

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (editing) {
        const { error } = await supabase.from('portal_popups').update({
          titulo: form.titulo.trim(),
          emoji: form.emoji,
          mensaje: form.mensaje.trim(),
          fecha_inicio: form.fecha_inicio,
          fecha_fin: form.fecha_fin,
          activo: form.activo,
          sucursales: form.sucursales,
        }).eq('id', editing.id);
        if (error) throw error;
        toast.success('Popup actualizado');
      } else {
        const { error } = await supabase.from('portal_popups').insert({
          titulo: form.titulo.trim(),
          emoji: form.emoji,
          mensaje: form.mensaje.trim(),
          fecha_inicio: form.fecha_inicio,
          fecha_fin: form.fecha_fin,
          activo: form.activo,
          sucursales: form.sucursales,
          created_by: user?.id,
        });
        if (error) throw error;
        toast.success('Popup creado');
      }
      setOpen(false);
      load();
    } catch (e: any) {
      toast.error(e?.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const del = async (p: Popup) => {
    if (!await confirm(`¿Eliminar el popup "${p.titulo}"?`)) return;
    const { error } = await supabase.from('portal_popups').delete().eq('id', p.id);
    if (error) return toast.error(error.message);
    toast.success('Popup eliminado');
    load();
  };

  const fmt = (d: string) => {
    try { return format(new Date(d + 'T12:00:00'), 'dd/MM/yyyy'); } catch { return d; }
  };

  const getStatus = (p: Popup) => {
    if (!p.activo) return { label: 'Inactivo', cls: 'bg-muted text-muted-foreground' };
    const t = today();
    if (t < p.fecha_inicio) return { label: 'Programado', cls: 'bg-blue-100 text-blue-700' };
    if (t > p.fecha_fin) return { label: 'Expirado', cls: 'bg-muted text-muted-foreground' };
    return { label: 'Activo', cls: 'bg-primary/10 text-primary' };
  };

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquareWarning className="h-4 w-4" /> PopUps del portal de empleados
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Avisos que se muestran al empleado al ingresar al portal durante el rango de fechas configurado.
          </p>
        </div>
        <Button onClick={openNew} className="gap-2 bg-primary hover:bg-primary admin-touch">
          <Plus className="h-4 w-4" /> Nuevo popup
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? <PageSkeleton rows={3} /> : <RecordList rows={items} rowKey={(p) => p.id} label={(p) => p.titulo} empty="Sin popups configurados" initialSort={{ key: 'inicio', direction: 'desc' }}
          columns={[
            { key: 'titulo', label: 'Título', value: (p) => p.titulo, render: (p) => <><div className="flex items-center gap-2"><span className="text-lg">{p.emoji}</span><span className="font-medium">{p.titulo}</span></div><div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{p.mensaje}</div><div className="mt-0.5 text-[11px] text-muted-foreground">📍 {(!p.sucursales || p.sucursales.length === 0) ? 'Todas las sucursales' : p.sucursales.join(', ')}</div></> },
            { key: 'inicio', label: 'Vigencia', value: (p) => p.fecha_inicio, render: (p) => <span className="whitespace-nowrap text-muted-foreground tabular-nums">{fmt(p.fecha_inicio)} → {fmt(p.fecha_fin)}</span> },
            { key: 'estado', label: 'Estado', value: (p) => getStatus(p).label, render: (p) => { const st = getStatus(p); return <Badge className={st.cls + 'border-0'}>{st.label}</Badge>; } },
          ]}
          mobile={(p) => { const st = getStatus(p); return <><p className="truncate font-semibold"><span className="mr-1">{p.emoji}</span>{p.titulo}</p><p className="truncate text-xs text-muted-foreground tabular-nums">{fmt(p.fecha_inicio)} → {fmt(p.fecha_fin)}</p><Badge className={st.cls + 'mt-1 border-0'}>{st.label}</Badge></>; }}
          actions={(p) => [{ label: 'Editar', icon: Edit, onClick: () => openEdit(p) }, { label: 'Eliminar', icon: Trash2, destructive: true, onClick: () => del(p) }]}
        />}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar popup' : 'Nuevo popup'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>Fecha inicio</Label>
                <Input className="admin-field rounded-lg" type="date" value={form.fecha_inicio} onChange={e => setForm({ ...form, fecha_inicio: e.target.value })} />
              </div>
              <div>
                <Label>Fecha fin</Label>
                <Input className="admin-field rounded-lg" type="date" value={form.fecha_fin} onChange={e => setForm({ ...form, fecha_fin: e.target.value })} />
              </div>
            </div>

            <div>
              <Label>Emoji</Label>
              <div className="flex flex-wrap gap-2 mt-1">
                {EMOJI_OPTIONS.map(o => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setForm({ ...form, emoji: o.value })}
                    className={`px-3 py-1.5 rounded-lg border text-sm flex items-center gap-1.5 transition ${
                      form.emoji === o.value ? 'border-primary/30 bg-primary/10' : 'border-border hover:bg-muted'
                    }`}
                  >
                    <span className="text-base">{o.value}</span>
                    <span className="text-xs text-muted-foreground">{o.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label>Título</Label>
              <Input className="admin-field rounded-lg"
                value={form.titulo}
                onChange={e => setForm({ ...form, titulo: e.target.value })}
                placeholder="Ej. Nuevo horario de atención"
                maxLength={120}
              />
              <p className="text-xs text-muted-foreground mt-1">{form.titulo.length}/120</p>
            </div>

            <div>
              <Label>Mensaje</Label>
              <Textarea className="admin-field rounded-lg"
                rows={4}
                value={form.mensaje}
                onChange={e => setForm({ ...form, mensaje: e.target.value })}
                placeholder="Mensaje corto que verá el empleado…"
                maxLength={500}
              />
              <p className="text-xs text-muted-foreground mt-1">{form.mensaje.length}/500</p>
            </div>

            <SwitchRow className="rounded-lg border p-3" label="Activo" description="Si está apagado, no se mostrará aunque esté dentro del rango de fechas.">
              <Switch checked={form.activo} onCheckedChange={v => setForm({ ...form, activo: v })} />
            </SwitchRow>

            <div className="rounded-lg border p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Label>Sucursales destino</Label>
                <div className="flex items-center gap-2">
                  <Checkbox className="admin-checkbox"
                    id="popup-all-sucs"
                    checked={form.sucursales.length === 0}
                    onCheckedChange={(v) => setAllSucursales(!!v)}
                  />
                  <label htmlFor="popup-all-sucs" className="text-sm cursor-pointer">Todas</label>
                </div>
              </div>
              {form.sucursales.length > 0 && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {sucursales.map(s => (
                    <label key={s.id} className="flex items-center gap-2 text-sm cursor-pointer">
                      <Checkbox className="admin-checkbox"
                        checked={form.sucursales.includes(s.nombre)}
                        onCheckedChange={() => toggleSucursal(s.nombre)}
                      />
                      <span>{s.nombre}</span>
                    </label>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                {form.sucursales.length === 0
                  ? 'Se mostrará a empleados de todas las sucursales.'
                  : `Solo verán este aviso los empleados de ${form.sucursales.length} sucursal(es).`}
              </p>
            </div>

            {form.titulo && form.mensaje && (
              <div className="rounded-lg border bg-muted/40 p-3">
                <p className="text-xs text-muted-foreground mb-2">Vista previa</p>
                <div className="flex items-center gap-2 font-semibold">
                  <span className="text-xl">{form.emoji}</span>
                  <span>{form.titulo}</span>
                </div>
                <p className="text-sm mt-1 whitespace-pre-wrap">{form.mensaje}</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button onClick={save} disabled={saving} className="bg-primary hover:bg-primary admin-touch">
              {saving ? 'Guardando…' : (editing ? 'Guardar cambios' : 'Crear popup')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default PopupSettings;
