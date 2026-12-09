import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { Search, Building2, X } from 'lucide-react';

export interface ClienteOption {
  id: string;
  empresa: string;
  contacto_nombre: string;
  contacto_email?: string | null;
  contacto_telefono?: string | null;
}

interface Props {
  clientes: ClienteOption[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

const ClienteSearchSelect = ({ clientes, value, onChange, disabled, placeholder = 'Buscar cliente...' }: Props) => {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  const selected = useMemo(() => clientes.find((c) => c.id === value), [clientes, value]);

  const filtered = useMemo(() => {
    if (!search.trim()) return clientes;
    const t = search.toLowerCase();
    return clientes.filter(
      (c) =>
        c.empresa.toLowerCase().includes(t) ||
        c.contacto_nombre.toLowerCase().includes(t) ||
        (c.contacto_email || '').toLowerCase().includes(t)
    );
  }, [clientes, search]);

  const handleSelect = (id: string) => {
    onChange(id);
    setSearch('');
    setOpen(false);
  };

  return (
    <div className="relative">
      <div
        className={cn(
          'flex h-10 w-full items-center justify-between rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background',
          'focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2',
          disabled && 'cursor-not-allowed opacity-50'
        )}
      >
        {!open && selected ? (
          <div className="flex items-center justify-between w-full">
            <span className="truncate">
              {selected.empresa} — {selected.contacto_nombre}
            </span>
            {!disabled && (
              <button
                type="button"
                onClick={() => { onChange(''); setSearch(''); }}
                className="ml-2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center w-full gap-2">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onFocus={() => setOpen(true)}
              placeholder={placeholder}
              disabled={disabled}
              className="border-0 p-0 h-auto focus-visible:ring-0 focus-visible:ring-offset-0 admin-field"
            />
          </div>
        )}
      </div>

      {open && !disabled && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute z-50 mt-1 w-full rounded-lg border bg-popover text-popover-foreground shadow-elev-lg animate-in fade-in-0 zoom-in-95">
            <ScrollArea className="max-h-[280px]">
              {filtered.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground text-center">No se encontraron clientes</div>
              ) : (
                filtered.map((c) => (
                  <div
                    key={c.id}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-accent transition-colors',
                      value === c.id && 'bg-accent'
                    )}
                    onClick={() => handleSelect(c.id)}
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-muted shrink-0">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{c.empresa}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {c.contacto_nombre}
                        {c.contacto_email ? ` · ${c.contacto_email}` : ''}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </ScrollArea>
          </div>
        </>
      )}
    </div>
  );
};

export default ClienteSearchSelect;
