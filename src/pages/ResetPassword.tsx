import { isWeakPasswordError, WEAK_PASSWORD_MESSAGE } from '@/lib/passwordError';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import EmpresaLogo from '@/components/brand/EmpresaLogo';
import { Eye, EyeOff, ArrowLeft } from 'lucide-react';

const ResetPassword = () => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isValidSession, setIsValidSession] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [errorType, setErrorType] = useState<'invalid' | 'banned' | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    // Check for error parameters in the URL (Supabase redirects with error info)
    const hash = window.location.hash;
    const params = new URLSearchParams(hash.replace('#', ''));
    const errorDescription = params.get('error_description') || '';
    const errorCode = params.get('error_code') || '';
    
    if (errorDescription.toLowerCase().includes('banned') || errorCode === 'user_banned') {
      setErrorType('banned');
      setCheckingSession(false);
      return;
    }

    if (params.get('error')) {
      setErrorType('invalid');
      setCheckingSession(false);
      return;
    }

    // Listen for auth state changes FIRST (recovery link clicked)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.log('Auth event:', event, 'Session:', !!session);
      if (event === 'PASSWORD_RECOVERY') {
        setIsValidSession(true);
        setCheckingSession(false);
      } else if (event === 'SIGNED_IN' && session) {
        setIsValidSession(true);
        setCheckingSession(false);
      }
    });

    // Check if we have tokens in the URL hash (Supabase recovery link format)
    if (hash && hash.includes('access_token')) {
      console.log('Found access_token in URL hash, waiting for auth event...');
      return () => subscription.unsubscribe();
    }

    // Check for existing session
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        setIsValidSession(true);
      } else {
        setErrorType('invalid');
      }
      setCheckingSession(false);
    };

    const timer = setTimeout(checkSession, 500);

    return () => {
      subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  const validatePassword = (pwd: string): string | null => {
    if (pwd.length < 8) {
      return 'La contraseña debe tener al menos 8 caracteres';
    }

    const hasUpperCase = /[A-Z]/.test(pwd);
    const hasLowerCase = /[a-z]/.test(pwd);
    const hasNumber = /[0-9]/.test(pwd);
    const hasSpecial = /[^A-Za-z0-9]/.test(pwd);

    if (!(hasUpperCase && hasLowerCase && (hasNumber || hasSpecial))) {
      return 'La contraseña debe incluir mayúsculas, minúsculas, y un número o carácter especial';
    }

    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!password || !confirmPassword) {
      toast.error('Por favor completa todos los campos');
      return;
    }

    if (password !== confirmPassword) {
      toast.error('Las contraseñas no coinciden');
      return;
    }

    const validationError = validatePassword(password);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({ password });
      
      if (error) {
        if (isWeakPasswordError(error)) {
          toast.error(WEAK_PASSWORD_MESSAGE);
        } else if (error.message.includes('same as old')) {
          toast.error('La nueva contraseña no puede ser igual a la anterior');
        } else {
          toast.error('Error al actualizar la contraseña');
        }
      } else {
        toast.success('Contraseña actualizada correctamente');
        // Sign out and redirect to login
        await supabase.auth.signOut();
        navigate('/auth');
      }
    } catch (error) {
      toast.error('Ocurrió un error');
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md shadow-[var(--shadow-warm)]">
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">Verificando sesión...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!isValidSession) {
    const isBanned = errorType === 'banned';
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md shadow-[var(--shadow-warm)]">
          <CardHeader className="text-center">
            <EmpresaLogo className="mx-auto mb-4 justify-center" imgClassName="h-24" textClassName="text-xl" />
            <CardTitle className="text-2xl">
              {isBanned ? 'Cuenta deshabilitada' : 'Enlace inválido'}
            </CardTitle>
            <CardDescription>
              {isBanned 
                ? 'Tu acceso al portal está deshabilitado. Contacta al administrador para reactivar tu cuenta antes de restablecer tu contraseña.'
                : 'El enlace de restablecimiento de contraseña no es válido o ha expirado.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button 
              variant="outline" 
              className="w-full" 
              onClick={() => navigate('/auth')}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver al inicio de sesión
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md shadow-[var(--shadow-warm)]">
        <CardHeader className="text-center">
          <EmpresaLogo className="mx-auto mb-4 justify-center" imgClassName="h-24" textClassName="text-xl" />
          <CardTitle className="text-2xl">Nueva contraseña</CardTitle>
          <CardDescription>
            Ingresa tu nueva contraseña
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">Nueva contraseña</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Mínimo 8 caracteres, mayúsculas, minúsculas, y un número o carácter especial
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={loading}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Actualizando...' : 'Actualizar contraseña'}
            </Button>
            <Button 
              type="button"
              variant="outline" 
              className="w-full" 
              onClick={() => navigate('/auth')}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver al inicio de sesión
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default ResetPassword;
