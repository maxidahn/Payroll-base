import { useMemo, useState, type ReactNode } from 'react';
import { Inbox, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { EmptyState } from '@/components/admin/EmptyState';
import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

export interface RecordColumn<T> { key: string; label: string; value: (r: T) => unknown; render?: (r: T) => ReactNode; className?: string; sortable?: boolean; }
export interface RecordAction { label: string; icon?: LucideIcon; onClick: () => void; destructive?: boolean; disabled?: boolean; }

/** Menú "Más acciones" de 44 px; las acciones destructivas van separadas al final. */
export function RowActions({ actions, label }: { actions: RecordAction[]; label: string }) {
  if (!actions.length) return null;
  const normal = actions.filter(a => !a.destructive), danger = actions.filter(a => a.destructive);
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-11 w-11 rounded-lg" aria-label={`Más acciones: ${label}`} onClick={e => e.stopPropagation()}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-48 rounded-xl shadow-elev-lg">
      {normal.map(a => <DropdownMenuItem key={a.label} disabled={a.disabled} className="min-h-11 gap-2" onSelect={a.onClick}>{a.icon && <a.icon className="h-4 w-4" />}{a.label}</DropdownMenuItem>)}
      {normal.length > 0 && danger.length > 0 && <DropdownMenuSeparator />}
      {danger.map(a => <DropdownMenuItem key={a.label} disabled={a.disabled} className="min-h-11 gap-2 text-destructive focus:text-destructive" onSelect={a.onClick}>{a.icon && <a.icon className="h-4 w-4" />}{a.label}</DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}

/** Lista en móvil y tabla ordenable en escritorio; solo presentación. */
export function RecordList<T>({ rows, rowKey, columns, mobile, actions, onRowClick, empty, initialSort, label }: {
  rows: T[]; rowKey: (r: T) => string; columns: RecordColumn<T>[]; mobile: (r: T) => ReactNode;
  actions?: (r: T) => RecordAction[]; onRowClick?: (r: T) => void; empty: string; initialSort?: SortState<string>; label: (r: T) => string;
}) {
  const [sort, setSort] = useState<SortState<string>>(initialSort ?? { key: columns[0].key, direction: 'asc' });
  const sorted = useMemo(() => {
    const col = columns.find(c => c.key === sort.key) ?? columns[0];
    return [...rows].sort((a, b) => compareValues(col.value(a), col.value(b)) * (sort.direction === 'asc' ? 1 : -1));
  }, [rows, columns, sort]);
  if (!rows.length) return <EmptyState icon={Inbox} text={empty} />;
  return <>
    <ul className="space-y-2 lg:hidden">
      {sorted.map(r => <li key={rowKey(r)} className="flex min-h-16 items-center gap-2 rounded-xl border border-border bg-card shadow-elev-sm">
        {onRowClick
          ? <button type="button" className="min-w-0 flex-1 p-4 text-left" onClick={() => onRowClick(r)}>{mobile(r)}</button>
          : <div className="min-w-0 flex-1 p-4">{mobile(r)}</div>}
        {actions && <div className="shrink-0 pr-2"><RowActions actions={actions(r)} label={label(r)} /></div>}
      </li>)}
    </ul>
    <div className="hidden overflow-hidden rounded-xl border border-border bg-card lg:block">
      <table className="w-full text-sm">
        <thead className="border-b border-border"><tr>
          {columns.map(c => c.sortable === false
            ? <th key={c.key} className={cn('h-11 px-3 text-left text-xs font-medium text-muted-foreground', c.className)}>{c.label}</th>
            : <SortHeader key={c.key} sort={sort} sortKey={c.key} onSort={k => setSort(s => toggleSort(s, k))} className={c.className}>{c.label}</SortHeader>)}
          {actions && <th className="w-14 px-3"><span className="sr-only">Acciones</span></th>}
        </tr></thead>
        <tbody>{sorted.map(r => <tr key={rowKey(r)} className={cn('border-b border-border last:border-0', onRowClick && 'cursor-pointer hover:bg-muted/40')} onClick={onRowClick ? () => onRowClick(r) : undefined}>
          {columns.map(c => <td key={c.key} className={cn('px-3 py-3', c.className)}>{c.render ? c.render(r) : String(c.value(r) ?? '—')}</td>)}
          {actions && <td className="px-2 py-1 text-right" onClick={e => e.stopPropagation()}><RowActions actions={actions(r)} label={label(r)} /></td>}
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}
