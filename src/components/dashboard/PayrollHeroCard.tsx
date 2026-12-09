import { ArrowRight, Banknote } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PeriodCardLoading } from './PeriodCardLoading';
import { AnimatedPayrollAmount, PayrollProgress } from './PayrollMotion';

interface PayrollHeroCardProps {
  loading?: boolean;
  currentPayroll: number;
  paidCount: number;
  totalCount: number;
  activeEmployees: number;
  pendingPayments: number;
  daysToNextPayroll: number;
  period?: string;
}

const PayrollHeroCard = ({ loading = false, currentPayroll, paidCount, totalCount, pendingPayments, period }: PayrollHeroCardProps) => {
  const paymentProgress = totalCount > 0 ? (paidCount / totalCount) * 100 : 0;
  return <PeriodCardLoading loading={loading} label="Cargando nómina…">
    <section className="h-full rounded-lg border border-border bg-primary/[0.04] p-5 lg:p-6" aria-label="Por pagar esta quincena">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Banknote className="h-5 w-5 text-primary" />Por pagar esta quincena</h2>
      <p className="my-5 break-words text-4xl font-extrabold text-foreground lg:text-5xl"><AnimatedPayrollAmount value={currentPayroll} loading={loading} /></p>
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{paidCount} de {totalCount} empleados pagados</span><span className="font-semibold tabular-nums text-primary">{paymentProgress.toFixed(0)}%</span>
      </div>
      <PayrollProgress percent={paymentProgress} label="Empleados pagados" />
      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-sm text-muted-foreground">{pendingPayments ? `${pendingPayments} empleados por pagar` : 'Quincena pagada por completo'}</p>
        <Button asChild className="h-11 w-full lg:w-auto admin-touch"><Link to={`/payroll${period ? `?period=${encodeURIComponent(period)}` : ''}`}>Ir a pagar<ArrowRight /></Link></Button>
      </div>
    </section>
  </PeriodCardLoading>;
};
export default PayrollHeroCard;
