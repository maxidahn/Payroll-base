import { useQuery } from '@tanstack/react-query';
import { useReducedMotion } from 'framer-motion';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { recentPayrollPeriods, payrollTrendPoints } from '@/lib/payrollPresentation';

const chartConfig = { total: { label: 'Nómina', color: 'hsl(var(--primary))' } };
const periodLabel = (period: string) => {
  const [, month, q] = period.split('-');
  return `${['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'][Number(month) - 1]} ${q}`;
};

export default function PayrollTrendCard({ period }: { period: string }) {
  const reduced = useReducedMotion();
  const periods = recentPayrollPeriods(period);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['admin-payroll-trend', period], enabled: periods.length === 6,
    queryFn: async () => {
      const rows: { periodo: string; total_pagar: number }[] = [];
      // Paginate the read so database response limits cannot truncate totals.
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from('payroll')
          .select('id, periodo, total_pagar, employees!inner(activo)')
          .in('periodo', periods).eq('employees.activo', true).order('id').range(offset, offset + 999);
        if (error) throw error;
        rows.push(...(data ?? []));
        if ((data?.length ?? 0) < 1000) break;
      }
      return payrollTrendPoints(periods, rows);
    },
  });
  return <Card className="h-full rounded-lg shadow-elev-sm">
    <CardHeader className="pb-2"><CardTitle className="text-base">Nómina por quincena</CardTitle></CardHeader>
    <CardContent>
      {isPending ? <div role="status" className="h-56 rounded-lg bg-muted motion-safe:animate-pulse"><span className="sr-only">Cargando nómina por quincena</span></div> : isError ? <div className="flex h-56 flex-col items-center justify-center gap-3 text-sm text-muted-foreground"><p>No se pudo cargar la gráfica</p><Button variant="outline" className="h-11 admin-touch" onClick={() => refetch()}>Reintentar</Button></div> : <>
        <ChartContainer config={chartConfig} className="h-56 w-full min-w-0 aspect-auto" aria-label="Total de nómina de las últimas seis quincenas">
          <AreaChart accessibilityLayer data={data} margin={{ left: -15, right: 8, top: 15, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="periodo" tickFormatter={periodLabel} tickLine={false} axisLine={false} minTickGap={8} tickMargin={8} />
            <YAxis tickFormatter={value => `$${Math.round(Number(value) / 1000)}k`} tickLine={false} axisLine={false} width={58} />
            <ChartTooltip content={<ChartTooltipContent labelFormatter={value => periodLabel(String(value))} formatter={value => <span className="font-semibold tabular-nums">${Number(value).toLocaleString('es-MX')}</span>} />} />
            <Area type="monotone" dataKey="total" stroke="var(--color-total)" fill="var(--color-total)" fillOpacity={0.08} strokeWidth={2} isAnimationActive={!reduced} animationDuration={900} />
          </AreaChart>
        </ChartContainer>
        <div className="sr-only">{data?.map(point => <p key={point.periodo}>{point.periodo}: ${point.total.toLocaleString('es-MX')}</p>)}</div>
      </>}
    </CardContent>
  </Card>;
}