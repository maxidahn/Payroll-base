import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export function EmptyState({ icon: Icon, title, text, action, className }: {
  icon: LucideIcon; title?: ReactNode; text?: ReactNode; action?: ReactNode; className?: string;
}) {
  return <div className={cn('flex min-w-0 flex-col items-center px-5 py-12 text-center', className)}>
    <Icon aria-hidden="true" className="mb-4 h-10 w-10 text-muted-foreground" />
    {title && <h2 className="text-base font-semibold text-foreground">{title}</h2>}
    {text && <div className="mt-2 max-w-md text-sm text-muted-foreground">{text}</div>}
    {action && <div className="mt-4 flex max-w-full flex-wrap justify-center gap-2">{action}</div>}
  </div>;
}