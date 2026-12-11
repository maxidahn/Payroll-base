import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { EmployerContributionsBlock } from '@/components/employer-payments/EmployerContributionsBlock';
import { CircleCheck, TrendingUp, TrendingDown, HandCoins, Gift } from 'lucide-react';

interface PayrollDetailDialogProps {
  payroll: any | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const fmt = (n: number) => `$${Number(n || 0).toLocaleString('es-MX')}`;

export function PayrollDetailDialog({ payroll, open, onOpenChange }: PayrollDetailDialogProps) {
  const [bonuses, setBonuses] = useState<any[]>([]);
  const [deductions, setDeductions] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !payroll) return;
    const load = async () => {
      setLoading(true);
      try {
        const { fecha_inicio, fecha_fin, employee_id, id } = payroll;
        const [bonRes, dedRes, advRes] = await Promise.all([
          supabase.from('bonuses').select('concepto, monto, fecha, payroll_id')
            .eq('employee_id', employee_id)
            .gte('fecha', fecha_inicio).lte('fecha', fecha_fin)
            .order('fecha'),
          supabase.from('deductions').select('concepto, monto, fecha, payroll_id')
            .eq('employee_id', employee_id)
            .gte('fecha', fecha_inicio).lte('fecha', fecha_fin)
            .order('fecha'),
          supabase.from('advances').select('monto, fecha, motivo, payroll_id')
            .eq('employee_id', employee_id)
            .eq('payroll_id', id),
        ]);
        setBonuses(bonRes.data || []);
        setDeductions(dedRes.data || []);
        setAdvances(advRes.data || []);
      } catch (e) {
        console.error('Error loading payroll detail:', e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [open, payroll]);

  if (!payroll) return null;

  const emp = payroll.employees || {};
  // Bonos de puntualidad/productividad solo se pagan en la 2da quincena (Q2)
  const esQ1 = (payroll.periodo || '').endsWith('Q1');
  // Montos persistidos del período (respaldo: valor actual del empleado)
  const bonoPunt = payroll.bono_puntualidad_monto != null
    ? Number(payroll.bono_puntualidad_monto)
    : Number(emp.bono_puntualidad) || 0;
  const bonoProd = payroll.bono_productividad_monto != null
    ? Number(payroll.bono_productividad_monto)
    : Number(emp.bono_productividad) || 0;
  const puntPct = payroll.bono_puntualidad_excluido ? (payroll.bono_puntualidad_descuento_pct ?? 100) : 0;
  const prodPct = payroll.bono_productividad_excluido ? (payroll.bono_productividad_descuento_pct ?? 100) : 0;
  const puntPagado = payroll.bono_puntualidad_excluido ? Math.round(bonoPunt * (100 - puntPct) / 100) : bonoPunt;
  const prodPagado = payroll.bono_productividad_excluido ? Math.round(bonoProd * (100 - prodPct) / 100) : bonoProd;
  const aguinaldo = Number(payroll.aguinaldo) || 0;

  // Las novedades en `bonuses` son adicionales a puntualidad/productividad:
  // compensaciones, prima vacacional, bono ventas, etc.

  const Row = ({ label, amount, positive, muted, comment }: { label: string; amount: number; positive?: boolean; muted?: boolean; comment?: string }) => (
    <div className="flex items-start justify-between gap-2 py-1.5">
      <div className="min-w-0">
        <p className="text-xs sm:text-sm text-foreground break-words">{label}</p>
        {comment && <p className="text-[10px] text-muted-foreground">{comment}</p>}
      </div>
      <span className={`text-xs sm:text-sm font-medium shrink-0 ${
        muted ? 'text-muted-foreground line-through' : positive ? 'text-primary' : 'text-destructive'
      }`}>
        {positive ? '+' : '−'}{fmt(Math.abs(amount))}
      </span>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle className="text-base sm:text-lg">
            {emp.nombre} {emp.apellido}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {payroll.periodo} · {new Date(payroll.fecha_inicio + 'T12:00:00').toLocaleDateString('es-MX')} — {new Date(payroll.fecha_fin + 'T12:00:00').toLocaleDateString('es-MX')}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="space-y-3">
            {/* Base */}
            <div className="rounded-lg bg-muted/40 p-3 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Quincena base</p>
                <p className="text-[10px] text-muted-foreground">{payroll.dias_trabajados} días trabajados</p>
              </div>
              <p className="font-semibold text-sm sm:text-base">{fmt(payroll.salario_quincenal_calculado)}</p>
            </div>

            {/* Bonos */}
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <TrendingUp className="h-3.5 w-3.5 text-primary" />
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bonos</p>
              </div>
              {!esQ1 && bonoPunt > 0 && (
                <Row
                  label="Bono de puntualidad"
                  amount={puntPagado}
                  positive
                  muted={puntPagado === 0}
                  comment={payroll.bono_puntualidad_excluido
                    ? (puntPagado === 0
                        ? `No pagado${payroll.bono_puntualidad_comentario ? ` — ${payroll.bono_puntualidad_comentario}` : ''}`
                        : `Pagado al ${100 - puntPct}%${payroll.bono_puntualidad_comentario ? ` — ${payroll.bono_puntualidad_comentario}` : ''}`)
                    : undefined}
                />
              )}
              {!esQ1 && bonoProd > 0 && (
                <Row
                  label="Bono de productividad"
                  amount={prodPagado}
                  positive
                  muted={prodPagado === 0}
                  comment={payroll.bono_productividad_excluido
                    ? (prodPagado === 0
                        ? `No pagado${payroll.bono_productividad_comentario ? ` — ${payroll.bono_productividad_comentario}` : ''}`
                        : `Pagado al ${100 - prodPct}%${payroll.bono_productividad_comentario ? ` — ${payroll.bono_productividad_comentario}` : ''}`)
                    : undefined}
                />
              )}
              {bonuses.map((b, i) => (
                <Row key={`b-${i}`} label={b.concepto} amount={Number(b.monto)} positive comment={new Date(b.fecha + 'T12:00:00').toLocaleDateString('es-MX')} />
              ))}
              {bonoPunt === 0 && bonoProd === 0 && bonuses.length === 0 && (
                <p className="text-xs text-muted-foreground py-1">Sin bonos en este período</p>
              )}
            </div>

            {/* Descuentos */}
            {deductions.length > 0 && (
              <div>
                <Separator className="my-1" />
                <div className="flex items-center gap-1.5 mb-1 mt-2">
                  <TrendingDown className="h-3.5 w-3.5 text-destructive" />
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Descuentos</p>
                </div>
                {deductions.map((d, i) => (
                  <Row key={`d-${i}`} label={d.concepto} amount={Number(d.monto)} comment={new Date(d.fecha + 'T12:00:00').toLocaleDateString('es-MX')} />
                ))}
              </div>
            )}

            {/* Adelantos */}
            {advances.length > 0 && (
              <div>
                <Separator className="my-1" />
                <div className="flex items-center gap-1.5 mb-1 mt-2">
                  <HandCoins className="h-3.5 w-3.5 text-destructive" />
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Adelantos aplicados</p>
                </div>
                {advances.map((a, i) => (
                  <Row key={`a-${i}`} label={a.motivo || 'Adelanto de sueldo'} amount={Number(a.monto)} comment={new Date(a.fecha + 'T12:00:00').toLocaleDateString('es-MX')} />
                ))}
              </div>
            )}

            {/* Aguinaldo */}
            {aguinaldo > 0 && (
              <div>
                <Separator className="my-1" />
                <div className="flex items-center gap-1.5 mb-1 mt-2">
                  <Gift className="h-3.5 w-3.5 text-primary" />
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Aguinaldo</p>
                </div>
                <Row label="Aguinaldo" amount={aguinaldo} positive />
              </div>
            )}

            <Separator />

            {/* Totales */}
            <div className="space-y-1 text-xs sm:text-sm">
              {(Number(payroll.bonos) > 0) && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Total bonos</span><span className="text-primary">+{fmt(payroll.bonos)}</span>
                </div>
              )}
              {(Number(payroll.descuentos) > 0) && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Total descuentos</span><span className="text-destructive">−{fmt(payroll.descuentos)}</span>
                </div>
              )}
              {(Number(payroll.adelantos) > 0) && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Total adelantos</span><span className="text-destructive">−{fmt(payroll.adelantos)}</span>
                </div>
              )}
              <div className="flex justify-between items-center pt-2 border-t border-border">
                <span className="font-semibold">Total pagado</span>
                <span className="text-lg font-bold text-primary">{fmt(payroll.total_pagar)}</span>
              </div>
            </div>

            <EmployerContributionsBlock periodo={payroll.periodo} employeeId={payroll.employee_id} enabled={open} />

            {payroll.forma_pago && (
              <div className="flex items-center gap-2 pt-1">
                <CircleCheck className="h-3.5 w-3.5 text-primary" />
                <p className="text-[10px] sm:text-xs text-muted-foreground">
                  Pagado el {payroll.fecha_pago ? new Date(payroll.fecha_pago + 'T12:00:00').toLocaleDateString('es-MX') : '—'} · <span className="capitalize">{payroll.forma_pago}</span>
                  {payroll.origen_pago ? ` · ${payroll.origen_pago}` : ''}
                </p>
              </div>
            )}
            {payroll.comentarios && (
              <Badge variant="outline" className="text-[10px] font-normal whitespace-normal text-left">
                {payroll.comentarios}
              </Badge>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
