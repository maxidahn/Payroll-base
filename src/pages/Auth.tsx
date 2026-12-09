import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import EmpresaLogo from '@/components/brand/EmpresaLogo';
import { useEmpresa } from '@/lib/empresa';
import { ArrowLeft, Mail, Eye, EyeOff, Lock, AtSign } from 'lucide-react';

const REMEMBER_KEY = 'payroll_remembered_email';
const readRemembered = () => { try { return localStorage.getItem(REMEMBER_KEY) || ''; } catch { return ''; } };

const Auth = () => {
  const [email, setEmail] = useState(readRemembered);
  const [remember, setRemember] = useState(true);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const { signIn, user, isAdmin, isHR, isEmployee, isCompras, rolesLoaded } = useAuth();
  const { nombre, logoClaro } = useEmpresa();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextParam = searchParams.get('next');
  const safeNext = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : null;

  useEffect(() => {
    if (user && rolesLoaded) {
      if (safeNext) {
        window.location.replace(safeNext);
        return;
      }
      if (isCompras && !isAdmin && !isHR && !isEmployee) {
        navigate('/compras-externo', { replace: true });
      } else if (isEmployee && !isAdmin && !isHR) {
        navigate('/portal', { replace: true });
      } else if (isAdmin || isHR) {
        navigate('/', { replace: true });
      }
    }
  }, [user, rolesLoaded, isAdmin, isHR, isEmployee, isCompras, navigate, safeNext]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password) {
      toast.error('Por favor completa todos los campos');
      return;
    }

    if (loading) return;
    setLoading(true);

    try {
      const { error } = await signIn(email.trim(), password);
      if (error) {
        if (error.message?.includes('Invalid login credentials')) {
          toast.error('Correo o contraseña incorrectos');
        } else if (error.message?.includes('Email not confirmed')) {
          toast.error('Tu correo no ha sido confirmado. Revisa tu bandeja de entrada.');
        } else {
          toast.error(error.message || 'Error al iniciar sesión');
        }
      } else {
        try {
          if (remember) localStorage.setItem(REMEMBER_KEY, email.trim());
          else localStorage.removeItem(REMEMBER_KEY);
        } catch { /* ignore */ }
      }
    } catch (error) {
      toast.error('Ocurrió un error de conexión');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email) {
      toast.error('Por favor ingresa tu correo electrónico');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      toast.error('Por favor ingresa un correo electrónico válido');
      return;
    }

    setLoading(true);

    try {
      const redirectUrl = `${window.location.origin}/reset-password`;
      
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: redirectUrl,
      });
      
      if (error) {
        toast.error('Error al enviar el correo de restablecimiento');
      } else {
        setResetEmailSent(true);
        toast.success('Correo enviado correctamente');
      }
    } catch (error) {
      toast.error('Ocurrió un error');
    } finally {
      setLoading(false);
    }
  };

  const currentYear = new Date().getFullYear();

  // Reset email sent confirmation screen
  if (resetEmailSent) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-primary/10 via-background to-accent/5 p-4">
        <div className="w-full max-w-sm">
          <div className="rounded-2xl border border-border/60 bg-card p-8 shadow-xl shadow-primary/5">
            <div className="text-center">
              <EmpresaLogo className="mx-auto mb-5 justify-center" imgClassName="h-20" textClassName="text-xl" />
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                <Mail className="h-7 w-7 text-primary" />
              </div>
              <h1 className="text-xl font-bold text-foreground">Revisa tu correo</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Hemos enviado un enlace de restablecimiento a <strong className="text-foreground">{email}</strong>
              </p>
            </div>
            <div className="mt-6 space-y-3">
              <p className="text-xs text-muted-foreground text-center">
                Si no ves el correo, revisa tu carpeta de spam.
              </p>
              <Button 
                variant="outline" 
                className="w-full rounded-xl" 
                onClick={() => {
                  setForgotPassword(false);
                  setResetEmailSent(false);
                  setEmail('');
                }}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Volver al inicio de sesión
              </Button>
            </div>
          </div>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            © {currentYear} {nombre}. Todos los derechos reservados.
          </p>
        </div>
      </div>
    );
  }

  // Forgot password form
  if (forgotPassword) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-primary/10 via-background to-accent/5 p-4">
        <div className="w-full max-w-sm">
          <div className="rounded-2xl border border-border/60 bg-card p-8 shadow-xl shadow-primary/5">
            <div className="text-center">
              <EmpresaLogo className="mx-auto mb-5 justify-center" imgClassName="h-20" textClassName="text-xl" />
              <h1 className="text-xl font-bold text-foreground">Restablecer contraseña</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Te enviaremos un enlace para restablecer tu contraseña
              </p>
            </div>
            <form onSubmit={handleForgotPassword} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Correo electrónico</Label>
                <div className="relative">
                  <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="correo@ejemplo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={loading}
                    className="pl-10 rounded-xl h-11"
                  />
                </div>
              </div>
              <Button type="submit" className="w-full rounded-xl h-11 font-semibold" disabled={loading}>
                {loading ? 'Enviando...' : 'Enviar enlace'}
              </Button>
              <Button 
                type="button"
                variant="ghost" 
                className="w-full rounded-xl text-sm" 
                onClick={() => setForgotPassword(false)}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Volver al inicio de sesión
              </Button>
            </form>
          </div>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            © {currentYear} {nombre}. Todos los derechos reservados.
          </p>
        </div>
      </div>
    );
  }

  // Login form
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-primary/10 via-background to-accent/5 p-4">
      <div className="w-full max-w-sm animate-in fade-in slide-in-from-bottom-6 duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] fill-mode-both motion-reduce:animate-none">
        <div className="rounded-2xl border border-border/60 bg-card p-8 shadow-xl shadow-primary/5">
          {/* Header */}
          <div className="text-center animate-in fade-in zoom-in-95 duration-[400ms] delay-150 fill-mode-both motion-reduce:animate-none">
            <EmpresaLogo className="mx-auto mb-4 justify-center" imgClassName="h-20" textClassName="text-xl" />
            {logoClaro && <h1 className="text-2xl font-bold text-foreground tracking-tight">{nombre}</h1>}
            <p className="mt-1 text-sm text-muted-foreground">Inicia sesión para continuar</p>
          </div>

          {/* Form */}
          <form
            onSubmit={handleSubmit}
            className="mt-8 space-y-5 animate-in fade-in slide-in-from-bottom-3 duration-[400ms] delay-300 fill-mode-both motion-reduce:animate-none"
          >
            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Correo electrónico</Label>
              <div className="relative">
                <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  name="username"
                  autoComplete="username"
                  type="email"
                  placeholder="correo@ejemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  className="pl-10 rounded-xl h-11"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Contraseña</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  name="password"
                  autoComplete="current-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  className="pl-10 pr-10 rounded-xl h-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 text-muted-foreground hover:text-foreground transition-colors p-1"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <label htmlFor="remember" className="flex items-center gap-2 text-sm text-foreground cursor-pointer min-h-[44px]">
                <Checkbox id="remember" checked={remember} onCheckedChange={(v) => setRemember(v === true)} />
                Recordarme
              </label>
              <button
                type="button"
                className="text-xs text-primary hover:underline font-medium"
                onClick={() => setForgotPassword(true)}
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
            <Button type="submit" className="w-full rounded-xl h-11 font-semibold text-sm shadow-lg shadow-primary/20" disabled={loading}>
              {loading ? 'Procesando...' : 'Iniciar sesión'}
            </Button>
          </form>
        </div>

        {/* Copyright */}
        <p className="mt-6 text-center text-xs text-muted-foreground animate-in fade-in duration-[400ms] delay-500 fill-mode-both motion-reduce:animate-none">
          © {currentYear} {nombre}. Todos los derechos reservados.
        </p>
      </div>
    </div>
  );
};

export default Auth;
