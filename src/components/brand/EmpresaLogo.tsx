import { Building2 } from 'lucide-react';
import { useEmpresa } from '@/lib/empresa';
import { cn } from '@/lib/utils';

/**
 * Logo de la empresa. Sin logo cargado muestra el nombre en texto con un ícono genérico:
 * el producto no trae logo propio dentro de la instalación del cliente.
 */
export default function EmpresaLogo({ variant = 'auto', className, imgClassName, textClassName, showName = false, compact = false }: {
  variant?: 'claro' | 'oscuro' | 'auto';
  className?: string;
  imgClassName?: string;
  textClassName?: string;
  /** Muestra también el nombre junto al logo. */
  showName?: boolean;
  /** Sin logo, muestra solo el ícono (menú colapsado). */
  compact?: boolean;
}) {
  const { nombre, logoClaro, logoOscuro } = useEmpresa();
  const claro = logoClaro;
  const oscuro = logoOscuro;
  if (claro || oscuro) {
    return (
      <span className={cn('inline-flex items-center gap-2', className)}>
        {variant === 'auto' ? (
          <>
            <img src={claro || oscuro} alt={nombre} className={cn('h-10 w-auto object-contain dark:hidden', imgClassName)} />
            <img src={oscuro || claro} alt={nombre} className={cn('hidden h-10 w-auto object-contain dark:block', imgClassName)} />
          </>
        ) : (
          <img src={(variant === 'oscuro' ? oscuro : claro) || claro || oscuro} alt={nombre} className={cn('h-10 w-auto object-contain', imgClassName)} />
        )}
        {showName && <span className={cn('font-semibold', textClassName)}>{nombre}</span>}
      </span>
    );
  }
  return (
    <span className={cn('inline-flex items-center gap-2', className)} aria-label={nombre}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Building2 className="h-5 w-5" aria-hidden="true" /></span>
      {!compact && <span className={cn('font-semibold leading-tight', textClassName)}>{nombre}</span>}
    </span>
  );
}
