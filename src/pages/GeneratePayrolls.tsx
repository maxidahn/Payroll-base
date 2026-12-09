import { PageHeader } from '@/components/admin/PageHeader';
import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Calendar, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { ProcessingOverlay } from '@/components/ui/processing-overlay';

const GeneratePayrolls = () => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  // Solo para mostrar el período estimado: quincena en curso (hora de México) y seis meses después
  const mx = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' }));
  const periodStart = new Date(mx.getFullYear(), mx.getMonth(), mx.getDate() <= 15 ? 1 : 16, 12);
  const periodEnd = new Date(periodStart.getFullYear(), periodStart.getMonth() + 6, periodStart.getDate(), 12);
  periodEnd.setDate(periodEnd.getDate() - 1);
  const fmt = (d: Date) => d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });

  const generatePayrolls = async () => {
    setLoading(true);
    setResult(null);

    try {
      const currentYear = new Date().getFullYear();
      const { data, error } = await supabase.functions.invoke('generate-payrolls', {
        body: { targetYear: currentYear }
      });

      if (error) throw error;

      setResult(data);
      toast.success('Nóminas generadas exitosamente');
    } catch (error: any) {
      console.error('Error generating payrolls:', error);
      toast.error('Error al generar las nóminas');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <ProcessingOverlay open={loading} title="Generando nóminas..." description="Estamos creando las quincenas faltantes. Puede tardar un momento." />
      <PageHeader title={<>Generar Nóminas</>} description={<>Genera todas las nóminas faltantes para los próximos 6 meses (12 quincenas)
        </>} />

      <section className="mx-auto max-w-2xl space-y-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-elev-sm">
          <p className="text-sm text-muted-foreground">Crea las quincenas faltantes de los empleados activos, sin duplicar las que ya existen.</p>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-muted/50 p-3"><dt className="text-xs text-muted-foreground">Desde</dt><dd className="font-semibold tabular-nums">{fmt(periodStart)}</dd></div>
            <div className="rounded-lg bg-muted/50 p-3"><dt className="text-xs text-muted-foreground">Hasta</dt><dd className="font-semibold tabular-nums">{fmt(periodEnd)}</dd></div>
            <div className="col-span-2 rounded-lg bg-muted/50 p-3"><dt className="text-xs text-muted-foreground">Alcance</dt><dd className="font-semibold tabular-nums">6 meses · 12 quincenas</dd></div>
          </dl>
          <Button onClick={generatePayrolls} disabled={loading} className="mt-5 h-11 w-full rounded-lg lg:w-auto">
            {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Generando...</> : <><Calendar className="mr-2 h-4 w-4" />Generar Todas las Nóminas</>}
          </Button>
        </div>

        {result && (
          <div className="rounded-xl border border-border bg-card p-5 shadow-elev-sm" role="status">
            <h3 className="mb-3 font-semibold">Resultado</h3>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[['Períodos totales', result.totalPeriods], ['Nóminas creadas', result.processed], ['Existentes (omitidas)', result.skipped], ['Empleados procesados', result.employees]].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-muted/50 p-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="text-lg font-semibold tabular-nums">{v}</dd></div>
              ))}
            </dl>
          </div>
        )}
      </section>
    </div>
  );
};

export default GeneratePayrolls;
