import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function StatusIndicator({ children, tone = 'muted' }: {
  children: ReactNode; tone?: 'primary' | 'warm' | 'destructive' | 'muted';
}) {
  return <span data-admin-status className={cn('inline-flex items-center gap-1.5 text-xs font-medium', {
    primary: 'text-primary', warm: 'text-warm', destructive: 'text-destructive', muted: 'text-muted-foreground',
  }[tone])}><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />{children}</span>;
}