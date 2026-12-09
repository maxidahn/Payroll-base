import { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { brokeredPreviewStorage } from '@/integrations/supabase/previewAuthStorage';
import { finishSignOut } from '@/lib/signOut';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAdmin: boolean;
  isHR: boolean;
  isEmployee: boolean;
  isCompras: boolean;
  isActiveEmployee: boolean;
  rolesLoaded: boolean;
  employeeId: string | null;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signUp: (email: string, password: string) => Promise<{ error: any }>;
  signOut: (destination?: '/auth') => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isHR, setIsHR] = useState(false);
  const [isEmployee, setIsEmployee] = useState(false);
  const [isCompras, setIsCompras] = useState(false);
  const [isActiveEmployee, setIsActiveEmployee] = useState(false);
  const [rolesLoaded, setRolesLoaded] = useState(false);
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const navigate = useNavigate();
  const rolesCheckInProgress = useState<string | null>(null);

  useEffect(() => {
    let lastCheckedUserId: string | null = null;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('Auth state change:', event);
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
        
        if (session?.user) {
          if (lastCheckedUserId !== session.user.id) {
            lastCheckedUserId = session.user.id;
            // Roles of a newly signed-in user are unknown until checked; never
            // reuse the "loaded" flag from the signed-out state (it caused
            // instant logouts with "no permissions").
            setRolesLoaded(false);
            setTimeout(() => {
              checkRoles(session.user.id);
            }, 0);
          }
        } else {
          lastCheckedUserId = null;
          setIsAdmin(false);
          setIsHR(false);
          setIsEmployee(false); setIsCompras(false);
          setIsActiveEmployee(false);
          setEmployeeId(null);
          setRolesLoaded(false);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
      
      if (session?.user) {
        if (lastCheckedUserId !== session.user.id) {
          lastCheckedUserId = session.user.id;
          checkRoles(session.user.id);
        }
      } else {
        setRolesLoaded(true);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const checkRoles = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);
      
      if (error) {
        console.error('Error fetching roles:', error);
        setIsAdmin(false);
        setIsHR(false);
        setIsEmployee(false); setIsCompras(false);
      } else {
        const roles = data?.map(r => r.role) || [];
        console.log('User roles loaded:', roles);
        setIsAdmin(roles.includes('admin'));
        setIsHR(roles.includes('hr'));
        setIsEmployee(roles.includes('employee'));
        setIsCompras(roles.includes('compras'));
      }

      // If employee role, fetch employee_id and active/blocked status
      const { data: empData } = await supabase
        .from('employees')
        .select('id, activo, portal_blocked')
        .eq('auth_user_id', userId)
        .maybeSingle();
      
      setEmployeeId(empData?.id ?? null);
      setIsActiveEmployee((empData?.activo ?? false) && !(empData as any)?.portal_blocked);
    } catch (error) {
      console.error('Error in checkRoles:', error);
      setIsAdmin(false);
      setIsHR(false);
      setIsEmployee(false); setIsCompras(false);
      setIsActiveEmployee(false);
    } finally {
      setRolesLoaded(true);
    }
  };

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error };
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const redirectUrl = `${window.location.origin}/`;
    
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl
      }
    });
    return { error };
  }, []);

  const signOut = useCallback(async (destination: '/auth' = '/auth') => {
    await finishSignOut(
      () => supabase.auth.signOut(),
      async () => {
        const storage = brokeredPreviewStorage();
        const projectRef = new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0];
        const key = `sb-${projectRef}-auth-token`;
        await Promise.all([key, `${key}-code-verifier`, `${key}-user`].map(async (item) => {
          try { await storage?.removeItem(item); } catch { /* Continue to clear UI state. */ }
        }));
      },
    );
    setUser(null);
    setSession(null);
    setIsAdmin(false);
    setIsHR(false);
    setIsEmployee(false); setIsCompras(false);
    setIsActiveEmployee(false);
    setEmployeeId(null);
    setRolesLoaded(false);
    // A fresh page also discards any stale in-memory auth and private query data.
    window.location.replace(destination);
  }, []);

  const value = useMemo(() => ({
    user, session, loading, isAdmin, isHR, isEmployee, isCompras, isActiveEmployee, rolesLoaded, employeeId, signIn, signUp, signOut
  }), [user, session, loading, isAdmin, isHR, isEmployee, isCompras, isActiveEmployee, rolesLoaded, employeeId, signIn, signUp, signOut]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
