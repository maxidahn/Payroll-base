import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Loader2, Users, Palmtree, ScanLine, ClipboardList } from 'lucide-react';

type Member = { id: string; nombre: string; apellido: string | null; puesto: string; avatar_url: string | null; asistencia_requerida: boolean };

const todayMx = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtTime = (ts: string) => new Date(ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Mexico_City' });
const fmtDateTime = (ts: string) => new Date(ts).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Mexico_City' });

const REQUEST_LABELS: Record<string, string> = {
  vacation: 'Vacaciones',
  justified_absence: 'Falta justificada',
  schedule_change: 'Cambio de horario',
  advance: 'Adelanto',
  branch_transfer: 'Cambio de sucursal',
};

const statusBadge = (s: string) => {
  const v = s.startsWith('aprob') ? 'default' : s.startsWith('rechaz') ? 'destructive' : 'secondary';
  const label = s.startsWith('aprob') ? 'Aprobada' : s.startsWith('rechaz') ? 'Rechazada' : 'Pendiente';
  return <Badge variant={v as any}>{label}</Badge>;
};

export default function PortalMiSucursal() {
  const [team, setTeam] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [vacations, setVacations] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [fecha, setFecha] = useState(todayMx());
  const [attLoading, setAttLoading] = useState(false);

  const byId = useMemo(() => Object.fromEntries(team.map((m) => [m.id, m])), [team]);
  const name = (id: string) => {
    const m = byId[id];
    return m ? `${m.nombre} ${m.apellido ?? ''}`.trim() : '—';
  };

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc('get_branch_team');
      const members = (data || []) as Member[];
      setTeam(members);
      const ids = members.map((m) => m.id);
      if (ids.length) {
        const since = new Date(Date.now() - 60 * 86400000).toISOString();
        const [v, r] = await Promise.all([
          supabase.from('vacations').select('id, employee_id, fecha_inicio, fecha_fin, dias, estado').in('employee_id', ids)
            .gte('fecha_fin', todayMx()).order('fecha_inicio'),
          supabase.from('employee_requests').select('id, employee_id, type, status, created_at, details').in('employee_id', ids)
            .gte('created_at', since).order('created_at', { ascending: false }).limit(100),
        ]);
        setVacations(v.data || []);
        setRequests(r.data || []);
      }
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    const ids = team.filter((m) => m.asistencia_requerida).map((m) => m.id);
    if (!ids.length) { setAttendance([]); return; }
    setAttLoading(true);
    supabase.from('attendance_records').select('id, employee_id, type, recorded_at, is_late, is_early_departure')
      .in('employee_id', ids)
      .gte('recorded_at', `${fecha}T00:00:00-06:00`).lte('recorded_at', `${fecha}T23:59:59-06:00`)
      .order('recorded_at')
      .then(({ data }) => { setAttendance(data || []); setAttLoading(false); });
  }, [team, fecha]);

  if (loading) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  if (!team.length) {
    return (
      <div className="py-20 text-center text-muted-foreground">
        <Users className="mx-auto mb-3 h-8 w-8" />
        No tienes acceso a esta sección.
      </div>
    );
  }

  const attByEmp = team.filter((m) => m.asistencia_requerida).map((m) => ({
    m, recs: attendance.filter((a) => a.employee_id === m.id),
  }));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Mi Sucursal</h1>
        <p className="text-sm text-muted-foreground">{team.length} personas activas en tu sucursal</p>
      </div>

      <Tabs defaultValue="vacaciones">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="vacaciones"><Palmtree className="mr-1 h-4 w-4" />Vacaciones</TabsTrigger>
          <TabsTrigger value="asistencias"><ScanLine className="mr-1 h-4 w-4" />Asistencias</TabsTrigger>
          <TabsTrigger value="solicitudes"><ClipboardList className="mr-1 h-4 w-4" />Solicitudes</TabsTrigger>
        </TabsList>

        <TabsContent value="vacaciones" className="space-y-2">
          {vacations.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Sin vacaciones próximas.</p>}
          {vacations.map((v) => {
            const enCurso = v.fecha_inicio <= todayMx() && v.estado.startsWith('aprob');
            return (
              <Card key={v.id}><CardContent className="flex items-center justify-between gap-2 p-4">
                <div>
                  <p className="font-medium">{name(v.employee_id)}</p>
                  <p className="text-sm text-muted-foreground">{fmtDate(v.fecha_inicio)} – {fmtDate(v.fecha_fin)} · {v.dias} días</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {statusBadge(v.estado)}
                  {enCurso && <Badge variant="outline">En curso</Badge>}
                </div>
              </CardContent></Card>
            );
          })}
        </TabsContent>

        <TabsContent value="asistencias" className="space-y-3">
          <Input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} className="w-auto" />
          {attLoading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : attByEmp.map(({ m, recs }) => {
            const entrada = recs.find((r) => r.type === 'entrada');
            const salida = [...recs].reverse().find((r) => r.type === 'salida');
            const ausencia = recs.some((r) => r.type === 'ausencia');
            return (
              <Card key={m.id}><CardContent className="flex items-center justify-between gap-2 p-4">
                <div>
                  <p className="font-medium">{m.nombre} {m.apellido}</p>
                  <p className="text-sm text-muted-foreground">
                    {ausencia ? 'Falta' : `Entrada: ${entrada ? fmtTime(entrada.recorded_at) : '—'} · Salida: ${salida ? fmtTime(salida.recorded_at) : '—'}`}
                  </p>
                </div>
                <div className="flex flex-wrap justify-end gap-1">
                  {ausencia && <Badge variant="destructive">Falta</Badge>}
                  {entrada?.is_late && <Badge variant="secondary">Retardo</Badge>}
                  {salida?.is_early_departure && <Badge variant="secondary">Salida temprana</Badge>}
                  {!ausencia && !entrada && <Badge variant="outline">Sin registro</Badge>}
                </div>
              </CardContent></Card>
            );
          })}
        </TabsContent>

        <TabsContent value="solicitudes" className="space-y-2">
          {requests.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Sin solicitudes en los últimos 60 días.</p>}
          {requests.map((r) => (
            <Card key={r.id}><CardContent className="flex items-center justify-between gap-2 p-4">
              <div>
                <p className="font-medium">{name(r.employee_id)}</p>
                <p className="text-sm text-muted-foreground">{REQUEST_LABELS[r.type] ?? r.type} · {fmtDateTime(r.created_at)}</p>
              </div>
              {statusBadge(r.status)}
            </CardContent></Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
