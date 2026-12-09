import { createContext, useContext, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Shared pages can retain their employee-portal presentation outside Layout. */
export const AdminVisualContext = createContext(false);

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  belowTitle?: ReactNode;
  leading?: ReactNode;
  className?: string;
  legacy?: ReactNode;
}

export function PageHeader({ title, description, actions, belowTitle, leading, className, legacy }: PageHeaderProps) {
  const admin = useContext(AdminVisualContext);
  if (legacy && !admin) return <>{legacy}</>;
  return <header data-admin-page-header className={cn('flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between', className)}>
    <div className="min-w-0 flex-1">
      <div className="flex min-w-0 items-start gap-3">
        {leading && <div className="shrink-0">{leading}</div>}
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 break-words text-2xl font-bold tracking-tight text-foreground lg:text-3xl">{title}</h1>
          {description && <div data-page-description className="mt-1 text-sm text-muted-foreground">{description}</div>}
        </div>
      </div>
      {belowTitle && <div className="mt-3 min-w-0 space-y-3">{belowTitle}</div>}
    </div>
    {actions && <div data-page-actions className="flex w-full min-w-0 flex-wrap items-center gap-2 lg:w-auto lg:max-w-[55%] lg:justify-end">{actions}</div>}
  </header>;
}