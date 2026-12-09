import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

export const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading, isAdmin, isHR, isEmployee, isCompras, rolesLoaded, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate('/auth');
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (rolesLoaded && user && !isAdmin && !isHR) {
      if (isCompras) {
        navigate('/compras-externo', { replace: true });
      } else if (isEmployee) {
        // Employee trying to access admin routes - redirect to portal
        navigate('/portal');
      } else {
        // Usuario sin perfil interno: no tiene a dónde entrar.
        toast.error('Tu usuario no tiene acceso. Contacta al administrador.');
        void signOut();
      }
    }
  }, [rolesLoaded, user, isAdmin, isHR, isEmployee, isCompras, signOut, navigate]);


  if (loading || (user && !rolesLoaded)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4"></div>
          <p className="text-muted-foreground">Verificando permisos...</p>
        </div>
      </div>
    );
  }

  if (!user || (!isAdmin && !isHR)) {
    return null;
  }

  return <>{children}</>;
};

export const EmployeeProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading, isEmployee, isAdmin, isHR, isCompras, isActiveEmployee, rolesLoaded, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate('/auth');
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (rolesLoaded && user && !isEmployee && !isAdmin && !isHR) {
      if (isCompras) navigate('/compras-externo', { replace: true });
      else { toast.error('Tu usuario no tiene acceso. Contacta al administrador.'); void signOut(); }
    }
  }, [rolesLoaded, user, isEmployee, isAdmin, isHR, isCompras, signOut, navigate]);

  // Block inactive employees
  useEffect(() => {
    if (rolesLoaded && user && isEmployee && !isActiveEmployee && !isAdmin && !isHR) {
      toast.error('Tu cuenta está inactiva. Contacta al administrador.');
      signOut();
    }
  }, [rolesLoaded, user, isEmployee, isActiveEmployee, isAdmin, isHR, signOut]);

  // Redirect admin/hr to admin panel
  useEffect(() => {
    if (rolesLoaded && user && (isAdmin || isHR) && !isEmployee) {
      navigate('/');
    }
  }, [rolesLoaded, user, isAdmin, isHR, isEmployee, navigate]);

  if (loading || (user && !rolesLoaded)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando portal...</p>
        </div>
      </div>
    );
  }

  if (!user || !isEmployee || (!isActiveEmployee && !isAdmin && !isHR)) {
    return null;
  }

  return <>{children}</>;
};

/** Solo usuarios con rol Compras (sin ficha de empleado). Cualquier otro perfil sale de aquí. */
export const ComprasProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading, isCompras, isAdmin, isHR, isEmployee, rolesLoaded, signOut } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !user) navigate('/auth');
  }, [user, loading, navigate]);
  useEffect(() => {
    if (!rolesLoaded || !user || isCompras) return;
    if (isAdmin || isHR) navigate('/', { replace: true });
    else if (isEmployee) navigate('/portal', { replace: true });
    else void signOut();
  }, [rolesLoaded, user, isCompras, isAdmin, isHR, isEmployee, navigate, signOut]);
  if (loading || (user && !rolesLoaded) || !user || !isCompras) return null;
  return <>{children}</>;
};
