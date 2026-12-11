import { useEffect, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Info, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useEstadoInstalacion } from '@/hooks/useEstadoInstalacion';
import { avisoDe, EVENTO_PLATAFORMA } from '@/lib/plataforma';

const TONOS = {
  info: 'bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950 dark:text-sky-100 dark:border-sky-900',
  alerta: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950 dark:text-amber-100 dark:border-amber-900',
  grave: 'bg-red-50 text-red-900 border-red-200 dark:bg-red-950 dark:text-red-100 dark:border-red-900',
} as const;

function useAviso() {
  const { user, isAdmin, rolesLoaded, signOut } = useAuth();
  const estado = useEstadoInstalacion(user?.id ?? null);
  // Solo para quien ya inició sesión. Si la base dijo quién es administrador, vale eso.
  const aviso = user && rolesLoaded ? avisoDe(estado, { esAdmin: estado.es_admin ?? isAdmin }) : ({ tipo: 'ninguno' } as const);
  return { aviso, signOut };
}

/**
 * Cierra la aplicación cuando la suscripción está bloqueada o cancelada, y explica con palabras
 * cuando el servidor rechaza una acción por estar en solo consulta. Envuelve todas las pantallas.
 */
export function EstadoSuscripcion({ children }: { children: ReactNode }) {
  const { aviso, signOut } = useAviso();

  // (Los guardados directos ya llegan con su mensaje desde el cliente de datos.)
  useEffect(() => {
    const avisar = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== 'PLAT_SOLO_LECTURA') return;
      toast.error('No se hizo: la cuenta está en modo de solo consulta.', { id: 'plataforma-solo-lectura' });
    };
    window.addEventListener(EVENTO_PLATAFORMA, avisar);
    return () => window.removeEventListener(EVENTO_PLATAFORMA, avisar);
  }, []);

  if (aviso.tipo !== 'cierre') return <>{children}</>;
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="max-w-md text-center space-y-4" role="alert">
        <Lock className="h-10 w-10 mx-auto text-muted-foreground" aria-hidden />
        <h1 className="text-xl font-semibold">{aviso.titulo}</h1>
        <p className="text-sm text-muted-foreground">{aviso.texto}</p>
        <Button variant="outline" onClick={() => signOut()}>Cerrar sesión</Button>
      </div>
    </div>
  );
}

/**
 * Franja de aviso (prueba por terminar, pago pendiente, solo consulta). Va arriba del contenido,
 * dentro del diseño de cada portal, para que el menú lateral no la tape.
 */
export function FranjaSuscripcion() {
  const { aviso } = useAviso();
  if (aviso.tipo !== 'franja') return null;
  return (
    <div role="status" className={`border-b px-4 py-2 text-sm flex items-start gap-2 justify-center ${TONOS[aviso.tono]}`}>
      {aviso.tono === 'info' ? <Info className="h-4 w-4 mt-0.5 shrink-0" aria-hidden /> : <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden />}
      <span>{aviso.texto}</span>
    </div>
  );
}
