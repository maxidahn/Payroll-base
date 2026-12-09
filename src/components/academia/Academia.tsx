import { useEffect, useMemo, useState } from 'react';
import { GraduationCap, Search, ChevronLeft, ChevronRight, Lightbulb, AlertTriangle, ArrowLeft } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { AUDIENCE_LABEL, MANUALS, Manual, ManualTopic, visibleManuals, EmployeePermissions } from '@/lib/academia';

const shots = import.meta.glob('@/assets/academia/*.jpg', { eager: true, import: 'default' }) as Record<string, string>;
const shotUrl = (name?: string) => {
  if (!name) return null;
  const k = Object.keys(shots).find((p) => p.endsWith(`/${name}.jpg`));
  return k ? shots[k] : null;
};

const TOPICS: (ManualTopic | 'Todos')[] = ['Todos', 'Personal', 'Operación', 'Ventas', 'Comunicación'];

const ManualViewer = ({ manual, onBack }: { manual: Manual; onBack: () => void }) => {
  const [i, setI] = useState(0);
  const step = manual.pasos[i];
  const img = shotUrl(step.captura ?? manual.pasos.slice(0, i).reverse().find((p) => p.captura)?.captura);
  return (
    <div className="space-y-4">
      <Button className="admin-touch rounded-lg" variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="h-4 w-4 mr-1" />Biblioteca</Button>
      <div>
        <h2 className="text-xl font-bold text-foreground">{manual.titulo}</h2>
        <p className="text-sm text-muted-foreground">{manual.resumen}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-[200px_1fr]">
        <ol className="flex md:flex-col gap-1 overflow-x-auto">
          {manual.pasos.map((p, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => setI(idx)}
                className={`w-full text-left rounded-lg px-3 py-2 text-sm whitespace-nowrap md:whitespace-normal transition-colors ${idx === i ? 'bg-primary/10 text-primary font-semibold' : 'text-muted-foreground hover:bg-accent'}`}
              >
                {idx + 1}. {p.titulo}
              </button>
            </li>
          ))}
        </ol>
        <Card className="rounded-xl shadow-elev-sm">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold">{i + 1}</span>
              <h3 className="text-lg font-semibold text-foreground">{step.titulo}</h3>
            </div>
            <p className="text-base leading-relaxed text-foreground">{step.texto}</p>
            {img && <img src={img} alt={step.titulo} loading="lazy" className="w-full rounded-lg border border-border" />}
            {step.tip && (
              <div className="flex gap-2 rounded-lg bg-primary/10 p-3 text-sm text-foreground"><Lightbulb className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span><b>Tip:</b> {step.tip}</span></div>
            )}
            {step.importante && (
              <div className="flex gap-2 rounded-lg bg-warm/10 p-3 text-sm text-foreground"><AlertTriangle className="h-4 w-4 text-warm shrink-0 mt-0.5" /><span><b>Importante:</b> {step.importante}</span></div>
            )}
            <div className="flex justify-between pt-2">
              <Button className="admin-touch rounded-lg" variant="outline" disabled={i === 0} onClick={() => setI(i - 1)}><ChevronLeft className="h-4 w-4 mr-1" />Anterior</Button>
              {i < manual.pasos.length - 1
                ? <Button className="admin-touch rounded-lg" onClick={() => setI(i + 1)}>Siguiente<ChevronRight className="h-4 w-4 ml-1" /></Button>
                : <Button className="admin-touch rounded-lg" onClick={onBack}>Terminar</Button>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

const Academia = () => {
  const { isAdmin, isHR, employeeId } = useAuth();
  const staff = isAdmin || isHR;
  const [perms, setPerms] = useState<EmployeePermissions | null>(null);
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>('Todos');
  const [open, setOpen] = useState<Manual | null>(null);

  useEffect(() => {
    if (staff || !employeeId) return;
    supabase.from('employees')
      .select('es_lider_sucursal, puede_pedir_insumos, puede_comprar_insumos, puede_cargar_compras, puede_generar_cotizaciones, puede_ver_proveedores')
      .eq('id', employeeId).maybeSingle()
      .then(({ data }) => setPerms((data as EmployeePermissions) ?? {}));
  }, [staff, employeeId]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return visibleManuals(MANUALS, perms, staff, isAdmin).filter((m) =>
      (topic === 'Todos' || m.tema === topic) &&
      (!term || `${m.titulo} ${m.resumen}`.toLowerCase().includes(term)));
  }, [perms, staff, isAdmin, q, topic]);

  if (open) return <ManualViewer manual={open} onBack={() => setOpen(null)} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <GraduationCap className="h-7 w-7 text-primary" />
        <div>
          <h2 className="text-xl font-bold text-foreground">Academia</h2>
          <p className="text-sm text-muted-foreground">Guías paso a paso de cada función{staff ? ' (ves todas como administrador)' : ' que tienes habilitada'}.</p>
        </div>
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar manual..." className="pl-9 admin-field" />
      </div>
      <div className="flex flex-wrap gap-2">
        {TOPICS.map((t) => (
          <Button className="admin-touch rounded-lg" key={t} size="sm" variant={topic === t ? 'default' : 'outline'} onClick={() => setTopic(t)}>{t}</Button>
        ))}
      </div>
      {!staff && perms === null ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay manuales para esta búsqueda.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((m) => {
            const cover = shotUrl(m.pasos.find((p) => p.captura)?.captura);
            return (
              <button key={m.id} type="button" onClick={() => setOpen(m)} className="text-left rounded-xl border border-border bg-card overflow-hidden hover:border-primary transition-colors">
                {cover && <img src={cover} alt="" loading="lazy" className="h-32 w-full object-cover object-top border-b border-border" />}
                <div className="p-4 space-y-2">
                  <div className="flex gap-1.5 flex-wrap">
                    <Badge variant="secondary">{m.tema}</Badge>
                    {m.audience !== 'all' && <Badge variant="outline">{AUDIENCE_LABEL[m.audience]}</Badge>}
                  </div>
                  <p className="font-semibold text-foreground">{m.titulo}</p>
                  <p className="text-sm text-muted-foreground">{m.resumen}</p>
                  <p className="text-xs text-muted-foreground">{m.pasos.length} pasos</p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Academia;
