import { useCachedRead } from '@/hooks/useCachedRead';
import { useConfirm } from '@/hooks/useConfirm';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowDown, ArrowUp, Plus, Trash2, ListChecks } from 'lucide-react';
import { toast } from 'sonner';
import { FRECUENCIA_LABELS, Frecuencia } from '@/lib/leaderChecklist';

type Item = { id: string; texto: string; frecuencia: Frecuencia; orden: number; activo: boolean };

const FreqSelect = ({ value, onChange }: { value: Frecuencia; onChange: (v: Frecuencia) => void }) => (
  <Select value={value} onValueChange={(v) => onChange(v as Frecuencia)}>
    <SelectTrigger className="w-40 admin-touch admin-field"><SelectValue /></SelectTrigger>
    <SelectContent className="rounded-xl shadow-elev-lg">
      {(Object.keys(FRECUENCIA_LABELS) as Frecuencia[]).map((f) => <SelectItem key={f} value={f}>{FRECUENCIA_LABELS[f]}</SelectItem>)}
    </SelectContent>
  </Select>
);

export default function LeaderChecklistSettings() {
  const confirm = useConfirm();
  const [items, setItems] = useState<Item[]>([]);
  const [texto, setTexto] = useState('');
  const [freq, setFreq] = useState<Frecuencia>('diaria');

  const load = useCachedRead('leader_checklist', async () => {
    const { data } = await supabase.from('leader_checklist_items').select('id, texto, frecuencia, orden, activo').order('orden');
    return (data || []) as Item[];
  }, setItems);

  const update = async (id: string, patch: Partial<Item>) => {
    const { error } = await supabase.from('leader_checklist_items').update(patch).eq('id', id);
    if (error) toast.error(error.message); else load();
  };

  const add = async () => {
    if (!texto.trim()) return;
    const orden = (items[items.length - 1]?.orden ?? 0) + 1;
    const { error } = await supabase.from('leader_checklist_items').insert({ texto: texto.trim(), frecuencia: freq, orden });
    if (error) return toast.error(error.message);
    setTexto(''); load();
  };

  const move = async (i: number, dir: -1 | 1) => {
    const a = items[i], b = items[i + dir];
    if (!b) return;
    await Promise.all([
      supabase.from('leader_checklist_items').update({ orden: b.orden }).eq('id', a.id),
      supabase.from('leader_checklist_items').update({ orden: a.orden }).eq('id', b.id),
    ]);
    load();
  };

  const remove = async (id: string) => {
    if (!await confirm('¿Eliminar esta tarea del checklist?')) return;
    const { error } = await supabase.from('leader_checklist_items').delete().eq('id', id);
    if (error) toast.error(error.message); else load();
  };

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ListChecks className="h-5 w-5" />Checklist del Líder</CardTitle>
        <CardDescription>Tareas que ven los líderes de sucursal en su portal. Cada una se reinicia según su frecuencia.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nueva tarea, ej. Revisar temperatura de refrigeradores"
            className="min-w-0 basis-full flex-1 admin-field lg:basis-auto" onKeyDown={(e) => e.key === 'Enter' && add()} />
          <FreqSelect value={freq} onChange={setFreq} />
          <Button className="admin-touch rounded-lg" onClick={add}><Plus className="mr-1 h-4 w-4" />Agregar</Button>
        </div>
        {items.length === 0 && <p className="text-sm text-muted-foreground">Aún no hay tareas.</p>}
        <div className="space-y-2">
          {items.map((it, i) => (
            <div key={it.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
              <div className="flex flex-col">
                <Button variant="ghost" size="icon" className="h-5 w-6" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-3 w-3" /></Button>
                <Button variant="ghost" size="icon" className="h-5 w-6" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-3 w-3" /></Button>
              </div>
              <Input key={it.id + it.texto} defaultValue={it.texto} className="min-w-0 flex-1 admin-field"
                onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== it.texto && update(it.id, { texto: e.target.value.trim() })} />
              <FreqSelect value={it.frecuencia} onChange={(v) => update(it.id, { frecuencia: v })} />
              <Switch checked={it.activo} onCheckedChange={(v) => update(it.id, { activo: v })} aria-label="Activa" />
              <Button variant="ghost" size="icon" onClick={() => remove(it.id)} aria-label="Eliminar"><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
