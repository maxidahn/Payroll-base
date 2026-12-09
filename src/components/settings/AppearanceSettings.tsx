import { useCachedRead } from '@/hooks/useCachedRead';
import { SwitchRow, MobileSaveBar } from '@/components/settings/SettingsForm';
import { isWeakPasswordError, WEAK_PASSWORD_MESSAGE } from '@/lib/passwordError';
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Palette, Type, User, Key, Check } from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import InstallAppButton from '@/components/InstallAppButton';
import { toast } from 'sonner';

const COLOR_PRESETS = [
  { name: 'Esmeralda', hue: 158, sat: 64, light: 42 },
  { name: 'Azul', hue: 217, sat: 91, light: 50 },
  { name: 'Índigo', hue: 239, sat: 84, light: 57 },
  { name: 'Violeta', hue: 263, sat: 70, light: 50 },
  { name: 'Rosa', hue: 330, sat: 81, light: 50 },
  { name: 'Rojo', hue: 0, sat: 72, light: 51 },
  { name: 'Naranja', hue: 25, sat: 95, light: 53 },
  { name: 'Ámbar', hue: 40, sat: 96, light: 50 },
  { name: 'Lima', hue: 84, sat: 78, light: 42 },
  { name: 'Teal', hue: 172, sat: 66, light: 40 },
];

const FONTS = [
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', style: 'Moderna y limpia' },
  { value: 'Inter', label: 'Inter', style: 'Neutral y legible' },
  { value: 'DM Sans', label: 'DM Sans', style: 'Geométrica y suave' },
  { value: 'Outfit', label: 'Outfit', style: 'Contemporánea' },
  { value: 'Nunito', label: 'Nunito', style: 'Redondeada y amigable' },
  { value: 'Rubik', label: 'Rubik', style: 'Sólida y profesional' },
];

