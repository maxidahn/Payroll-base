import { nombreEmpresa } from '@/lib/empresa';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Users, ListChecks, CalendarDays, ChevronRight } from 'lucide-react';
import { Frecuencia, periodStart, todayMx } from '@/lib/leaderChecklist';

type Member = { id: string; nombre: string; apellido: string | null; asistencia_requerida: boolean };
type Upcoming = { fecha: string; texto: string };

const DAY_MS = 86400000;
const addDays = (day: string, n: number) => new Date(new Date(`${day}T12:00:00Z`).getTime() + n * DAY_MS).toISOString().slice(0, 10);
const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });

export default function LeaderBranchSummary() {
  const { employeeId } = useAuth();
  const today = todayMx();
  const [team, setTeam] = useState<Member[]>([]);
  const [status, setStatus] = useState({ presentes: 0, retardos: 0, faltas: 0, sinRegistro: [] as string[], vacaciones: [] as string[] });
  const [checklist, setChecklist] = useState({ done: 0, total: 0 });
  const [upcoming, setUpcoming] = useState<Upcoming[]>([]);

  useEffect(() => {
    if (!employeeId) return;
    (async () => {
      const [{ data: t }, { data: dates }] = await Promise.all([
        supabase.rpc('get_branch_team'),
        supabase.rpc('get_branch_team_dates'),
      ]);
      const members = (t || []) as Member[];
      setTeam(members);
      const name = (id: string) => { const m = members.find((x) => x.id === id); return m ? `${m.nombre} ${m.apellido ?? ''}`.trim() : ''; };
      const ids = members.map((m) => m.id);
      const in7 = addDays(today, 7);

      const [att, vac, items, checks] = await Promise.all([
        ids.length ? supabase.from('attendance_records').select('employee_id, type, is_late').in('employee_id', ids)
          .gte('recorded_at', `${today}T00:00:00-06:00`).lte('recorded_at', `${today}T23:59:59-06:00`) : Promise.resolve({ data: [] }),
        ids.length ? supabase.from('vacations').select('employee_id, fecha_inicio, fecha_fin').in('employee_id', ids)
          .eq('estado', 'aprobado').lte('fecha_inicio', in7).gte('fecha_fin', today) : Promise.resolve({ data: [] }),
        supabase.from('leader_checklist_items').select('id, frecuencia').eq('activo', true),
        supabase.from('leader_checklist_checks').select('item_id, periodo_inicio').eq('employee_id', employeeId).gte('periodo_inicio', addDays(today, -31)),
      ]);

      const recs = (att.data || []) as any[];
      const vacs = (vac.data || []) as any[];
      const onVac = new Set(vacs.filter((v) => v.fecha_inicio <= today).map((v) => v.employee_id));
      const required = members.filter((m) => m.asistencia_requerida);
      const entradas = new Set(recs.filter((r) => r.type === 'entrada').map((r) => r.employee_id));
      const faltas = new Set(recs.filter((r) => r.type === 'ausencia').map((r) => r.employee_id));
      setStatus({
        presentes: entradas.size,
        retardos: recs.filter((r) => r.type === 'entrada' && r.is_late).length,
        faltas: faltas.size,
        sinRegistro: required.filter((m) => !entradas.has(m.id) && !faltas.has(m.id) && !onVac.has(m.id)).map((m) => name(m.id)),
        vacaciones: [...onVac].map(name),
      });

      const its = (items.data || []) as { id: string; frecuencia: Frecuencia }[];
      const chs = (checks.data || []) as any[];
      setChecklist({
        total: its.length,
        done: its.filter((it) => chs.some((c) => c.item_id === it.id && c.periodo_inicio === periodStart(it.frecuencia, today))).length,
      });

      const list: Upcoming[] = [];
      vacs.filter((v) => v.fecha_inicio > today).forEach((v) => list.push({ fecha: v.fecha_inicio, texto: `${name(v.employee_id)} inicia vacaciones` }));
      for (let i = 0; i <= 7; i++) {
        const d = addDays(today, i);
        ((dates || []) as any[]).forEach((e) => {
          if (e.cumple_mes_dia === d.slice(5)) list.push({ fecha: d, texto: `Cumpleaños de ${name(e.id)}` });
          if (e.fecha_ingreso && e.fecha_ingreso.slice(5) === d.slice(5) && e.fecha_ingreso.slice(0, 4) < d.slice(0, 4)) {
            const años = Number(d.slice(0, 4)) - Number(e.fecha_ingreso.slice(0, 4));
            list.push({ fecha: d, texto: `${name(e.id)} cumple ${años} año${años > 1 ? 's' : ''} en ${nombreEmpresa()}` });
          }
        });
      }
      setUpcoming(list.sort((a, b) => a.fecha.localeCompare(b.fecha)));
    })();
  }, [employeeId, today]);

  if (!team.length) return null;

  return (
    <div className="space-y-4">
      <Card className="h-full rounded-3xl">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center justify-between text-base">
            <span className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" />Mi equipo hoy</span>
            <Link to="/portal/mi-sucursal" className="flex items-center text-xs font-normal text-primary">Ver todo<ChevronRight className="h-3 w-3" /></Link>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-4 gap-2 text-center">
            {[['Presentes', status.presentes], ['Retardos', status.retardos], ['Faltas', status.faltas], ['Vacaciones', status.vacaciones.length]].map(([l, v]) => (
              <div key={l as string} className="rounded-lg bg-muted/50 p-2">
                <p className="text-xl font-bold">{v}</p>
                <p className="text-[11px] text-muted-foreground">{l}</p>
              </div>
            ))}
          </div>
          {status.sinRegistro.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Sin registro todavía</p>
              <div className="flex flex-wrap gap-1">{status.sinRegistro.map((n) => <Badge key={n} variant="outline">{n}</Badge>)}</div>
            </div>
          )}
          {status.vacaciones.length > 0 && (
            <p className="text-xs text-muted-foreground">De vacaciones: {status.vacaciones.join(', ')}</p>
          )}
        </CardContent>
      </Card>

      <Link to="/portal/checklist" className="block">
        <Card className="h-full rounded-3xl transition-colors hover:bg-muted/30">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold"><ListChecks className="h-5 w-5 text-primary" />Mi checklist</span>
              <span className="text-sm text-muted-foreground">{checklist.done} de {checklist.total}</span>
            </div>
            {checklist.total > 0 && <Progress value={(checklist.done / checklist.total) * 100} />}
            {checklist.total > checklist.done && <p className="text-xs text-muted-foreground">Te faltan {checklist.total - checklist.done} tareas</p>}
          </CardContent>
        </Card>
      </Link>

      <Card className="h-full rounded-3xl">
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><CalendarDays className="h-5 w-5 text-primary" />Próximos 7 días</CardTitle></CardHeader>
        <CardContent className="space-y-1.5">
          {upcoming.length === 0 && <p className="text-sm text-muted-foreground">Nada programado.</p>}
          {upcoming.map((u, i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-sm">
              <span>{u.texto}</span>
              <span className="shrink-0 text-xs capitalize text-muted-foreground">{u.fecha === today ? 'Hoy' : fmt(u.fecha)}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
