import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Layout, PortalLayout } from '@/components/LazyShells';

/**
 * Allows admin/HR OR employees with `puede_generar_cotizaciones = true` to
 * access cotizaciones routes. Picks Layout for admin/HR and PortalLayout for
 * employees so each role sees their own nav.
 */
export const CotizacionesAccessRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading, isAdmin, isHR, isEmployee, employeeId, rolesLoaded } = useAuth();
  const navigate = useNavigate();
  const [canQuote, setCanQuote] = useState<boolean | null>(null);

  useEffect(() => {
    if (!loading && !user) navigate('/auth');
  }, [user, loading, navigate]);

  useEffect(() => {
    if (!rolesLoaded || !user) return;
    if (isAdmin || isHR) {
      setCanQuote(true);
      return;
    }
    if (isEmployee && employeeId) {
      supabase
        .from('employees')
        .select('puede_generar_cotizaciones')
        .eq('id', employeeId)
        .maybeSingle()
        .then(({ data }) => {
          const allowed = !!(data as any)?.puede_generar_cotizaciones;
          setCanQuote(allowed);
          if (!allowed) navigate('/portal', { replace: true });
        });
    } else if (rolesLoaded) {
      setCanQuote(false);
      navigate('/auth', { replace: true });
    }
  }, [rolesLoaded, user, isAdmin, isHR, isEmployee, employeeId, navigate]);

  if (loading || !rolesLoaded || canQuote === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4" />
          <p className="text-muted-foreground">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!canQuote) return null;

  if (isAdmin || isHR) {
    return <Layout>{children}</Layout>;
  }
  return <PortalLayout>{children}</PortalLayout>;
};

export default CotizacionesAccessRoute;