const AppearanceSettings = () => {
  const { theme, setTheme, saveTheme, saving } = useTheme();
  const { user } = useAuth();
  const [passwordForm, setPasswordForm] = useState({ current: '', newPassword: '', confirm: '' });
  const [changingPassword, setChangingPassword] = useState(false);
  const [nickname, setNickname] = useState('');
  const [nicknameLoaded, setNicknameLoaded] = useState(false);

  // Apodo con caché: misma consulta; se vuelve a leer tras guardar.
  const reloadNickname = useCachedRead(`nickname:${user?.id ?? ''}`, async () => {
    if (!user) return null;
    const { data } = await supabase
      .from('user_roles')
      .select('nickname')
      .eq('user_id', user.id)
      .maybeSingle();
    return data ?? null;
  }, (data) => {
    if (!user) return;
    if (data?.nickname) setNickname(data.nickname);
    setNicknameLoaded(true);
  });

  const handleSaveNickname = async () => {
    if (!user) return;
    const { error } = await supabase
      .from('user_roles')
      .update({ nickname })
      .eq('user_id', user.id);
    if (error) toast.error('Error al guardar');
    else { void reloadNickname().catch(() => {}); toast.success('Nombre actualizado'); }
  };

  const handleChangePassword = async () => {
    if (passwordForm.newPassword.length < 8) {
      toast.error('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirm) {
      toast.error('Las contraseñas no coinciden');
      return;
    }
    const hasUpper = /[A-Z]/.test(passwordForm.newPassword);
    const hasLower = /[a-z]/.test(passwordForm.newPassword);
    const hasNumberOrSpecial = /[0-9!@#$%^&*]/.test(passwordForm.newPassword);
    if (!hasUpper || !hasLower || !hasNumberOrSpecial) {
      toast.error('La contraseña debe incluir mayúscula, minúscula y número o carácter especial');
      return;
    }
    setChangingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: passwordForm.newPassword });
    if (error) toast.error(isWeakPasswordError(error) ? WEAK_PASSWORD_MESSAGE : 'Error al cambiar contraseña');
    else {
      toast.success('Contraseña actualizada');
      setPasswordForm({ current: '', newPassword: '', confirm: '' });
    }
    setChangingPassword(false);
  };

  const handleSaveTheme = async () => {
    await saveTheme();
    toast.success('Tema guardado correctamente');
  };

  const isPresetActive = (preset: typeof COLOR_PRESETS[0]) =>
    theme.primaryHue === preset.hue && theme.primarySaturation === preset.sat && theme.primaryLightness === preset.light;

  return (
    <div className="space-y-6">
      <InstallAppButton portal="admin" />
      {/* Account section */}
      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader>
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Mi Cuenta</CardTitle>
              <CardDescription>Personaliza tu perfil de administrador</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Correo electrónico</Label>
              <Input value={user?.email || ''} disabled className="bg-muted admin-field" />
            </div>
            <div className="space-y-2">
              <Label>Nombre para mostrar</Label>
              <div className="flex gap-2">
                <Input className="admin-field rounded-lg"
                  value={nickname}
                  onChange={e => setNickname(e.target.value)}
                  placeholder="Tu nombre o apodo"
                />
                <Button variant="outline" size="sm" onClick={handleSaveNickname} className="shrink-0 admin-touch">
                  Guardar
                </Button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-border">
            <div className="flex items-center gap-2 mb-3">
              <Key className="h-4 w-4 text-muted-foreground" />
              <Label className="text-sm font-medium">Cambiar contraseña</Label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <PasswordInput className="admin-field rounded-lg"
                placeholder="Nueva contraseña"
                value={passwordForm.newPassword}
                onChange={e => setPasswordForm(f => ({ ...f, newPassword: e.target.value }))}
              />
              <PasswordInput className="admin-field rounded-lg"
                placeholder="Confirmar contraseña"
                value={passwordForm.confirm}
                onChange={e => setPasswordForm(f => ({ ...f, confirm: e.target.value }))}
              />

              <Button className="admin-touch rounded-lg"
                variant="outline"
                onClick={handleChangePassword}
                disabled={changingPassword || !passwordForm.newPassword}
              >
                {changingPassword ? 'Cambiando...' : 'Cambiar contraseña'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Color theme */}
      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Color del tema</CardTitle>
              <CardDescription>Elige el color principal del sistema</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
            {COLOR_PRESETS.map(preset => (
              <button
                key={preset.name}
                onClick={() => setTheme({ primaryHue: preset.hue, primarySaturation: preset.sat, primaryLightness: preset.light })}
                className="group flex flex-col items-center gap-1.5"
                title={preset.name}
              >
                <div
                  className={`w-10 h-10 rounded-xl transition-all relative ${
                    isPresetActive(preset) ? 'ring-2 ring-offset-2 ring-foreground scale-110' : ''
                  }`}
                  style={{ backgroundColor: `hsl(${preset.hue}, ${preset.sat}%, ${preset.light}%)` }}
                >
                  {isPresetActive(preset) && (
                    <Check className="h-4 w-4 text-white absolute inset-0 m-auto" />
                  )}
                </div>
                <span className="text-[10px] text-muted-foreground">{preset.name}</span>
              </button>
            ))}
          </div>

          {/* Custom HSL sliders */}
          <div className="pt-4 border-t border-border space-y-3">
            <Label className="text-xs text-muted-foreground">Ajuste manual</Label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <div className="flex justify-between">
                  <Label className="text-xs">Tono</Label>
                  <span className="text-xs text-muted-foreground">{theme.primaryHue}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={theme.primaryHue}
                  onChange={e => setTheme({ primaryHue: Number(e.target.value) })}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer"
                  style={{
                    background: `linear-gradient(to right, hsl(0,${theme.primarySaturation}%,${theme.primaryLightness}%), hsl(60,${theme.primarySaturation}%,${theme.primaryLightness}%), hsl(120,${theme.primarySaturation}%,${theme.primaryLightness}%), hsl(180,${theme.primarySaturation}%,${theme.primaryLightness}%), hsl(240,${theme.primarySaturation}%,${theme.primaryLightness}%), hsl(300,${theme.primarySaturation}%,${theme.primaryLightness}%), hsl(360,${theme.primarySaturation}%,${theme.primaryLightness}%))`,
                  }}
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <Label className="text-xs">Saturación</Label>
                  <span className="text-xs text-muted-foreground">{theme.primarySaturation}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={theme.primarySaturation}
                  onChange={e => setTheme({ primarySaturation: Number(e.target.value) })}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer"
                  style={{
                    background: `linear-gradient(to right, hsl(${theme.primaryHue},20%,${theme.primaryLightness}%), hsl(${theme.primaryHue},100%,${theme.primaryLightness}%))`,
                  }}
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <Label className="text-xs">Luminosidad</Label>
                  <span className="text-xs text-muted-foreground">{theme.primaryLightness}%</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={65}
                  value={theme.primaryLightness}
                  onChange={e => setTheme({ primaryLightness: Number(e.target.value) })}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer"
                  style={{
                    background: `linear-gradient(to right, hsl(${theme.primaryHue},${theme.primarySaturation}%,25%), hsl(${theme.primaryHue},${theme.primarySaturation}%,65%))`,
                  }}
                />
              </div>
            </div>

            {/* Preview */}
            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
              <div
                className="w-12 h-12 rounded-xl"
                style={{ backgroundColor: `hsl(${theme.primaryHue}, ${theme.primarySaturation}%, ${theme.primaryLightness}%)` }}
              />
              <div className="space-y-1">
                <p className="text-sm font-medium">Vista previa del color</p>
                <p className="text-xs text-muted-foreground">
                  HSL({theme.primaryHue}, {theme.primarySaturation}%, {theme.primaryLightness}%)
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Typography */}
      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Type className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Tipografía</CardTitle>
              <CardDescription>Selecciona la fuente del sistema</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {FONTS.map(font => (
              <button
                key={font.value}
                onClick={() => setTheme({ font: font.value })}
                className={`p-4 rounded-xl border text-left transition-all ${
                  theme.font === font.value
                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                    : 'border-border hover:border-primary/40'
                }`}
              >
                <p className="font-semibold text-foreground" style={{ fontFamily: `'${font.value}', sans-serif` }}>
                  {font.label}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">{font.style}</p>
                <p className="text-sm mt-2 text-muted-foreground" style={{ fontFamily: `'${font.value}', sans-serif` }}>
                  Aa Bb Cc 123
                </p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Save button */}
      <MobileSaveBar>
        <Button className="admin-touch w-full rounded-lg lg:w-auto" onClick={handleSaveTheme} disabled={saving} size="lg">
          {saving ? 'Guardando...' : 'Guardar configuración de apariencia'}
        </Button>
      </MobileSaveBar>
    </div>
  );
};

export default AppearanceSettings;
