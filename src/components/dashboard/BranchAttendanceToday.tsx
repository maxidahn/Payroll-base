import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { todayMx } from '@/lib/leaderChecklist';
import { Button } from '@/components/ui/button';
import { PayrollProgress } from './PayrollMotion';

type Row = {
  sucursal: string;
  esperados: number;
  presentes: number;
  retardos: number;
  faltas: number;
  vacaciones: number;
  retardosNombres: string[];
  faltasNombres: string[];
  vacacionesNombres: string[];
};

/** true cuando el aparato se maneja con mouse (se puede pasar el cursor por encima). */
function useCanHover() {
  const [canHover, setCanHover] = useState(true);
  useEffect(() => {
    const mql = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setCanHover(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);
  return canHover;
}

function NombreLista({ label, names }: { label: string; names: string[] }) {
  return (
    <div className="max-w-[220px] space-y-1">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label} · {names.length}
      </p>
      <ul className="space-y-0.5 text-[13px] leading-tight text-foreground">
        {names.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}

/** Celda con un número. Al pasar el cursor (o tocar el signo de pregunta) dice quiénes son. */
function HintCell({
  count,
  names,
  label,
  tone = false,
  canHover,
}: {
  count: number;
  names: string[];
  label: string;
  tone?: boolean;
  canHover: boolean;
}) {
  const numCls = tone && count ? 'font-semibold text-destructive' : '';

  if (!count || names.length === 0) {
    return (
      <td className="text-center">
        <span className={numCls}>{count}</span>
      </td>
    );
  }

  const trigger = (
    <Button variant="ghost"
      type="button"
      aria-label={`${label}: ${names.join(', ')}`}
      className="inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg px-1 text-xs lg:h-8 lg:min-h-8"
    >
      <span className={numCls}>{count}</span>
      {!canHover && (
        <span
          aria-hidden
          className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-muted-foreground/40 text-[10px] font-bold leading-none text-muted-foreground"
        >
          ?
        </span>
      )}
    </Button>
  );

  return (
    <td className="text-center">
      {canHover ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="top" className="p-2.5">
            <NombreLista label={label} names={names} />
          </TooltipContent>
        </Tooltip>
      ) : (
        <Popover>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent side="top" align="center" className="w-auto max-w-[260px] p-2.5 rounded-xl shadow-elev-lg">
            <NombreLista label={label} names={names} />
          </PopoverContent>
        </Popover>
      )}
    </td>
  );
}

export default function BranchAttendanceToday() {
  const canHover = useCanHover();

  const today = todayMx();
  const { data: rows = null } = useQuery({
    ...SCREEN_QUERY, queryKey: ['admin', 'dashboard', 'branch-attendance', today],
    queryFn: async (): Promise<Row[]> => {
    const [emp, att, vac] = await Promise.all([
      supabase.from('employees').select('id, sucursal, nombre, apellido').eq('activo', true).eq('asistencia_requerida', true).lte('fecha_ingreso', today),
      supabase.from('attendance_records').select('employee_id, type, is_late')
        .gte('recorded_at', `${today}T00:00:00-06:00`).lte('recorded_at', `${today}T23:59:59-06:00`),
      supabase.from('vacations').select('employee_id').eq('estado', 'aprobado').lte('fecha_inicio', today).gte('fecha_fin', today),
    ]);
    {
      const vacs = new Set((vac.data || []).map((v) => v.employee_id));
      const recs = att.data || [];
      const map = new Map<string, Row>();
      (emp.data || []).forEach((e) => {
        const full = `${e.nombre || ''} ${e.apellido || ''}`.trim() || 'Sin nombre';
        const r = map.get(e.sucursal) || {
          sucursal: e.sucursal, esperados: 0, presentes: 0, retardos: 0, faltas: 0, vacaciones: 0,
          retardosNombres: [], faltasNombres: [], vacacionesNombres: [],
        };
        const mine = recs.filter((a) => a.employee_id === e.id);
        if (vacs.has(e.id)) {
          r.vacaciones++;
          r.vacacionesNombres.push(full);
        } else {
          r.esperados++;
          const ent = mine.find((a) => a.type === 'entrada');
          if (ent) {
            r.presentes++;
            if (ent.is_late) {
              r.retardos++;
              r.retardosNombres.push(full);
            }
          } else if (mine.some((a) => a.type === 'ausencia')) {
            r.faltas++;
            r.faltasNombres.push(full);
          }
        }
        map.set(e.sucursal, r);
      });
      return [...map.values()].sort((a, b) => a.sucursal.localeCompare(b.sucursal));
    }
    },
  });

  return (
    <Card className="h-full rounded-lg shadow-elev-sm">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          Asistencia de hoy por sucursal
          <Link to="/attendance" className="flex min-h-11 items-center text-xs font-normal text-primary">Ver detalle</Link>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows === null ? <div className="h-24 animate-pulse rounded-lg bg-muted" /> : (
          <TooltipProvider delayDuration={150}>
            <div className="space-y-4">
              {rows.map(row => <div key={row.sucursal} className="space-y-2"><div className="flex items-center justify-between gap-2 text-sm"><span className="font-medium">{row.sucursal}</span><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{row.presentes} de {row.esperados} presentes</span></div><PayrollProgress percent={row.esperados ? row.presentes / row.esperados * 100 : 0} label={`Presentes en ${row.sucursal}`} /></div>)}
              <table className="w-full table-fixed text-xs">
                <thead className="text-[10px] text-muted-foreground">
                  <tr><th className="py-1 text-left font-medium">Sucursal</th><th className="font-medium">Llegaron</th><th className="font-medium">Retardos</th><th className="font-medium">Faltas</th><th className="font-medium">Vacaciones</th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.sucursal} className="border-t">
                      <td className="break-words py-2 font-medium">{r.sucursal}</td>
                      <td className="text-center">{r.presentes}/{r.esperados}</td>
                      <HintCell count={r.retardos} names={r.retardosNombres} label="Retardos" tone canHover={canHover} />
                      <HintCell count={r.faltas} names={r.faltasNombres} label="Faltas" tone canHover={canHover} />
                      <HintCell count={r.vacaciones} names={r.vacacionesNombres} label="Vacaciones" canHover={canHover} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TooltipProvider>
        )}
      </CardContent>
    </Card>
  );
}
