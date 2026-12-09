export function PageSkeleton({ rows = 8 }: { rows?: number }) {
  return <div role="status" aria-label="Cargando pantalla" className="min-w-0 space-y-6">
    <span className="sr-only">Cargando…</span>
    <div className="space-y-2"><div className="h-8 w-56 max-w-full rounded-lg bg-muted motion-safe:animate-pulse" /><div className="h-4 w-80 max-w-full rounded-lg bg-muted motion-safe:animate-pulse" /></div>
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm">
      <div className="h-12 border-b border-border bg-muted/40" />
      {Array.from({ length: rows }, (_, index) => <div key={index} className="flex min-h-16 items-center gap-4 border-b border-border p-4 last:border-0"><div className="h-8 w-8 shrink-0 rounded-full bg-muted motion-safe:animate-pulse" /><div className="h-4 w-1/2 rounded-lg bg-muted motion-safe:animate-pulse" /><div className="ml-auto h-4 w-16 rounded-lg bg-muted motion-safe:animate-pulse" /></div>)}
    </div>
  </div>;
}