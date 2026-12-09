import { useCachedRead } from '@/hooks/useCachedRead';
import { useConfirm } from '@/hooks/useConfirm';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';
import { CalendarOff, Plus, Trash2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { invalidateHolidaysCache } from '@/lib/holidays';

interface Holiday {
  id: string;
  fecha: string;
  nombre: string;
  descripcion: string | null;
}

const formatFecha = (f: string) => {
  const d = new Date(f + 'T12:00:00');
  return d.toLocaleDateString('es-MX', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
};

const HolidaysSettings = () => {
  const confirm = useConfirm();
  const { isAdmin } = useAuth();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [form, setForm] = useState({ fecha: '', nombre: '', descripcion: '' });

  // Feriados oficiales de México (LFT Art. 74)
  const getNthWeekdayOfMonth = (year: number, month: number, weekday: number, n: number) => {
    const first = new Date(year, month, 1);
    const offset = (weekday - first.getDay() + 7) % 7;
    const day = 1 + offset + (n - 1) * 7;
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };

  const getOfficialHolidays = (year: number) => {
    const items: { fecha: string; nombre: string; descripcion: string }[] = [
      { fecha: `${year}-01-01`, nombre: 'Año Nuevo', descripcion: 'Día feriado oficial (LFT Art. 74)' },
      { fecha: getNthWeekdayOfMonth(year, 1, 1, 1), nombre: 'Día de la Constitución', descripcion: 'Primer lunes de febrero (LFT Art. 74)' },
      { fecha: getNthWeekdayOfMonth(year, 2, 1, 3), nombre: 'Natalicio de Benito Juárez', descripcion: 'Tercer lunes de marzo (LFT Art. 74)' },
      { fecha: `${year}-05-01`, nombre: 'Día del Trabajo', descripcion: 'Día feriado oficial (LFT Art. 74)' },
      { fecha: `${year}-09-16`, nombre: 'Día de la Independencia', descripcion: 'Día feriado oficial (LFT Art. 74)' },
      { fecha: getNthWeekdayOfMonth(year, 10, 1, 3), nombre: 'Revolución Mexicana', descripcion: 'Tercer lunes de noviembre (LFT Art. 74)' },
      { fecha: `${year}-12-25`, nombre: 'Navidad', descripcion: 'Día feriado oficial (LFT Art. 74)' },
    ];
    // Transmisión del Poder Ejecutivo Federal cada 6 años (2024, 2030, ...)
    if ((year - 2024) % 6 === 0) {
      items.push({ fecha: `${year}-10-01`, nombre: 'Transmisión del Poder Ejecutivo Federal', descripcion: 'Cada 6 años (LFT Art. 74)' });
    }
    return items;
  };

  const recalcForHoliday = async (fecha: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('apply-holiday-recalc', { body: { fecha } });
      if (error) throw error;
      const r = data as any;
      const restored = (r?.payrolls_restored || 0) + (r?.bonuses_restored || 0) + (r?.absences_removed || 0) + (r?.lates_cleared || 0);
      if (restored > 0) {
        toast.success(`Feriado aplicado: ${r.absences_removed} ausencias removidas, ${r.payrolls_restored} nóminas y ${r.bonuses_restored} bonos restaurados`);
      }
    } catch (e: any) {
      toast.error('No se pudo recalcular la quincena: ' + (e?.message || 'error'));
    }
  };

  const handleRegisterOfficial = async () => {
    setBulkLoading(true);
    const currentYear = new Date().getFullYear();
    const years = [currentYear, currentYear + 1, currentYear + 2];
    const candidates = years.flatMap(y => getOfficialHolidays(y));
    const existingFechas = new Set(holidays.map(h => h.fecha));
    const toInsert = candidates.filter(c => !existingFechas.has(c.fecha));
    if (toInsert.length === 0) {
      setBulkLoading(false);
      toast.info('Todos los feriados oficiales ya están registrados');
      return;
    }
    const { error } = await supabase.from('holidays').insert(toInsert);
    setBulkLoading(false);
    if (error) {
      toast.error('Error al registrar feriados oficiales');
      return;
    }
    invalidateHolidaysCache();
    toast.success(`${toInsert.length} feriado(s) oficial(es) registrado(s)`);
    for (const item of toInsert) {
      await recalcForHoliday(item.fecha);
    }
    load();
  };

  const load = useCachedRead('holidays', async () => {
    const { data, error } = await supabase.from('holidays').select('*').order('fecha', { ascending: true });
    if (error) toast.error('Error al cargar feriados');
    return data || [];
  }, (data) => {
    setHolidays(data);
    setLoading(false);
  }, () => setLoading(false));

  const handleSave = async () => {
    if (!form.fecha || !form.nombre.trim()) {
      toast.error('Fecha y nombre son requeridos');
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('holidays').insert({
      fecha: form.fecha,
      nombre: form.nombre.trim(),
      descripcion: form.descripcion.trim() || null,
    });
    if (error) {
      setSaving(false);
      toast.error(error.message.includes('duplicate') ? 'Ya existe un feriado en esa fecha' : 'Error al guardar');
      return;
    }
    invalidateHolidaysCache();
    toast.success('Día feriado agregado');
    await recalcForHoliday(form.fecha);
    setSaving(false);
    setDialogOpen(false);
    setForm({ fecha: '', nombre: '', descripcion: '' });
    load();
  };

  const handleDelete = async (id: string) => {
    if (!await confirm('¿Eliminar este día feriado?')) return;
    const { error } = await supabase.from('holidays').delete().eq('id', id);
    if (error) {
      toast.error('Solo administradores pueden eliminar feriados');
      return;
    }
    invalidateHolidaysCache();
    toast.success('Feriado eliminado');
    load();
  };

  const today = new Date().toISOString().split('T')[0];
  const groupedByYear = holidays.reduce<Record<string, Holiday[]>>((acc, h) => {
    const year = h.fecha.substring(0, 4);
    (acc[year] ||= []).push(h);
    return acc;
  }, {});

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <CalendarOff className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Días Feriados / No Laborables</CardTitle>
              <CardDescription>
                Estos días aplican a todos los empleados. No se requiere checar asistencia, no se registra falta y no se descuenta bono de puntualidad.
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button size="sm" variant="outline" className="gap-2 admin-touch" onClick={handleRegisterOfficial} disabled={bulkLoading}>
              <Sparkles className="h-4 w-4" />
              {bulkLoading ? 'Registrando...' : 'Registrar feriados oficiales'}
            </Button>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-2 admin-touch">
                  <Plus className="h-4 w-4" />Agregar Feriado
                </Button>
              </DialogTrigger>
            <DialogContent className="rounded-xl shadow-elev-lg">
              <DialogHeader>
                <DialogTitle>Nuevo día feriado</DialogTitle>
                <DialogDescription>Aplica para todos los empleados activos.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Fecha *</Label>
                  <Input className="admin-field rounded-lg" type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Nombre *</Label>
                  <Input className="admin-field rounded-lg" value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} placeholder="Ej. Día de la Independencia" />
                </div>
                <div className="space-y-2">
                  <Label>Descripción (opcional)</Label>
                  <Textarea className="admin-field rounded-lg" value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })} rows={2} />
                </div>
                <Button onClick={handleSave} disabled={saving} className="w-full admin-touch">
                  {saving ? 'Guardando...' : 'Guardar feriado'}
                </Button>
              </div>
            </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <p className="text-sm text-muted-foreground">Cargando...</p>
        ) : holidays.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">No hay días feriados registrados.</p>
        ) : (
          Object.entries(groupedByYear).sort(([a], [b]) => b.localeCompare(a)).map(([year, items]) => (
            <div key={year} className="space-y-2">
              <h4 className="text-sm font-semibold text-muted-foreground">{year}</h4>
              <div className="space-y-1">
                {items.map(h => {
                  const past = h.fecha < today;
                  return (
                    <div key={h.id} className={`flex items-center justify-between gap-3 p-3 rounded-lg border border-border ${past ? 'opacity-60' : ''}`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm capitalize">{formatFecha(h.fecha)}</span>
                          {past && <Badge variant="secondary" className="text-[10px]">Pasado</Badge>}
                        </div>
                        <p className="text-sm text-foreground/80 mt-0.5">{h.nombre}</p>
                        {h.descripcion && <p className="text-xs text-muted-foreground mt-0.5">{h.descripcion}</p>}
                      </div>
                      {isAdmin && (
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(h.id)} className="text-destructive hover:text-destructive admin-touch">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
};

export default HolidaysSettings;
