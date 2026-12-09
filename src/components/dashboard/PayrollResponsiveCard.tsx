import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { AnimatedRowAmount, PaidMark } from './PayrollMotion';

/**
 * Mobile payment row: the summary is the single place for name, position, total and the pay button.
 * The legacy breakdown stays mounted as children (desktop card view renders it untouched).
 */
export function PayrollResponsiveCard({ name, position, amount, paid, paymentButton, children }: {
  name: string; position: string; amount: number; paid: boolean; paymentButton: ReactNode; children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  return <Card data-payroll-row className="overflow-hidden rounded-lg lg:shadow-elev-sm lg:flex lg:flex-col">
    <div className="flex items-center gap-2 p-3 lg:hidden">
      <button
        type="button"
        data-payroll-toggle
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded(value => !value)}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronDown aria-hidden="true" className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none', expanded && 'rotate-180')} />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-bold leading-snug text-foreground">{name}</span>
          <span className="mt-0.5 block break-words text-xs text-muted-foreground">{position}</span>
        </span>
        <span className="shrink-0 whitespace-nowrap text-lg font-bold text-foreground"><AnimatedRowAmount value={amount} /></span>
      </button>
      <div className="shrink-0">{paid ? <PaidMark /> : paymentButton}</div>
    </div>
    <div
      id={panelId}
      data-payroll-breakdown
      className={cn(
        'grid transition-[grid-template-rows,visibility] duration-200 ease-out motion-reduce:transition-none lg:visible lg:contents',
        expanded ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]',
      )}
    >
      <div className="min-h-0 overflow-hidden lg:contents">{children}</div>
    </div>
  </Card>;
}
