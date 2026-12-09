import { useEffect, useState, type ReactNode } from 'react';
import { X, ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription, DrawerClose } from '@/components/ui/drawer';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function useIsDesktop() {
  const query = '(min-width: 1024px)';
  const [desktop, setDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setDesktop(media.matches);
    update(); media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return desktop;
}

/** Ficha rápida común: Drawer desde abajo en móvil y Sheet a la derecha en escritorio. */
export function QuickSheet({ open, onClose, title, description, children }: {
  open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children: ReactNode;
}) {
  const desktop = useIsDesktop();
  const reduced = useReducedMotion();
  if (desktop) return <Sheet open={open} onOpenChange={o => { if (!o) onClose(); }}>
    <SheetContent className="w-[420px] max-w-[420px] overflow-y-auto p-6 shadow-elev-lg motion-reduce:animate-none motion-reduce:transition-none [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center">
      <div className="pr-10"><SheetTitle className="break-words text-xl">{title}</SheetTitle>{description && <SheetDescription className="mt-1">{description}</SheetDescription>}</div>
      {children}
    </SheetContent>
  </Sheet>;
  return <Drawer open={open} onOpenChange={o => { if (!o) onClose(); }} shouldScaleBackground={false}>
    <DrawerContent className={cn('max-h-[90dvh] overflow-y-auto rounded-t-xl px-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] shadow-elev-lg', reduced && '!animate-none !transition-none')}>
      <DrawerClose asChild><Button variant="ghost" size="icon" aria-label="Cerrar ficha rápida" className="absolute right-3 top-4 h-11 w-11"><X /></Button></DrawerClose>
      <div className="mt-5 pr-12"><DrawerTitle className="break-words text-xl leading-snug">{title}</DrawerTitle>{description && <DrawerDescription className="mt-1">{description}</DrawerDescription>}</div>
      {children}
    </DrawerContent>
  </Drawer>;
}

/** Lista definición etiqueta/valor para fichas rápidas. */
export function QuickDetails({ items }: { items: [ReactNode, ReactNode][] }) {
  return <dl className="mt-6 divide-y divide-border border-y border-border text-sm">
    {items.map(([label, value], i) => <div key={i} className="flex items-start justify-between gap-4 py-3.5">
      <dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="min-w-0 break-words text-right">{value}</dd>
    </div>)}
  </dl>;
}

/** Fichas de filtro; en móvil se deslizan horizontalmente. */
export function FilterChips<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: { value: NoInfer<T>; label: ReactNode; count?: number }[]; label: string;
}) {
  return <div role="group" aria-label={label} className="-mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
    {options.map(o => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
      className={cn('inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition-colors lg:min-h-9',
        value === o.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground')}>
      {o.label}{o.count !== undefined && <span className="tabular-nums opacity-80">({o.count})</span>}
    </button>)}
  </div>;
}

export type SortState<K extends string> = { key: K; direction: 'asc' | 'desc' };
export function toggleSort<K extends string>(s: SortState<K>, key: K): SortState<K> {
  return s.key === key ? { key, direction: s.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' };
}
/** Cabecera de tabla ordenable con aria-sort. */
export function SortHeader<K extends string>({ sort, sortKey, onSort, children, className }: {
  sort: SortState<K>; sortKey: K; onSort: (k: K) => void; children: ReactNode; className?: string;
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown;
  return <th scope="col" aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('h-11 px-3 text-left align-middle text-xs font-medium text-muted-foreground', className)}>
    <button type="button" onClick={() => onSort(sortKey)} className="inline-flex h-9 items-center gap-1 rounded-lg px-1 hover:text-foreground">
      {children}<Icon className={cn('h-3.5 w-3.5', !active && 'opacity-40')} aria-hidden="true" />
    </button>
  </th>;
}

export function compareValues(a: unknown, b: unknown) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a ?? '').localeCompare(String(b ?? ''), 'es', { sensitivity: 'base', numeric: true });
}
