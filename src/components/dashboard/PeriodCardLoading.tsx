import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';

export function PeriodCardLoading({ loading, label, children }: { loading: boolean; label: string; children: ReactNode }) {
  return (
    <div className="relative" aria-busy={loading}>
      <div className={loading ? 'invisible' : undefined} aria-hidden={loading || undefined}>{children}</div>
      {loading && (
        <div className="absolute inset-0 rounded-xl border border-border/70 bg-card flex items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          <span>{label}</span>
        </div>
      )}
    </div>
  );
}