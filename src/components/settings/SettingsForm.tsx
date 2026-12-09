import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Fila de interruptor: etiqueta a la izquierda, control a la derecha y toda la fila táctil (44 px). Solo presentación. */
export function SwitchRow({ label, description, children, className }: {
  label: ReactNode; description?: ReactNode; children: ReactNode; className?: string;
}) {
  return <label className={cn('flex min-h-11 w-full cursor-pointer items-center justify-between gap-3', className)}>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-medium text-foreground">{label}</span>
      {description && <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>}
    </span>
    <span className="flex shrink-0 items-center">{children}</span>
  </label>;
}

/** Guardado explícito: en móvil queda pegado al pie, por encima de la barra de navegación; en escritorio va en su lugar. */
export function MobileSaveBar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('sticky bottom-[calc(4rem+env(safe-area-inset-bottom,0px)+0.5rem)] z-20 flex gap-2 rounded-xl border border-border bg-card p-2 shadow-elev-lg lg:static lg:justify-end lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none', className)}>
    {children}
  </div>;
}

/** Pie de diálogo con guardado: en teléfono queda pegado al borde inferior de la hoja mientras se desplaza el formulario. */
export const DIALOG_SAVE_BAR = 'sticky bottom-0 z-10 -mx-4 flex-row gap-2 border-t border-border bg-background px-4 pt-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:pt-0';
