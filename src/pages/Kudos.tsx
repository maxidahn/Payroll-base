import { PageHeader } from '@/components/admin/PageHeader';
import { QuickSheet, QuickDetails, FilterChips } from '@/components/admin/QuickSheet';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { csvCell } from '@/lib/csvCell.js';
import { useEffect, useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useKudosFeed, useKudoCategories, getCategoryMeta } from '@/hooks/useKudos';
import { useKudosEnabled } from '@/hooks/useKudosEnabled';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Download, EyeOff, Eye, Sparkles, Users, Award, Building2 } from 'lucide-react';
import { Navigate } from 'react-router-dom';

const Kudos = () => {
  const { enabled, loaded } = useKudosEnabled();
  const { kudos, reload } = useKudosFeed(500, true);
  const categories = useKudoCategories();
  const [sucursalFilter, setSucursalFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [reasonOpen, setReasonOpen] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [detail, setDetail] = useState<(typeof kudos)[number] | null>(null);

  const sucursales = useMemo(() => {
    const set = new Set<string>();
    kudos.forEach((k) => { if (k.to?.sucursal) set.add(k.to.sucursal); });
    return Array.from(set).sort();
  }, [kudos]);

  const filtered = useMemo(() => {
    return kudos.filter((k) => {
      if (!showHidden && k.hidden) return false;
      if (sucursalFilter !== 'all' && k.to?.sucursal !== sucursalFilter) return false;
      if (categoryFilter !== 'all' && k.category !== categoryFilter) return false;
      const q = search.trim().toLowerCase();
      if (q) {
        const haystack = `${k.from?.nombre} ${k.from?.apellido} ${k.to?.nombre} ${k.to?.apellido} ${k.message}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [kudos, sucursalFilter, categoryFilter, search, showHidden]);

  const thisMonth = useMemo(() => {
    const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
    return kudos.filter((k) => !k.hidden && new Date(k.created_at) >= start);
  }, [kudos]);

  const kpis = useMemo(() => {
    const givers = new Set(thisMonth.map((k) => k.from_employee_id));
    const receivers = new Set(thisMonth.map((k) => k.to_employee_id));
    const branchCounts: Record<string, number> = {};
    thisMonth.forEach((k) => { if (k.to?.sucursal) branchCounts[k.to.sucursal] = (branchCounts[k.to.sucursal] || 0) + 1; });
    const topBranch = Object.entries(branchCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
    return { total: thisMonth.length, givers: givers.size, receivers: receivers.size, topBranch };
  }, [thisMonth]);

  const ranking = useMemo(() => {
    const counts: Record<string, { id: string; name: string; sucursal: string | null; n: number; avatar: string | null }> = {};
    thisMonth.forEach((k) => {
      if (!k.to) return;
      const id = k.to_employee_id;
      if (!counts[id]) counts[id] = { id, name: `${k.to.nombre} ${k.to.apellido}`, sucursal: k.to.sucursal, n: 0, avatar: k.to.avatar_url };
      counts[id].n += 1;
    });
    return Object.values(counts).sort((a, b) => b.n - a.n).slice(0, 10);
  }, [thisMonth]);

  const handleToggleHidden = async (id: string, hidden: boolean) => {
    if (!hidden) {
      // hiding → need reason
      setReasonOpen(id);
      return;
    }
    const { error } = await supabase.rpc('set_kudo_hidden', { p_kudo_id: id, p_hidden: false, p_reason: null });
    if (error) toast.error(error.message); else { toast.success('Reconocimiento restaurado'); reload(); }
  };

  const confirmHide = async () => {
    if (!reasonOpen) return;
    const { error } = await supabase.rpc('set_kudo_hidden', { p_kudo_id: reasonOpen, p_hidden: true, p_reason: reason || null });
    if (error) toast.error(error.message);
    else { toast.success('Reconocimiento ocultado'); reload(); }
    setReasonOpen(null); setReason('');
  };

  const exportCSV = () => {
    const rows = [['Fecha', 'De', 'Para', 'Sucursal', 'Categoría', 'Mensaje', 'Oculto']];
    filtered.forEach((k) => {
      const cat = getCategoryMeta(k.category, categories);
      rows.push([
        format(new Date(k.created_at), 'dd/MM/yyyy HH:mm'),
        `${k.from?.nombre || ''} ${k.from?.apellido || ''}`.trim(),
        `${k.to?.nombre || ''} ${k.to?.apellido || ''}`.trim(),
        k.to?.sucursal || '',
        `${cat.emoji} ${cat.label}`,
        k.message,
        k.hidden ? 'Sí' : 'No',
      ]);
    });
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `kudos-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loaded && !enabled) return <Navigate to="/" replace />;

  return (
    <div className="space-y-6">
      <PageHeader title={<>👏 Reconocimientos</>} description={<>Modera y analiza la cultura de reconocimiento de tu equipo.</>} actions={<><Button variant="outline" onClick={exportCSV} className="gap-2 admin-touch"><Download className="h-4 w-4" />Exportar CSV</Button></>} />

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi icon={<Sparkles className="h-4 w-4" />} label="Este mes" value={String(kpis.total)} />
        <Kpi icon={<Users className="h-4 w-4" />} label="Dieron kudos" value={String(kpis.givers)} />
        <Kpi icon={<Award className="h-4 w-4" />} label="Recibieron" value={String(kpis.receivers)} />
        <Kpi icon={<Building2 className="h-4 w-4" />} label="Sucursal más activa" value={kpis.topBranch} />
      </div>

      {/* Ranking */}
      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader><CardTitle className="text-base">🏆 Top 10 reconocidos este mes</CardTitle></CardHeader>
        <CardContent>
          {ranking.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aún no hay reconocimientos este mes.</p>
          ) : (
            <ol className="space-y-2">
              {ranking.map((r, i) => {
                const max = ranking[0].n;
                const pct = (r.n / max) * 100;
                return (
                  <li key={r.id} className="flex items-center gap-3">
                    <span className="w-6 text-center font-bold text-muted-foreground">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-sm font-medium truncate">{r.name} {r.sucursal && <span className="text-xs text-muted-foreground">· {r.sucursal}</span>}</span>
                        <span className="text-sm font-bold text-primary shrink-0">{r.n}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      {/* Feed + filtros */}
      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader>
          <CardTitle className="text-base">Historial completo</CardTitle>
          <div className="mt-3 min-w-0 space-y-3">
            <div className="flex flex-col gap-2 lg:flex-row">
              <Input className="admin-field h-11 rounded-lg text-base lg:h-10 lg:max-w-sm lg:text-sm" placeholder="Buscar..." aria-label="Buscar reconocimientos" value={search} onChange={(e) => setSearch(e.target.value)} />
              <Button variant={showHidden ? 'default' : 'outline'} onClick={() => setShowHidden(!showHidden)} className="gap-1 admin-touch rounded-lg">
                {showHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                {showHidden ? 'Mostrar ocultos' : 'Solo visibles'}
              </Button>
            </div>
            {sucursales.length > 1 && <FilterChips<string> label="Sucursal" value={sucursalFilter} onChange={setSucursalFilter} options={[{ value: 'all', label: 'Todas las sucursales' }, ...sucursales.map((x) => ({ value: x, label: x }))]} />}
            <FilterChips<string> label="Categoría" value={categoryFilter} onChange={setCategoryFilter} options={[{ value: 'all', label: 'Todas las categorías' }, ...categories.map((c) => ({ value: c.key, label: `${c.emoji} ${c.label}` }))]} />
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Sin resultados.</p>
          ) : (
            <ul className="-mx-6 divide-y divide-border border-y border-border">
              {filtered.map((k) => {
                const cat = getCategoryMeta(k.category, categories);
                return (
                  <li key={k.id} className={k.hidden ? 'opacity-60' : ''}><button type="button" onClick={() => setDetail(k)} className="flex min-h-16 w-full flex-col px-6 py-3 text-left hover:bg-muted/40">
                    <span className="flex w-full items-center justify-between gap-3 text-xs text-muted-foreground"><span className="truncate">{cat.emoji} {cat.label}{k.to?.sucursal && <> · {k.to.sucursal}</>}</span><span className="shrink-0 tabular-nums">{format(new Date(k.created_at), 'dd/MM/yyyy')}</span></span>
                    <span className="mt-0.5 block text-sm"><b>{k.from?.nombre} {k.from?.apellido}</b><span className="text-muted-foreground"> → </span><b className="text-primary">{k.to?.nombre} {k.to?.apellido}</b></span>
                    <span className="mt-0.5 line-clamp-2 block text-sm text-foreground/90">{k.message}</span>
                    {k.hidden && <StatusIndicator tone="destructive">Oculto</StatusIndicator>}
                  </button></li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <QuickSheet open={!!detail} onClose={() => setDetail(null)} title={detail ? `${detail.to?.nombre ?? ''} ${detail.to?.apellido ?? ''}` : ''} description={detail ? `${getCategoryMeta(detail.category, categories).emoji} ${getCategoryMeta(detail.category, categories).label}` : undefined}>
        {detail && <>
          <QuickDetails items={[
            ['De', `${detail.from?.nombre ?? ''} ${detail.from?.apellido ?? ''}`],
            ['Para', `${detail.to?.nombre ?? ''} ${detail.to?.apellido ?? ''}`],
            ['Sucursal', detail.to?.sucursal || '—'],
            ['Fecha', format(new Date(detail.created_at), 'dd/MM/yyyy HH:mm')],
            ['Estado', <StatusIndicator tone={detail.hidden ? 'destructive' : 'primary'}>{detail.hidden ? 'Oculto' : 'Visible'}</StatusIndicator>],
            ...(detail.hidden && detail.hidden_reason ? [['Motivo', detail.hidden_reason] as [string, string]] : []),
          ]} />
          <p className="mt-4 whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm">{detail.message}</p>
          <Button className="admin-touch mt-4 w-full rounded-lg" variant="outline" onClick={() => { const k = detail; setDetail(null); handleToggleHidden(k.id, k.hidden); }}>{detail.hidden ? 'Restaurar' : 'Ocultar'}</Button>
        </>}
      </QuickSheet>

      {/* Hide reason dialog */}
      {reasonOpen && (
        <div className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setReasonOpen(null)}>
          <div className="bg-card border border-border rounded-lg p-4 max-w-md w-full" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold mb-2">Ocultar reconocimiento</h3>
            <p className="text-sm text-muted-foreground mb-3">Motivo (opcional, para auditoría):</p>
            <Input className="admin-field rounded-lg" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej: contenido inapropiado" />
            <div className="flex justify-end gap-2 mt-3">
              <Button className="admin-touch rounded-lg" variant="ghost" onClick={() => { setReasonOpen(null); setReason(''); }}>Cancelar</Button>
              <Button className="admin-touch rounded-lg" onClick={confirmHide}>Ocultar</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const Kpi = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) => (
  <Card className="rounded-xl shadow-elev-sm">
    <CardContent className="p-3">
      <div className="flex items-center gap-2 text-muted-foreground text-xs uppercase tracking-wider mb-1">
        {icon}{label}
      </div>
      <p className="text-xl font-bold tabular-nums truncate">{value}</p>
    </CardContent>
  </Card>
);

export default Kudos;
