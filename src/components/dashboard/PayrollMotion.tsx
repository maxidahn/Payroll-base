import { useEffect, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import { CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export function AnimatedPayrollAmount({ value, loading = false }: { value: number; loading?: boolean }) {
  const reduced = useReducedMotion();
  const amount = useMotionValue(0);
  const [display, setDisplay] = useState(reduced ? value : 0);
  useEffect(() => amount.on('change', latest => setDisplay(Math.round(latest))), [amount]);
  useEffect(() => {
    if (loading) return;
    if (reduced) { amount.set(value); setDisplay(value); return; }
    const controls = animate(amount, value, { duration: 0.7, ease: 'easeOut' });
    return () => controls.stop();
  }, [amount, value, loading, reduced]);
  return <span data-payroll-amount={value} className="tabular-nums">${display.toLocaleString('es-MX', { maximumFractionDigits: 0 })}</span>;
}

/** Row total: rests on the exact amount and counts briefly only when it changes (never on mount). */
export function AnimatedRowAmount({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const amount = useMotionValue(value);
  const [display, setDisplay] = useState(value);
  useEffect(() => {
    if (reduced || amount.get() === value) { amount.set(value); setDisplay(value); return; }
    const controls = animate(amount, value, {
      duration: 0.35, ease: 'easeOut',
      onUpdate: latest => setDisplay(Math.round(latest)),
      onComplete: () => setDisplay(value),
    });
    return () => controls.stop();
  }, [amount, value, reduced]);
  return <span data-row-amount={value} className="tabular-nums">${display.toLocaleString('es-MX')}</span>;
}

export function PayrollProgress({ percent, label, className }: { percent: number; label: string; className?: string }) {
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percent));
  return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={clamped} className={cn('h-2 overflow-hidden rounded-full bg-muted', className)}>
    <motion.div className="h-full origin-left rounded-full bg-primary" initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: clamped / 100 }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 110, damping: 24 }} />
  </div>;
}

export function PaidMark() {
  const reduced = useReducedMotion();
  return <motion.span className="inline-flex items-center gap-1 text-xs font-semibold text-primary" initial={reduced ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={reduced ? { duration: 0 } : { duration: 0.2 }}><CheckCircle className="h-4 w-4" />Pagado</motion.span>;
}