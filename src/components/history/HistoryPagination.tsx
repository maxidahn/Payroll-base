import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HISTORY_PAGE_SIZE } from '@/lib/historyView';

export default function HistoryPagination({ page, count, onChange, loading = false }: {
  page: number; count: number; onChange: (page: number) => void; loading?: boolean;
}) {
  if (count === 0) return null;
  const pages = Math.max(1, Math.ceil(count / HISTORY_PAGE_SIZE));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <p className="text-xs text-muted-foreground">{page * HISTORY_PAGE_SIZE + 1}–{Math.min((page + 1) * HISTORY_PAGE_SIZE, count)} de {count} registros</p>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" className="h-8 w-8" title="Página anterior" aria-label="Página anterior" disabled={page === 0 || loading} onClick={() => onChange(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="text-xs tabular-nums">{page + 1} / {pages}</span>
        <Button variant="outline" size="icon" className="h-8 w-8" title="Página siguiente" aria-label="Página siguiente" disabled={page + 1 >= pages || loading} onClick={() => onChange(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}