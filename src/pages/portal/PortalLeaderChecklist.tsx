import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Loader2, ListChecks } from 'lucide-react';
import { toast } from 'sonner';
import { FRECUENCIA_LABELS, Frecuencia, periodStart, todayMx } from '@/lib/leaderChecklist';

type Item = { id: string; texto: string; frecuencia: Frecuencia; orden: number };
type Check = { id: string; item_id: string; periodo_inicio: string; checked_at: string; comentario: string | null };

const ORDER: Frecuencia[] = ['diaria', 'semanal', 'quincenal', 'mensual'];
const fmtTime = (ts: string) => new Date(ts).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Mexico_City' });

export default function PortalLeaderChecklist() {
  const { employeeId } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [checks, setChecks] = useState<Check[]>([]);
  const [loading, setLoading] = useState(true);
  const today = todayMx();

  const load = async () => {
    if (!employeeId) return;
    const since = periodStart('mensual', today) < periodStart('quincenal', today) ? periodStart('mensual', today) : periodStart('quincenal', today);
    const [i, c] = await Promise.all([
      supabase.from('leader_checklist_items').select('id, texto, frecuencia, orden').eq('activo', true).order('orden'),
      supabase.from('leader_checklist_checks').select('id, item_id, periodo_inicio, checked_at, comentario').eq('employee_id', employeeId).gte('periodo_inicio', since),
    ]);
    setItems((i.data || []) as Item[]);
    setChecks((c.data || []) as Check[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, [employeeId]);

  const checkFor = (it: Item) => checks.find((c) => c.item_id === it.id && c.periodo_inicio === periodStart(it.frecuencia, today));
  const done = useMemo(() => items.filter((it) => checkFor(it)).length, [items, checks]);

  const toggle = async (it: Item, on: boolean) => {
    const existing = checkFor(it);
    if (!on && existing) {
      const { error } = await supabase.from('leader_checklist_checks').delete().eq('id', existing.id);
      if (error) return toast.error(error.message);
    } else if (on && !existing) {
      const { error } = await supabase.from('leader_checklist_checks').insert({ item_id: it.id, employee_id: employeeId!, periodo_inicio: periodStart(it.frecuencia, today) });
      if (error) return toast.error('No se pudo marcar la tarea');
    }
    load();
  };

  const saveComment = async (c: Check, comentario: string) => {
    if ((c.comentario || '') === comentario) return;
    const { error } = await supabase.from('leader_checklist_checks').update({ comentario: comentario || null }).eq('id', c.id);
    if (error) toast.error(error.message); else { toast.success('Nota guardada'); load(); }
  };

  if (loading) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Checklist del Líder</h1>
        <p className="text-sm text-muted-foreground">{done} de {items.length} hechas</p>
        {items.length > 0 && <Progress value={(done / items.length) * 100} className="mt-2" />}
      </div>
      {items.length === 0 && (
        <div className="py-16 text-center text-muted-foreground"><ListChecks className="mx-auto mb-3 h-8 w-8" />Aún no hay tareas configuradas.</div>
      )}
      {ORDER.map((f) => {
        const group = items.filter((it) => it.frecuencia === f);
        if (!group.length) return null;
        return (
          <div key={f} className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{FRECUENCIA_LABELS[f]}</h2>
            {group.map((it) => {
              const c = checkFor(it);
              return (
                <Card key={it.id} className={c ? 'border-primary/40 bg-primary/5' : ''}>
                  <CardContent className="space-y-2 p-4">
                    <label className="flex cursor-pointer items-start gap-3">
                      <Checkbox checked={!!c} onCheckedChange={(v) => toggle(it, !!v)} className="mt-0.5 h-5 w-5" />
                      <span className={`flex-1 ${c ? 'text-muted-foreground line-through' : 'font-medium'}`}>{it.texto}</span>
                      {c && <Badge variant="outline" className="shrink-0 text-[10px]">{fmtTime(c.checked_at)}</Badge>}
                    </label>
                    {c && (
                      <Input key={c.id + (c.comentario || '')} defaultValue={c.comentario || ''} placeholder="Nota (opcional)" maxLength={300}
                        onBlur={(e) => saveComment(c, e.target.value.trim())} />
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
