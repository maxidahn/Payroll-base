import { useQuery } from '@tanstack/react-query';
import { Landmark } from 'lucide-react';
import { fetchEmployerContributions, employerContributionsKey } from '@/lib/employerContributions';

const money = (n: number) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Bloque informativo del recibo de la segunda quincena: pagos de la empresa, no modifican el total a pagar. */
export function EmployerContributionsBlock({ periodo, employeeId, enabled = true }: { periodo: string; employeeId: string; enabled?: boolean }) {
  const isQ2 = !!periodo?.endsWith('Q2');
  const { data } = useQuery({
    queryKey: employerContributionsKey(periodo),
    queryFn: () => fetchEmployerContributions(periodo),
    enabled: enabled && isQ2 && !!employeeId,
    staleTime: 60_000,
  });
  const groups = data?.[employeeId];
  if (!groups?.length) return null;
  const total = groups.reduce((a, g) => a + g.total, 0);
  return (
    <section aria-label="Aportaciones patronales" className="rounded-lg border border-border bg-muted/30 p-3">
      <div className="flex items-center gap-1.5">
        <Landmark className="h-3.5 w-3.5 text-muted-foreground" />
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Aportaciones patronales</p>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">Pagadas por la empresa. No modifican el total a pagar.</p>
      <dl className="mt-2 divide-y divide-border text-xs sm:text-sm">
        {groups.map(g => (
          <div key={g.institucion} className="py-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="font-medium text-foreground">{g.label}</dt>
              <dd className="shrink-0 font-medium tabular-nums text-foreground">{money(g.total)}</dd>
            </div>
            {g.lines.map(l => (
              <div key={l.concepto} className="flex items-baseline justify-between gap-3 pl-3 text-[11px] text-muted-foreground sm:text-xs">
                <span className="min-w-0 break-words">{l.concepto}</span>
                <span className="shrink-0 tabular-nums">{money(l.monto)}</span>
              </div>
            ))}
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 pt-2">
          <dt className="font-semibold text-foreground">Total aportado por la empresa</dt>
          <dd className="shrink-0 font-semibold tabular-nums text-foreground">{money(total)}</dd>
        </div>
      </dl>
    </section>
  );
}
