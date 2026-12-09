import { Building2, ChevronRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { motion } from 'framer-motion';
import { PeriodCardLoading } from './PeriodCardLoading';

interface PayrollBySucursal {
  sucursal: string;
  iniciales: string;
  total: number;
  count: number;
}

interface BranchPayrollListProps {
  loading?: boolean;
  data: PayrollBySucursal[];
  onBranchClick: (sucursal: string) => void;
}

const formatCurrency = (n: number) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const BranchPayrollList = ({ loading = false, data, onBranchClick }: BranchPayrollListProps) => {
  if (data.length === 0 && !loading) return null;

  const maxTotal = Math.max(...data.map(s => s.total));

  return (
    <PeriodCardLoading loading={loading} label="Cargando sucursales…">
    <div className={`space-y-3 ${data.length === 0 ? 'min-h-32' : ''}`}>
      <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Nómina por Sucursal</h2>
      <div className="space-y-2">
        {data.map((item, index) => {
          const pct = (item.total / maxTotal) * 100;
          return (
            <motion.div
              key={item.iniciales}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + index * 0.08, duration: 0.35 }}
            >
              <Card
                className="border-border/50 hover:shadow-elev-sm hover:border-primary/20 transition-all cursor-pointer rounded-xl"
                onClick={() => onBranchClick(item.sucursal)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onBranchClick(item.sucursal)}
              >
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                        {item.iniciales.slice(0, 2)}
                      </div>
                      <div>
                        <span className="text-sm font-semibold">{item.sucursal}</span>
                        <p className="text-[11px] text-muted-foreground">{item.count} empleado{item.count !== 1 ? 's' : ''}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{formatCurrency(item.total)}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </div>
                  <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-primary to-[hsl(var(--gradient-end))]"
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.8, delay: 0.3 + index * 0.1 }}
                    />
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>
    </div>
    </PeriodCardLoading>
  );
};

export default BranchPayrollList;
