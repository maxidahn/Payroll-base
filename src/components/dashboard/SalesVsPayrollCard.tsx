import { TrendingUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { PeriodCardLoading } from './PeriodCardLoading';

interface SalesVsPayrollCardProps {
  loading?: boolean;
  ventaMensualInput: string;
  onInputChange: (value: string) => void;
  onSave: () => void;
  saving: boolean;
  payrollPct: string | null;
  ventaMensual: string;
  totalNominaMensual: number;
}

const SalesVsPayrollCard = ({
  loading = false, ventaMensualInput, onInputChange, onSave, saving, payrollPct, ventaMensual, totalNominaMensual,
}: SalesVsPayrollCardProps) => {
  return (
    <PeriodCardLoading loading={loading} label="Cargando ventas…">
    <Card className="h-full rounded-xl border-border/50 shadow-elev-sm">
      <CardContent className="p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <TrendingUp className="h-4 w-4 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-bold">Nómina vs Ventas</h3>
            <p className="text-[11px] text-muted-foreground">Análisis mensual</p>
          </div>
        </div>

        <div className="flex gap-2">
          <Input
            type="text"
            placeholder="Venta total del mes"
            value={ventaMensualInput}
            onChange={(e) => {
              const v = e.target.value;
              if (/^\d*\.?\d{0,2}$/.test(v) || v === '') onInputChange(v);
            }}
            className="flex-1 h-10 rounded-lg admin-field"
          />
          <Button onClick={onSave} disabled={saving || !ventaMensualInput} className="h-10 rounded-lg px-5 shadow-elev-sm  admin-touch">
            {saving ? '...' : 'Guardar'}
          </Button>
        </div>

        {payrollPct && (
          <div className="grid grid-cols-3 gap-2">
            <div className="text-center p-2.5 rounded-xl bg-secondary">
              <p className="text-[10px] text-muted-foreground mb-0.5">Ventas</p>
              <p className="font-bold text-sm">${(parseFloat(ventaMensual) / 1000).toFixed(0)}k</p>
            </div>
            <div className="text-center p-2.5 rounded-xl bg-secondary">
              <p className="text-[10px] text-muted-foreground mb-0.5">Nómina</p>
              <p className="font-bold text-sm">${(totalNominaMensual / 1000).toFixed(0)}k</p>
            </div>
            <div className="text-center p-2.5 rounded-xl bg-primary/10">
              <p className="text-[10px] text-muted-foreground mb-0.5">Ratio</p>
              <p className={cn("font-extrabold text-xl", parseFloat(payrollPct) > 30 ? "text-destructive" : "text-primary")}>
                {payrollPct}%
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
    </PeriodCardLoading>
  );
};

export default SalesVsPayrollCard;
