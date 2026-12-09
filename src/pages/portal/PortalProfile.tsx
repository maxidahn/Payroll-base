import { isWeakPasswordError, WEAK_PASSWORD_MESSAGE } from '@/lib/passwordError';
import { PrivateImage } from '@/components/PrivateImage';
import { useEffect, useState, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { User, Save, KeyRound, Camera, Palette, Type, Upload, FileText, CheckCircle2, AlertCircle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import InstallAppButton from '@/components/InstallAppButton';
import MyKudosSection from '@/components/portal/MyKudosSection';
import { useKudosEnabled } from '@/hooks/useKudosEnabled';
import { getMiEmpleado, invalidateMiEmpleado } from '@/lib/appCache';

// ─── Profile completion tracking ───────────────────────────
const COMPLETION_FIELDS = [
  // Personal
  { key: 'avatar_url', label: 'Foto de perfil', category: 'personal' },
  { key: 'telefono', label: 'Teléfono', category: 'personal' },
  { key: 'direccion', label: 'Dirección', category: 'personal' },
  { key: 'fecha_nacimiento', label: 'Fecha de nacimiento', category: 'personal' },
  { key: 'curp', label: 'CURP', category: 'personal' },
  { key: 'rfc', label: 'RFC', category: 'personal' },
  { key: 'nss', label: 'NSS', category: 'personal' },
  // Bancarios
  { key: 'cuenta_bancaria', label: 'Cuenta bancaria', category: 'bancario' },
  { key: 'banco', label: 'Banco', category: 'bancario' },
  // Emergencia
  { key: 'contacto_emergencia_1_nombre', label: 'Contacto emergencia 1', category: 'emergencia' },
  { key: 'contacto_emergencia_1_telefono', label: 'Teléfono emergencia 1', category: 'emergencia' },
  // Documentos
  { key: 'archivo_identificacion_url', label: 'INE / Identificación', category: 'documentos' },
  { key: 'comprobante_domicilio_url', label: 'Comprobante de domicilio', category: 'documentos' },
];

function calculateCompletion(employee: any): { percentage: number; missing: typeof COMPLETION_FIELDS } {
  if (!employee) return { percentage: 0, missing: COMPLETION_FIELDS };
  const missing = COMPLETION_FIELDS.filter(f => {
    const val = employee[f.key];
    return !val || (typeof val === 'string' && val.trim() === '');
  });
  const completed = COMPLETION_FIELDS.length - missing.length;
  return {
    percentage: Math.round((completed / COMPLETION_FIELDS.length) * 100),
    missing,
  };
}

// ─── Editable fields ───────────────────────────
const EDITABLE_FIELDS = [
  { key: 'telefono', label: 'Teléfono', type: 'text' },
  { key: 'email', label: 'Correo personal', type: 'email' },
  { key: 'direccion', label: 'Dirección', type: 'text' },
  { key: 'estado_salud', label: 'Estado de salud', type: 'text' },
  { key: 'rfc', label: 'RFC', type: 'text' },
  { key: 'curp', label: 'CURP', type: 'text' },
  { key: 'nss', label: 'NSS', type: 'text' },
  { key: 'cuenta_bancaria', label: 'Cuenta bancaria', type: 'text' },
  { key: 'banco', label: 'Banco', type: 'text' },
  { key: 'tarjeta', label: 'Tarjeta', type: 'text' },
  { key: 'banco_tarjeta', label: 'Banco tarjeta', type: 'text' },
  { key: 'contacto_emergencia_1_nombre', label: 'Contacto emergencia 1 - Nombre', type: 'text' },
  { key: 'contacto_emergencia_1_telefono', label: 'Contacto emergencia 1 - Teléfono', type: 'text' },
  { key: 'contacto_emergencia_1_parentesco', label: 'Contacto emergencia 1 - Parentesco', type: 'text' },
  { key: 'contacto_emergencia_2_nombre', label: 'Contacto emergencia 2 - Nombre', type: 'text' },
  { key: 'contacto_emergencia_2_telefono', label: 'Contacto emergencia 2 - Teléfono', type: 'text' },
  { key: 'contacto_emergencia_2_parentesco', label: 'Contacto emergencia 2 - Parentesco', type: 'text' },
];

const READ_ONLY_FIELDS = [
  { key: 'nombre', label: 'Nombre' },
  { key: 'apellido', label: 'Apellido' },
  { key: 'puesto', label: 'Puesto' },
  { key: 'sucursal', label: 'Sucursal' },
  { key: 'salario_mensual', label: 'Salario mensual', format: 'currency' },
  { key: 'fecha_ingreso', label: 'Fecha de ingreso', format: 'date' },
  { key: 'hora_entrada', label: 'Hora de entrada', format: 'time' },
  { key: 'hora_salida', label: 'Hora de salida', format: 'time' },
  { key: 'horario', label: 'Horario' },
  { key: 'tipo_contratacion', label: 'Tipo de contratación' },
];

const FONT_OPTIONS = [
  { key: 'default', label: 'Sistema', fontFamily: 'inherit' },
  { key: 'serif', label: 'Serif', fontFamily: 'Georgia, "Times New Roman", serif' },
  { key: 'mono', label: 'Monoespaciada', fontFamily: '"JetBrains Mono", "Fira Code", "Courier New", monospace' },
  { key: 'rounded', label: 'Redondeada', fontFamily: '"Nunito", "Varela Round", system-ui, sans-serif' },
];

const COLOR_OPTIONS = [
  { key: 'default', label: 'Verde', hsl: '152 60% 42%' },
  { key: 'blue', label: 'Azul', hsl: '217 91% 60%' },
  { key: 'purple', label: 'Púrpura', hsl: '271 76% 53%' },
  { key: 'orange', label: 'Naranja', hsl: '25 95% 53%' },
  { key: 'rose', label: 'Rosa', hsl: '346 77% 50%' },
  { key: 'teal', label: 'Teal', hsl: '173 80% 36%' },
];

const getStoredPreferences = () => {
  try {
    const stored = localStorage.getItem('portal_preferences');
    return stored ? JSON.parse(stored) : { font: 'default', color: 'default' };
  } catch {
    return { font: 'default', color: 'default' };
  }
};

const applyPreferences = (prefs: { font: string; color: string }) => {
  const portalRoot = document.documentElement;
  const fontOption = FONT_OPTIONS.find(f => f.key === prefs.font);
  if (fontOption) {
    portalRoot.style.setProperty('--portal-font', fontOption.fontFamily);
    document.body.style.fontFamily = fontOption.fontFamily;
  } else {
    portalRoot.style.removeProperty('--portal-font');
    document.body.style.fontFamily = '';
  }
  const colorOption = COLOR_OPTIONS.find(c => c.key === prefs.color);
  if (colorOption && prefs.color !== 'default') {
    portalRoot.style.setProperty('--primary', colorOption.hsl);
    portalRoot.style.setProperty('--sidebar-primary', colorOption.hsl);
  } else {
    portalRoot.style.removeProperty('--primary');
    portalRoot.style.removeProperty('--sidebar-primary');
  }
};

const initialPrefs = getStoredPreferences();
applyPreferences(initialPrefs);

const PortalProfile = () => {
  const { enabled: kudosEnabled } = useKudosEnabled();
  const { employeeId, user } = useAuth();
  const [employee, setEmployee] = useState<any>(null);
  const [editData, setEditData] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingINE, setUploadingINE] = useState(false);
  const [uploadingComprobante, setUploadingComprobante] = useState(false);
  const [pwDialogOpen, setPwDialogOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ current: '', password: '', confirm: '' });
  const [changingPw, setChangingPw] = useState(false);
  const [preferences, setPreferences] = useState(getStoredPreferences);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ineInputRef = useRef<HTMLInputElement>(null);
  const comprobanteInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (employeeId) fetchEmployee();
  }, [employeeId]);

  const fetchEmployee = async () => {
    const data = await getMiEmpleado(employeeId!);
    if (data) {
      setEmployee(data);
      const editable: Record<string, string> = {};
      EDITABLE_FIELDS.forEach(f => {
        editable[f.key] = (data as any)[f.key] || '';
      });
      setEditData(editable);
    }
    setLoading(false);
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase
      .from('employees')
      .update(editData as never)
      .eq('id', employeeId!);
    if (error) {
      toast.error('Error al guardar cambios');
    } else {
      toast.success('Datos actualizados correctamente');
      invalidateMiEmpleado(employeeId!);
      fetchEmployee();
    }
    setSaving(false);
  };

  const handleFileUpload = async (
    file: File,
    folder: string,
    dbField: string,
    setUploading: (v: boolean) => void,
    maxSizeMB = 10
  ) => {
    if (file.size > maxSizeMB * 1024 * 1024) {
      toast.error(`El archivo no puede superar ${maxSizeMB}MB`);
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${employeeId}/${folder}-${Date.now()}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from('identificaciones')
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage
        .from('identificaciones')
        .getPublicUrl(path);

      // Since bucket is private, store the path instead
      const { error: dbErr } = await supabase
        .from('employees')
        .update({ [dbField]: path } as any)
        .eq('id', employeeId!);
      if (dbErr) throw dbErr;

      toast.success('Documento cargado exitosamente');
      invalidateMiEmpleado(employeeId!);
      fetchEmployee();
    } catch (err: any) {
      toast.error(err.message || 'Error al subir el documento');
    } finally {
      setUploading(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Solo se permiten imágenes');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('La imagen no puede superar 5MB');
      return;
    }
    setUploadingAvatar(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${user.id}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('employee_avatars')
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { error: dbErr } = await supabase
        .from('employees')
        .update({ avatar_url: path } as any)
        .eq('id', employeeId!);
      if (dbErr) throw dbErr;
      toast.success('Foto actualizada');
      invalidateMiEmpleado(employeeId!);
      fetchEmployee();
    } catch (err: any) {
      toast.error(err.message || 'Error al subir la foto');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleINEUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleFileUpload(file, 'ine', 'archivo_identificacion_url', setUploadingINE);
    if (ineInputRef.current) ineInputRef.current.value = '';
  };

  const handleComprobanteUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleFileUpload(file, 'comprobante', 'comprobante_domicilio_url', setUploadingComprobante);
    if (comprobanteInputRef.current) comprobanteInputRef.current.value = '';
  };

  const handleChangePassword = async () => {
    if (!pwForm.password || pwForm.password.length < 8) {
      toast.error('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    const hasUpper = /[A-Z]/.test(pwForm.password);
    const hasLower = /[a-z]/.test(pwForm.password);
    const hasNumberOrSpecial = /[0-9]/.test(pwForm.password) || /[^A-Za-z0-9]/.test(pwForm.password);
    if (!(hasUpper && hasLower && hasNumberOrSpecial)) {
      toast.error('Debe incluir mayúsculas, minúsculas y un número o carácter especial');
      return;
    }
    if (pwForm.password !== pwForm.confirm) {
      toast.error('Las contraseñas no coinciden');
      return;
    }
    setChangingPw(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pwForm.password });
      if (error) throw error;
      toast.success('Contraseña actualizada correctamente');
      setPwDialogOpen(false);
      setPwForm({ current: '', password: '', confirm: '' });
    } catch (err: any) {
      toast.error(isWeakPasswordError(err) ? WEAK_PASSWORD_MESSAGE : (err.message || 'Error al cambiar contraseña'));
    } finally {
      setChangingPw(false);
    }
  };

  const updatePreference = (key: 'font' | 'color', value: string) => {
    const newPrefs = { ...preferences, [key]: value };
    setPreferences(newPrefs);
    localStorage.setItem('portal_preferences', JSON.stringify(newPrefs));
    applyPreferences(newPrefs);
  };

  const formatValue = (key: string, value: any, fmt?: string) => {
    if (!value) return '—';
    if (fmt === 'currency') return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
    if (fmt === 'date') return value;
    if (fmt === 'time') return String(value).substring(0, 5);
    return value;
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  const { percentage, missing } = calculateCompletion(employee);
  const avatarUrl = employee?.avatar_url;
  const ineUrl = employee?.archivo_identificacion_url;
  const comprobanteUrl = (employee as any)?.comprobante_domicilio_url;

  const getProgressColor = () => {
    if (percentage >= 100) return 'text-green-600';
    if (percentage >= 70) return 'text-primary';
    if (percentage >= 40) return 'text-yellow-600';
    return 'text-destructive';
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <InstallAppButton portal="portal" />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="relative group">
            <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-muted border-2 border-primary/20 overflow-hidden flex items-center justify-center">
              {avatarUrl ? (
                <PrivateImage bucket="employee_avatars" src={avatarUrl} alt="Avatar" className="h-full w-full object-cover" />
              ) : (
                <User className="h-7 w-7 sm:h-8 sm:w-8 text-muted-foreground" />
              )}
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="absolute inset-0 rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
            >
              <Camera className="h-5 w-5 text-white" />
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
          </div>
          <div>
            <h1 className="text-lg sm:text-2xl font-bold text-foreground">Mi Perfil</h1>
            <p className="text-xs sm:text-sm text-muted-foreground">Consulta y actualiza tu información</p>
          </div>
        </div>
        <Dialog open={pwDialogOpen} onOpenChange={setPwDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="shrink-0 w-full sm:w-auto">
              <KeyRound className="h-4 w-4 mr-2" />
              Cambiar contraseña
            </Button>
          </DialogTrigger>
          <DialogContent onOpenAutoFocus={e => e.preventDefault()}>
            <DialogHeader>
              <DialogTitle>Cambiar mi contraseña</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Nueva contraseña</Label>
                <PasswordInput value={pwForm.password} onChange={e => setPwForm(f => ({ ...f, password: e.target.value }))} placeholder="Mínimo 8 caracteres" onFocus={e => setTimeout(() => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300)} />
              </div>
              <div className="space-y-2">
                <Label>Confirmar contraseña</Label>
                <PasswordInput value={pwForm.confirm} onChange={e => setPwForm(f => ({ ...f, confirm: e.target.value }))} placeholder="Repetir contraseña" onFocus={e => setTimeout(() => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300)} />
              </div>
              <p className="text-xs text-muted-foreground">Debe incluir mayúsculas, minúsculas y un número o carácter especial.</p>
              <Button className="w-full" onClick={handleChangePassword} disabled={changingPw}>
                {changingPw ? 'Actualizando...' : 'Actualizar contraseña'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Kudos recibidos */}
      {kudosEnabled && <MyKudosSection />}

      {/* ═══════ PROFILE COMPLETION ═══════ */}
      <Card className={percentage < 100 ? 'border-primary/30 bg-primary/5' : 'border-green-500/30 bg-green-50'}>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              {percentage >= 100 ? (
                <CheckCircle2 className="h-5 w-5 text-green-600" />
              ) : (
                <AlertCircle className="h-5 w-5 text-primary" />
              )}
              <span className="font-semibold text-foreground">
                {percentage >= 100 ? '¡Perfil completo!' : 'Completa tu perfil'}
              </span>
            </div>
            <span className={`text-2xl font-bold ${getProgressColor()}`}>
              {percentage}%
            </span>
          </div>
          <Progress value={percentage} className="h-3 mb-3" />
          {percentage < 100 && missing.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {missing.map(f => (
                <span key={f.key} className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-background border text-xs text-muted-foreground">
                  <AlertCircle className="h-3 w-3" />
                  {f.label}
                </span>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ═══════ DOCUMENTS ═══════ */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Mis Documentos
          </CardTitle>
          <CardDescription>Sube tu identificación oficial y comprobante de domicilio</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* INE */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border bg-background">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${ineUrl ? 'bg-green-100 text-green-700' : 'bg-muted text-muted-foreground'}`}>
                {ineUrl ? <CheckCircle2 className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
              </div>
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">INE / Identificación oficial</p>
                <p className="text-xs text-muted-foreground">
                  {ineUrl ? 'Documento cargado ✓' : 'Pendiente de cargar'}
                </p>
              </div>
            </div>
            <Button
              variant={ineUrl ? 'outline' : 'default'}
              size="sm"
              className="shrink-0 w-full sm:w-auto"
              onClick={() => ineInputRef.current?.click()}
              disabled={uploadingINE}
            >
              {uploadingINE ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent mr-2" />
              ) : (
                <Upload className="h-4 w-4 mr-2" />
              )}
              {ineUrl ? 'Reemplazar' : 'Subir'}
            </Button>
            <input ref={ineInputRef} type="file" accept="image/*,.pdf" onChange={handleINEUpload} className="hidden" />
          </div>

          {/* Comprobante de domicilio */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border bg-background">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${comprobanteUrl ? 'bg-green-100 text-green-700' : 'bg-muted text-muted-foreground'}`}>
                {comprobanteUrl ? <CheckCircle2 className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
              </div>
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">Comprobante de domicilio</p>
                <p className="text-xs text-muted-foreground">
                  {comprobanteUrl ? 'Documento cargado ✓' : 'Pendiente de cargar'}
                </p>
              </div>
            </div>
            <Button
              variant={comprobanteUrl ? 'outline' : 'default'}
              size="sm"
              className="shrink-0 w-full sm:w-auto"
              onClick={() => comprobanteInputRef.current?.click()}
              disabled={uploadingComprobante}
            >
              {uploadingComprobante ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent mr-2" />
              ) : (
                <Upload className="h-4 w-4 mr-2" />
              )}
              {comprobanteUrl ? 'Reemplazar' : 'Subir'}
            </Button>
            <input ref={comprobanteInputRef} type="file" accept="image/*,.pdf" onChange={handleComprobanteUpload} className="hidden" />
          </div>
        </CardContent>
      </Card>

      {/* ═══════ READ-ONLY INFO ═══════ */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <User className="h-4 w-4" />
            Información laboral
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {READ_ONLY_FIELDS.map(f => (
              <div key={f.key}>
                <p className="text-xs text-muted-foreground">{f.label}</p>
                <p className="font-medium text-sm text-foreground">
                  {formatValue(f.key, employee?.[f.key], f.format)}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ═══════ EDITABLE INFO ═══════ */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Información personal (editable)</CardTitle>
          <CardDescription>Completa todos los campos para alcanzar el 100% de tu perfil</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {EDITABLE_FIELDS.map(f => (
              <div key={f.key} className="space-y-1.5">
                <Label className="text-xs">{f.label}</Label>
                <Input
                  type={f.type}
                  value={editData[f.key] || ''}
                  onChange={e => setEditData(d => ({ ...d, [f.key]: e.target.value }))}
                  onFocus={e => setTimeout(() => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300)}
                />
              </div>
            ))}
          </div>
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </Button>
        </CardContent>
      </Card>

      {/* ═══════ PERSONALIZATION ═══════ */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Palette className="h-4 w-4" />
            Personalización del portal
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Type className="h-4 w-4 text-muted-foreground" />
              <Label className="text-sm font-medium">Tipografía</Label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FONT_OPTIONS.map(font => (
                <button
                  key={font.key}
                  onClick={() => updatePreference('font', font.key)}
                  className={`p-3 rounded-lg border-2 text-center transition-all ${
                    preferences.font === font.key
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/40'
                  }`}
                  style={{ fontFamily: font.fontFamily }}
                >
                  <span className="text-sm font-medium">{font.label}</span>
                  <p className="text-xs text-muted-foreground mt-1" style={{ fontFamily: font.fontFamily }}>Aa Bb Cc</p>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-muted-foreground" />
              <Label className="text-sm font-medium">Color de acento</Label>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {COLOR_OPTIONS.map(color => (
                <button
                  key={color.key}
                  onClick={() => updatePreference('color', color.key)}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 transition-all ${
                    preferences.color === color.key
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/40'
                  }`}
                >
                  <div
                    className="h-8 w-8 rounded-full border-2 border-white shadow-md"
                    style={{ backgroundColor: `hsl(${color.hsl})` }}
                  />
                  <span className="text-xs font-medium">{color.label}</span>
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default PortalProfile;
