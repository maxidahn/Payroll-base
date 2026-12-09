import { useCachedRead } from '@/hooks/useCachedRead';
import { SwitchRow, MobileSaveBar } from '@/components/settings/SettingsForm';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Sparkles, Plus, Trash2, Loader2 } from 'lucide-react';
import { DEFAULT_CATEGORIES, KudoCategory } from '@/hooks/useKudos';
import { dispatchKudosEnabledChanged, invalidateKudosEnabled } from '@/hooks/useKudosEnabled';

const KudosSettings = () => {
  const [enabled, setEnabled] = useState(false);
  const [maxPerDay, setMaxPerDay] = useState('3');
  const [maxSameReceiver, setMaxSameReceiver] = useState('1');
  const [bannedWords, setBannedWords] = useState('');
  const [categories, setCategories] = useState<KudoCategory[]>(DEFAULT_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const reload = useCachedRead('kudos', async () => {
      const { data } = await supabase
        .from('configuraciones')
        .select('clave, valor')
        .in('clave', ['kudos_enabled', 'kudos_max_per_day', 'kudos_max_same_receiver_per_week', 'kudos_banned_words', 'kudos_categories']);
      return data || [];
    }, (data) => {
      const map = new Map(data.map((d) => [d.clave, d.valor]));
      setEnabled(map.get('kudos_enabled') === 'true');
      setMaxPerDay(map.get('kudos_max_per_day') || '3');
      setMaxSameReceiver(map.get('kudos_max_same_receiver_per_week') || '1');
      try {
        const banned = JSON.parse(map.get('kudos_banned_words') || '[]');
        setBannedWords(Array.isArray(banned) ? banned.join(', ') : '');
      } catch { setBannedWords(''); }
      try {
        const cats = JSON.parse(map.get('kudos_categories') || 'null');
        if (Array.isArray(cats) && cats.length) setCategories(cats);
      } catch { /* ignore */ }
      setLoading(false);
    }, () => setLoading(false));

  const upsertConfig = async (clave: string, valor: string) => {
    const { data: existing } = await supabase.from('configuraciones').select('id').eq('clave', clave).maybeSingle();
    if (existing) {
      await supabase.from('configuraciones').update({ valor }).eq('clave', clave);
    } else {
      await supabase.from('configuraciones').insert({ clave, valor });
    }
  };

  const handleToggle = async (value: boolean) => {
    setEnabled(value);
    await upsertConfig('kudos_enabled', String(value));
    invalidateKudosEnabled();
    dispatchKudosEnabledChanged(value);
    void reload().catch(() => {});
    toast.success(value ? '👏 Reconocimientos activado' : 'Reconocimientos desactivado');
  };

  const handleSaveAll = async () => {
    setSaving(true);
    const banned = bannedWords.split(',').map((w) => w.trim()).filter(Boolean);
    await Promise.all([
      upsertConfig('kudos_max_per_day', maxPerDay),
      upsertConfig('kudos_max_same_receiver_per_week', maxSameReceiver),
      upsertConfig('kudos_banned_words', JSON.stringify(banned)),
      upsertConfig('kudos_categories', JSON.stringify(categories)),
    ]);
    setSaving(false);
    void reload().catch(() => {});
    toast.success('Configuración guardada');
  };

  const addCategory = () => {
    setCategories([...categories, { key: `cat${Date.now()}`, label: 'Nueva categoría', emoji: '✨' }]);
  };

  const removeCategory = (idx: number) => {
    setCategories(categories.filter((_, i) => i !== idx));
  };

  const updateCategory = (idx: number, patch: Partial<KudoCategory>) => {
    setCategories(categories.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  if (loading) return null;

  return (
    <div className="space-y-6">
      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Reconocimientos (Kudos)</CardTitle>
              <CardDescription>
                Permite que los empleados se reconozcan entre sí. Al apagar, se oculta el módulo en el portal admin y empleado.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <SwitchRow className="rounded-lg border p-3" label="Activar Reconocimientos" description="Toggle maestro que muestra/oculta el módulo en ambos portales">
            <Switch checked={enabled} onCheckedChange={handleToggle} />
          </SwitchRow>
        </CardContent>
      </Card>

      {enabled && (
        <>
          <Card className="rounded-xl shadow-elev-sm">
            <CardHeader>
              <CardTitle className="text-base">Categorías</CardTitle>
              <CardDescription>Las opciones que verán los empleados al enviar un kudo.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {categories.map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input className="w-16 text-center admin-field" value={c.emoji} onChange={(e) => updateCategory(i, { emoji: e.target.value })} maxLength={4} />
                  <Input className="flex-1 admin-field" value={c.label} onChange={(e) => updateCategory(i, { label: e.target.value })} placeholder="Nombre de la categoría" />
                  <Button variant="ghost" size="icon" onClick={() => removeCategory(i)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={addCategory} className="gap-1 admin-touch"><Plus className="h-4 w-4" />Agregar categoría</Button>
            </CardContent>
          </Card>

          <Card className="rounded-xl shadow-elev-sm">
            <CardHeader>
              <CardTitle className="text-base">Límites anti-spam</CardTitle>
              <CardDescription>Cuántos reconocimientos puede enviar cada empleado.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Máximo por empleado por día</Label>
                <Input className="admin-field rounded-lg" type="number" min={1} value={maxPerDay} onChange={(e) => setMaxPerDay(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Máximo al mismo compañero por semana</Label>
                <Input className="admin-field rounded-lg" type="number" min={1} value={maxSameReceiver} onChange={(e) => setMaxSameReceiver(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl shadow-elev-sm">
            <CardHeader>
              <CardTitle className="text-base">Palabras prohibidas</CardTitle>
              <CardDescription>Separadas por coma. El mensaje se rechaza si contiene alguna.</CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea className="admin-field rounded-lg" value={bannedWords} onChange={(e) => setBannedWords(e.target.value)} rows={3} placeholder="palabra1, palabra2, ..." />
            </CardContent>
          </Card>

          <MobileSaveBar>
            <Button className="admin-touch w-full rounded-lg lg:w-auto" onClick={handleSaveAll} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Guardar cambios'}
            </Button>
          </MobileSaveBar>
        </>
      )}
    </div>
  );
};

export default KudosSettings;
