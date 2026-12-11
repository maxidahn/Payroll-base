import { useGiro } from '@/lib/empresa';
import { isAguinaldoPeriod } from '../../supabase/functions/_shared/aguinaldo';
import { useCachedRead } from '@/hooks/useCachedRead';
import { SwitchRow, MobileSaveBar } from '@/components/settings/SettingsForm';
import { RecordList } from '@/components/admin/RecordList';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { QuickSheet, QuickDetails } from '@/components/admin/QuickSheet';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/admin/PageHeader';
import { useConfirm } from '@/hooks/useConfirm';
import { PrivateImage } from '@/components/PrivateImage';
import { openPrivateFile, storagePath } from '@/lib/privateStorage';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Settings as SettingsIcon, Building2, FileText, Eye, Upload, Plus, Edit, Trash2, Users, Key, UserPlus, Download, UserX, Megaphone, BookOpen, Image, Mail, Clock, Receipt, Briefcase, MapPin, QrCode, CheckCircle, XCircle, Palette, ToggleLeft, Package, MessageSquare, Sparkles , ChevronRight, ArrowLeft, MoreHorizontal, Landmark } from 'lucide-react';
import EmpresaSettings from '@/components/settings/EmpresaSettings';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { invalidateSucursales } from '@/lib/appCache';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { parseISO } from 'date-fns';
import AppearanceSettings from '@/components/settings/AppearanceSettings';
import WelcomeEmailEditor from '@/components/settings/WelcomeEmailEditor';
import PopupSettings from '@/components/settings/PopupSettings';
import SupplySettings from '@/components/settings/SupplySettings';
import MenuItemsSettings from '@/components/settings/MenuItemsSettings';
import HolidaysSettings from '@/components/settings/HolidaysSettings';
import FeedbackQRSettings from '@/components/settings/FeedbackQRSettings';
import KudosSettings from '@/components/settings/KudosSettings';
import LeaderChecklistSettings from '@/components/settings/LeaderChecklistSettings';
import Academia from '@/components/academia/Academia';
import { GraduationCap } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { PORTAL_RECEIPTS_KEY } from '@/hooks/usePortalReceipts';

interface Sucursal {
  id: string;
  nombre: string;
  direccion: string | null;
  telefono: string | null;
  iniciales: string | null;
  activo: boolean;
  latitud: number | null;
  longitud: number | null;
  radio_metros: number | null;
  qr_code: string | null;
  incidencias_en_recibo_desde?: string | null;
}

interface TipoContratacion {
  id: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
}

interface UserWithRole {
  id: string;
  email: string;
  created_at: string;
  role: 'admin' | 'hr' | 'employee' | 'compras' | null;
  role_id?: string;
  nickname?: string | null;
}

const PortalFeaturesToggle = () => {
  const queryClient = useQueryClient();
  const [showRecibos, setShowRecibos] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const reload = useCachedRead('portal_show_recibos', async () => {
    const { data } = await supabase.from('configuraciones').select('valor').eq('clave', 'portal_show_recibos').maybeSingle();
    return data ?? null;
  }, (data) => {
    if (data) setShowRecibos(data.valor === 'true');
    setLoading(false);
  }, () => setLoading(false));

  const handleToggle = async (value: boolean) => {
    const previous = !value;
    setShowRecibos(value);
    setSaving(true);
    try {
      const { data: existing } = await supabase.from('configuraciones').select('id').eq('clave', 'portal_show_recibos').maybeSingle();
      const { error } = existing
        ? await supabase.from('configuraciones').update({ valor: String(value) }).eq('clave', 'portal_show_recibos')
        : await supabase.from('configuraciones').insert({ clave: 'portal_show_recibos', valor: String(value), descripcion: 'Mostrar sección Mis Recibos en portal de empleado' });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: PORTAL_RECEIPTS_KEY });
      void reload().catch(() => {});
      toast.success(value ? 'Mis Recibos activado en el portal' : 'Mis Recibos desactivado en el portal');
    } catch (error) {
      console.error('Error saving portal setting:', error);
      // Revertir el interruptor: el guardado falló, no mostrar éxito falso
      setShowRecibos(previous);
      toast.error('No se pudo guardar el cambio. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return null;

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex items-center gap-2">
          <ToggleLeft className="h-5 w-5 text-primary" />
          <div>
            <CardTitle>Funcionalidades del Portal</CardTitle>
            <CardDescription>Activa o desactiva secciones visibles para los empleados</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <SwitchRow className="rounded-lg border border-border p-3" label="Mis Recibos" description="Permite a los empleados ver y descargar sus recibos de nómina">
          <button
            type="button" role="switch" aria-checked={showRecibos}
            onClick={() => handleToggle(!showRecibos)}
            disabled={saving}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${showRecibos ? 'bg-primary' : 'bg-input'}`}
          >
            <span className={`pointer-events-none block h-5 w-5 rounded-full bg-background shadow-elev-sm ring-0 transition-transform ${showRecibos ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </SwitchRow>
      </CardContent>
    </Card>
  );
};

const NotificationEmailsConfig = () => {
  const [emails, setEmails] = useState('');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const reload = useCachedRead('notification_emails', async () => {
    const { data } = await supabase.from('configuraciones').select('valor').eq('clave', 'notification_emails').maybeSingle();
    return data ?? null;
  }, (data) => {
    if (data) setEmails(data.valor);
    setLoaded(true);
  }, () => setLoaded(true));

  const handleSave = async () => {
    setSaving(true);
    const { data: existing } = await supabase.from('configuraciones').select('id').eq('clave', 'notification_emails').maybeSingle();
    if (existing) {
      await supabase.from('configuraciones').update({ valor: emails }).eq('clave', 'notification_emails');
    } else {
      await supabase.from('configuraciones').insert({ clave: 'notification_emails', valor: emails, descripcion: 'Correos que reciben notificaciones de nuevas solicitudes (separados por coma)' });
    }
    void reload().catch(() => {});
    toast.success('Correos de notificación guardados');
    setSaving(false);
  };

  if (!loaded) return null;

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Mail className="h-5 w-5 text-primary" />
          <CardTitle>Notificaciones por Email</CardTitle>
        </div>
        <CardDescription>
          Recibe un correo cuando un empleado envía una nueva solicitud (vacaciones, adelantos, faltas, etc.)
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>Correos destinatarios</Label>
          <Input className="admin-field rounded-lg"
            value={emails}
            onChange={e => setEmails(e.target.value)}
            placeholder="admin@empresa.com, rh@empresa.com"
          />
          <p className="text-xs text-muted-foreground">Separa varios correos con coma</p>
        </div>
        <MobileSaveBar className="lg:justify-start">
          <Button className="admin-touch w-full rounded-lg lg:w-auto" onClick={handleSave} disabled={saving} size="sm">
            {saving ? 'Guardando...' : 'Guardar'}
          </Button>
        </MobileSaveBar>
      </CardContent>
    </Card>
  );
};

const Settings = () => {
  const confirm = useConfirm();
  const { isAdmin } = useAuth();
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [tiposContratacion, setTiposContratacion] = useState<TipoContratacion[]>([]);
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'cards' | 'compact'>('table');
  const [tolerancia, setTolerancia] = useState('15');
  const [loading, setLoading] = useState(true);
  // Sección activa en la URL (?seccion=) para que recargar o volver atrás no la pierda
  const giro = useGiro();
  const [settingsParams, setSettingsParams] = useSearchParams();
  const sectionParam = settingsParams.get('seccion');
  const settingsTab = sectionParam ?? (isAdmin ? 'ficha' : 'empresa');
  const setSettingsTab = (v: string) => setSettingsParams(prev => { const n = new URLSearchParams(prev); n.set('seccion', v); return n; });
  const [quickUser, setQuickUser] = useState<any>(null);
  const roleLabel = (r?: string | null) => r === 'admin' ? 'Administrador' : r === 'hr' ? 'Recursos Humanos' : r === 'compras' ? 'Compras (externo)' : r === 'employee' ? 'Empleado' : 'Sin rol';
  const closeSection = () => setSettingsParams(prev => { const n = new URLSearchParams(prev); n.delete('seccion'); return n; });


  // User management state
  const [editingUser, setEditingUser] = useState<UserWithRole | null>(null);
  const [userDialog, setUserDialog] = useState(false);
  const [newUserDialog, setNewUserDialog] = useState(false);
  const [passwordDialog, setPasswordDialog] = useState(false);
  const [newUserForm, setNewUserForm] = useState({ email: '', password: '', confirmPassword: '', role: 'hr' as 'admin' | 'hr' | 'employee' });
  const [passwordForm, setPasswordForm] = useState({ newPassword: '', confirmPassword: '' });
  const [savingUser, setSavingUser] = useState(false);
  const [deletingUser, setDeletingUser] = useState<string | null>(null);

  // Sucursal form state
  const [sucursalDialog, setSucursalDialog] = useState(false);
  const [editingSucursal, setEditingSucursal] = useState<Sucursal | null>(null);
  const [sucursalForm, setSucursalForm] = useState({ nombre: '', direccion: '', telefono: '', iniciales: '', incidencias_en_recibo_desde: '' });

  // GPS/QR config state
  const [editingGps, setEditingGps] = useState<string | null>(null);
  const [coordsForm, setCoordsForm] = useState({ latitud: '', longitud: '', radio_metros: '150' });

  // Tipo contratación form state
  const [tipoDialog, setTipoDialog] = useState(false);
  const [editingTipo, setEditingTipo] = useState<TipoContratacion | null>(null);
  const [tipoForm, setTipoForm] = useState({ nombre: '', descripcion: '' });

  const onLoadError = (error: unknown) => {
    console.error('Error loading data:', error);
    toast.error('Error al cargar configuraciones');
    setLoading(false);
  };

  // Lecturas con caché: mismas consultas; al volver a Configuración se muestra lo último leído y se actualiza en segundo plano.
  const reloadGeneral = useCachedRead('general', async () => {
      // Consultas independientes en paralelo: una sola espera en vez de cinco
      const [sucursalesRes, tiposRes, configRes, tolRes] = await Promise.all([
        supabase.from('sucursales').select('*').order('nombre'),
        supabase.from('tipos_contratacion').select('*').order('nombre'),
        supabase.from('configuraciones').select('valor').eq('clave', 'payroll_view_mode').maybeSingle(),
        supabase.from('configuraciones').select('valor').eq('clave', 'tolerancia_entrada_minutos').maybeSingle(),
      ]);

      if (sucursalesRes.error) throw sucursalesRes.error;
      if (tiposRes.error) throw tiposRes.error;
      if (configRes.error) throw configRes.error;
      return { sucursales: sucursalesRes.data || [], tipos: tiposRes.data || [], config: configRes.data ?? null, tol: tolRes.data ?? null };
    }, ({ sucursales, tipos, config, tol }) => {
      setSucursales(sucursales);
      setTiposContratacion(tipos);
      if (config) {
        setViewMode(config.valor as 'table' | 'cards' | 'compact');
      }
      if (tol) {
        setTolerancia(tol.valor);
      }
      setLoading(false);
    }, onLoadError);

  const onUsersError = (error: unknown) => {
    console.error('Error loading users:', error);
    toast.error('Error al cargar usuarios');
  };
  const reloadUsers = useCachedRead(`users:${isAdmin ? 'admin' : 'none'}`, async () => {
      if (!isAdmin) return null;
      const { data, error } = await supabase.functions.invoke('list-users');
      if (error) throw error;
      return (data?.users as UserWithRole[] | undefined) ?? null;
    }, (list) => {
      if (list) {
        setUsers(list);
      }
    }, onUsersError);

  const loadUsers = async () => {
    try { await reloadUsers(); } catch (error) { onUsersError(error); }
  };

  const loadData = async () => {
    try {
      await reloadGeneral();
      if (isAdmin) {
        await loadUsers();
      }
    } catch (error) {
      onLoadError(error);
    }
  };

  const handleSaveSucursal = async () => {
    try {
      if (!sucursalForm.nombre.trim()) {
        toast.error('El nombre es requerido');
        return;
      }
      if (!sucursalForm.iniciales.trim() || sucursalForm.iniciales.length !== 3) {
        toast.error('Las iniciales deben tener exactamente 3 caracteres');
        return;
      }
      if (editingSucursal) {
        const { error } = await supabase
          .from('sucursales')
          .update({ nombre: sucursalForm.nombre, direccion: sucursalForm.direccion || null, telefono: sucursalForm.telefono || null, iniciales: sucursalForm.iniciales.toUpperCase(), incidencias_en_recibo_desde: sucursalForm.incidencias_en_recibo_desde || null })
          .eq('id', editingSucursal.id);
        if (error) throw error;
        invalidateSucursales();
      toast.success('Sucursal actualizada');
      } else {
        const { error } = await supabase
          .from('sucursales')
          .insert({ nombre: sucursalForm.nombre, direccion: sucursalForm.direccion || null, telefono: sucursalForm.telefono || null, iniciales: sucursalForm.iniciales.toUpperCase(), incidencias_en_recibo_desde: sucursalForm.incidencias_en_recibo_desde || null });
        if (error) throw error;
        invalidateSucursales();
      toast.success('Sucursal creada');
      }
      setSucursalDialog(false);
      setEditingSucursal(null);
      setSucursalForm({ nombre: '', direccion: '', telefono: '', iniciales: '', incidencias_en_recibo_desde: '' });
      loadData();
    } catch (error: any) {
      toast.error(error.message || 'Error al guardar sucursal');
    }
  };

  const handleDeleteSucursal = async (id: string) => {
    if (!await confirm('¿Estás seguro de eliminar esta sucursal?')) return;
    try {
      const { error } = await supabase.from('sucursales').delete().eq('id', id);
      if (error) throw error;
      invalidateSucursales();
      toast.success('Sucursal eliminada');
      loadData();
    } catch (error: any) {
      toast.error(error.message || 'Error al eliminar sucursal');
    }
  };

  const handleSaveTipo = async () => {
    try {
      if (!tipoForm.nombre.trim()) {
        toast.error('El nombre es requerido');
        return;
      }
      if (editingTipo) {
        const { error } = await supabase.from('tipos_contratacion').update({ nombre: tipoForm.nombre, descripcion: tipoForm.descripcion || null }).eq('id', editingTipo.id);
        if (error) throw error;
        toast.success('Tipo de contratación actualizado');
      } else {
        const { error } = await supabase.from('tipos_contratacion').insert({ nombre: tipoForm.nombre, descripcion: tipoForm.descripcion || null });
        if (error) throw error;
        toast.success('Tipo de contratación creado');
      }
      setTipoDialog(false);
      setEditingTipo(null);
      setTipoForm({ nombre: '', descripcion: '' });
      loadData();
    } catch (error: any) {
      toast.error(error.message || 'Error al guardar tipo de contratación');
    }
  };

  const handleDeleteTipo = async (id: string) => {
    if (!await confirm('¿Estás seguro de eliminar este tipo de contratación?')) return;
    try {
      const { error } = await supabase.from('tipos_contratacion').delete().eq('id', id);
      if (error) throw error;
      toast.success('Tipo de contratación eliminado');
      loadData();
    } catch (error: any) {
      toast.error(error.message || 'Error al eliminar tipo de contratación');
    }
  };

  const handleViewModeChange = async (mode: 'table' | 'cards' | 'compact') => {
    try {
      const { data: existing } = await supabase.from('configuraciones').select('id').eq('clave', 'payroll_view_mode').maybeSingle();
      if (existing) {
        const { error } = await supabase.from('configuraciones').update({ valor: mode }).eq('clave', 'payroll_view_mode');
        if (error) throw error;
      } else {
        const { error } = await supabase.from('configuraciones').insert({ clave: 'payroll_view_mode', valor: mode, descripcion: 'Modo de visualización de nómina: table, cards, compact' });
        if (error) throw error;
      }
      setViewMode(mode);
      void reloadGeneral().catch(() => {});
      toast.success('Modo de visualización actualizado');
    } catch (error: any) {
      toast.error('Error al actualizar modo de visualización');
    }
  };

  const handleUpdateNickname = async (roleId: string | undefined, nickname: string) => {
    if (!roleId) {
      toast.error('El usuario debe tener un rol asignado para guardar un apodo');
      return;
    }
    try {
      const { error } = await supabase.from('user_roles').update({ nickname: nickname || null }).eq('id', roleId);
      if (error) throw error;
      toast.success('Apodo actualizado');
      loadUsers();
    } catch (error: any) {
      toast.error('Error al actualizar apodo');
    }
  };

  const handleChangeUserRole = async (userId: string, newRole: 'admin' | 'hr' | 'employee' | 'compras', roleId?: string) => {
    try {
      if (roleId) {
        const { error } = await supabase.from('user_roles').update({ role: newRole }).eq('id', roleId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('user_roles').insert({ user_id: userId, role: newRole });
        if (error) throw error;
      }
      toast.success('Rol actualizado exitosamente');
      loadUsers();
    } catch (error: any) {
      toast.error(error.message || 'Error al actualizar rol');
    }
  };

  const handleDeleteUserRole = async (roleId: string) => {
    if (!await confirm('¿Estás seguro de eliminar el rol de este usuario?')) return;
    try {
      const { error } = await supabase.from('user_roles').delete().eq('id', roleId);
      if (error) throw error;
      toast.success('Rol eliminado');
      loadUsers();
    } catch (error: any) {
      toast.error(error.message || 'Error al eliminar rol');
    }
  };

  const handleCreateUser = async () => {
    try {
      if (!newUserForm.email.trim()) { toast.error('El email es requerido'); return; }
      if (!newUserForm.password || newUserForm.password.length < 8) { toast.error('La contraseña debe tener al menos 8 caracteres'); return; }
      const hasUpperCase = /[A-Z]/.test(newUserForm.password);
      const hasLowerCase = /[a-z]/.test(newUserForm.password);
      const hasNumber = /[0-9]/.test(newUserForm.password);
      const hasSpecial = /[^A-Za-z0-9]/.test(newUserForm.password);
      if (!(hasUpperCase && hasLowerCase && (hasNumber || hasSpecial))) {
        toast.error('La contraseña debe incluir mayúsculas, minúsculas, y un número o carácter especial');
        return;
      }
      if (newUserForm.password !== newUserForm.confirmPassword) { toast.error('Las contraseñas no coinciden'); return; }
      setSavingUser(true);
      const { data, error } = await supabase.functions.invoke('create-user', {
        body: { email: newUserForm.email, password: newUserForm.password, role: newUserForm.role },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success('Usuario creado exitosamente');
      setNewUserDialog(false);
      setNewUserForm({ email: '', password: '', confirmPassword: '', role: 'hr' });
      loadUsers();
    } catch (error: any) {
      toast.error(error.message || 'Error al crear usuario');
    } finally {
      setSavingUser(false);
    }
  };

  const handleUpdatePassword = async () => {
    try {
      if (!editingUser) return;
      if (!passwordForm.newPassword || passwordForm.newPassword.length < 8) { toast.error('La contraseña debe tener al menos 8 caracteres'); return; }
      const hasUpperCase = /[A-Z]/.test(passwordForm.newPassword);
      const hasLowerCase = /[a-z]/.test(passwordForm.newPassword);
      const hasNumber = /[0-9]/.test(passwordForm.newPassword);
      const hasSpecial = /[^A-Za-z0-9]/.test(passwordForm.newPassword);
      if (!(hasUpperCase && hasLowerCase && (hasNumber || hasSpecial))) {
        toast.error('La contraseña debe incluir mayúsculas, minúsculas, y un número o carácter especial');
        return;
      }
      if (passwordForm.newPassword !== passwordForm.confirmPassword) { toast.error('Las contraseñas no coinciden'); return; }
      setSavingUser(true);
      const { data, error } = await supabase.functions.invoke('update-user', {
        body: { userId: editingUser.id, password: passwordForm.newPassword },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success('Contraseña actualizada exitosamente');
      setPasswordDialog(false);
      setEditingUser(null);
      setPasswordForm({ newPassword: '', confirmPassword: '' });
    } catch (error: any) {
      toast.error(error.message || 'Error al actualizar contraseña');
    } finally {
      setSavingUser(false);
    }
  };

  const openChangePassword = (user: UserWithRole) => {
    setEditingUser(user);
    setPasswordForm({ newPassword: '', confirmPassword: '' });
    setPasswordDialog(true);
  };

  const handleDeleteUser = async (userId: string, email: string) => {
    if (!await confirm(`¿Estás seguro de eliminar al usuario ${email}? Esta acción eliminará el usuario completamente del sistema y no se puede deshacer.`)) return;
    try {
      setDeletingUser(userId);
      const { data, error } = await supabase.functions.invoke('delete-user', { body: { userId } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Usuario ${email} eliminado exitosamente`);
      loadUsers();
    } catch (error: any) {
      toast.error(error.message || 'Error al eliminar usuario');
    } finally {
      setDeletingUser(null);
    }
  };

  const openEditSucursal = (sucursal: Sucursal) => {
    setEditingSucursal(sucursal);
    setSucursalForm({ nombre: sucursal.nombre, direccion: sucursal.direccion || '', telefono: sucursal.telefono || '', iniciales: sucursal.iniciales || '', incidencias_en_recibo_desde: sucursal.incidencias_en_recibo_desde || '' });
    setSucursalDialog(true);
  };

  const openEditTipo = (tipo: TipoContratacion) => {
    setEditingTipo(tipo);
    setTipoForm({ nombre: tipo.nombre, descripcion: tipo.descripcion || '' });
    setTipoDialog(true);
  };

  const openNewSucursal = () => {
    setEditingSucursal(null);
    setSucursalForm({ nombre: '', direccion: '', telefono: '', iniciales: '', incidencias_en_recibo_desde: '' });
    setSucursalDialog(true);
  };

  const openNewTipo = () => {
    setEditingTipo(null);
    setTipoForm({ nombre: '', descripcion: '' });
    setTipoDialog(true);
  };

  const handleSaveCoords = async (sucursalId: string) => {
    const { error } = await supabase
      .from('sucursales')
      .update({
        latitud: parseFloat(coordsForm.latitud),
        longitud: parseFloat(coordsForm.longitud),
        radio_metros: parseInt(coordsForm.radio_metros) || 150,
      })
      .eq('id', sucursalId);

    if (error) {
      toast.error('Error al guardar coordenadas');
    } else {
      toast.success('Coordenadas guardadas');
      setEditingGps(null);
      loadData();
    }
  };

  const downloadQR = async (sucursal: any) => {
    if (!sucursal.qr_code) {
      toast.error('Esta sucursal no tiene código QR');
      return;
    }
    try {
      const { default: QRCode } = await import('qrcode');
      const qrDataUrl = await QRCode.toDataURL(sucursal.qr_code, {
        width: 400,
        margin: 2,
        color: { dark: '#000000', light: '#ffffff' },
      });
      const link = document.createElement('a');
      link.download = `QR-${sucursal.nombre}.png`;
      link.href = qrDataUrl;
      link.click();
      toast.success(`QR de ${sucursal.nombre} descargado`);
    } catch {
      toast.error('Error al generar QR');
    }
  };

  const settingsGroups: { label: string; items: { value: string; label: string; icon: typeof Building2; desc?: string }[] }[] = [
    {
      label: 'Ayuda',
      items: [{ value: 'academia', label: 'Academia', icon: GraduationCap, desc: 'Guías de uso de la app' }],
    },
    {
      label: 'Empresa',
      items: [
        ...(isAdmin ? [{ value: 'ficha', label: 'Ficha de la empresa', icon: Landmark, desc: 'Nombre, logo, domicilio, teléfono, dominio y color' }] : []),
        { value: 'empresa', label: 'Sucursales y contratos', icon: Building2, desc: 'Sucursales, GPS, QR, contratos y tolerancia' },
        { value: 'feriados', label: 'Días feriados', icon: Clock, desc: 'Días no laborables' },
      ],
    },
    {
      label: 'Nómina',
      items: [{ value: 'nomina', label: 'Nómina y recibos', icon: Receipt, desc: 'Recibos y opciones de pago' }],
    },
    {
      label: 'Portal del empleado',
      items: [
        { value: 'portal', label: 'Anuncios y popups', icon: Megaphone, desc: 'Anuncios y avisos del portal' },
        ...(isAdmin ? [{ value: 'comunicacion', label: 'Comunicación', icon: Mail, desc: 'Correos de aviso, popups y bienvenida' }] : []),
        { value: 'kudos', label: 'Reconocimientos', icon: Sparkles, desc: 'Reglas de reconocimientos' },
        { value: 'apariencia', label: 'Apariencia', icon: Palette, desc: 'Colores y tipografía' },
      ],
    },
    {
      label: 'Operación',
      items: [
        { value: 'insumos', label: 'Insumos', icon: Package, desc: 'Catálogo, mínimos y proveedores' },
        { value: 'menu', label: `${giro.catalogo} y precios`, icon: FileText, desc: `${giro.articulo}s y precios para cotizar` },
        { value: 'feedback', label: 'Quejas y sugerencias', icon: MessageSquare, desc: 'QR de quejas por sucursal' },
        ...(isAdmin ? [{ value: 'usuarios', label: 'Usuarios y accesos', icon: Users, desc: 'Cuentas, roles y contraseñas' }] : []),
      ],
    },
  ];


  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando configuraciones...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={<>Configuraciones</>} description={<>Administra las configuraciones del sistema
          </>} leading={<><SettingsIcon className="h-8 w-8 text-primary" /></>} />

      <Tabs value={settingsTab} onValueChange={setSettingsTab} className="w-full">
        <div className="grid items-start gap-6 lg:grid-cols-[224px_1fr]">
          {/* Navegación de secciones: lista en móvil (sin sección abierta) y lateral fija en escritorio */}
          <aside className={`${sectionParam ? 'hidden' : ''} lg:sticky lg:top-4 lg:block`}>
            <nav className="flex flex-col gap-5" aria-label="Secciones de configuración">
              {settingsGroups.map((group) => (
                <div key={group.label} className="flex flex-col gap-1 lg:gap-0.5">
                  <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground lg:text-[10px]">{group.label}</p>
                  <div className="overflow-hidden rounded-xl border border-border bg-card lg:rounded-none lg:border-0 lg:bg-transparent">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = settingsTab === item.value;
                    return (
                      <button key={item.value} type="button" onClick={() => { setSettingsTab(item.value); window.scrollTo({ top: 0 }); }} aria-current={active ? 'true' : undefined}
                        className={`flex min-h-16 w-full items-center gap-3 border-b border-border px-4 text-left transition-colors last:border-0 motion-reduce:transition-none lg:h-9 lg:min-h-0 lg:gap-2.5 lg:rounded-lg lg:border-0 lg:px-2.5 lg:text-[13px] ${active ? 'lg:bg-primary/10 lg:font-semibold lg:text-primary' : 'lg:font-medium lg:text-muted-foreground lg:hover:bg-accent lg:hover:text-foreground'}`}>
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary lg:h-auto lg:w-auto lg:bg-transparent lg:text-inherit"><Icon className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1"><span className="block truncate font-medium lg:font-inherit">{item.label}</span>{item.desc && <span className="block truncate text-xs text-muted-foreground lg:hidden">{item.desc}</span>}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground lg:hidden" aria-hidden="true" />
                      </button>
                    );
                  })}
                  </div>
                </div>
              ))}
            </nav>
          </aside>

          <div className={`min-w-0 ${sectionParam ? '' : 'hidden lg:block'}`}>
            <Button variant="ghost" className="mb-3 h-11 gap-2 rounded-lg px-2 lg:hidden" onClick={closeSection}><ArrowLeft className="h-4 w-4" />Volver a Configuración</Button>


        {/* ═══════ TAB: FICHA DE LA EMPRESA ═══════ */}
        <TabsContent value="ficha" className="space-y-6"><EmpresaSettings /></TabsContent>

        {/* ═══════ TAB: EMPRESA ═══════ */}
        <TabsContent value="empresa" className="space-y-6">
          {/* Sucursales */}
          <Card className="rounded-xl shadow-elev-sm">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  <CardTitle>Sucursales</CardTitle>
                </div>
                {isAdmin && (
                  <Dialog open={sucursalDialog} onOpenChange={setSucursalDialog}>
                    <DialogTrigger asChild>
                      <Button className="admin-touch rounded-lg" onClick={openNewSucursal} size="sm">
                        <Plus className="h-4 w-4 mr-2" />
                        Agregar
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="rounded-xl shadow-elev-lg">
                      <DialogHeader>
                        <DialogTitle>{editingSucursal ? 'Editar' : 'Nueva'} Sucursal</DialogTitle>
                        <DialogDescription>{editingSucursal ? 'Modifica los datos de la sucursal' : 'Agrega una nueva sucursal'}</DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <Label htmlFor="nombre">Nombre *</Label>
                            <Input className="admin-field rounded-lg" id="nombre" value={sucursalForm.nombre} onChange={(e) => setSucursalForm({ ...sucursalForm, nombre: e.target.value })} placeholder="Ej: Sucursal Centro" />
                          </div>
                          <div>
                            <Label htmlFor="iniciales">Iniciales (3 chars) *</Label>
                            <Input className="admin-field rounded-lg" id="iniciales" value={sucursalForm.iniciales} onChange={(e) => setSucursalForm({ ...sucursalForm, iniciales: e.target.value.slice(0, 3) })} placeholder="CEN" maxLength={3} />
                          </div>
                        </div>
                        <div>
                          <Label htmlFor="direccion">Dirección</Label>
                          <Input className="admin-field rounded-lg" id="direccion" value={sucursalForm.direccion} onChange={(e) => setSucursalForm({ ...sucursalForm, direccion: e.target.value })} placeholder="Dirección completa" />
                        </div>
                        <div>
                          <Label htmlFor="telefono">Teléfono</Label>
                          <Input className="admin-field rounded-lg" id="telefono" value={sucursalForm.telefono} onChange={(e) => setSucursalForm({ ...sucursalForm, telefono: e.target.value })} placeholder="55 1234 5678" />
                        </div>
                        <div>
                          <Label htmlFor="incidencias_desde">Recibos con retardos e inasistencias desde</Label>
                          <Input className="admin-field rounded-lg" id="incidencias_desde" type="date" value={sucursalForm.incidencias_en_recibo_desde} onChange={(e) => setSucursalForm({ ...sucursalForm, incidencias_en_recibo_desde: e.target.value })} />
                          <p className="mt-1 text-xs text-muted-foreground">Opcional. Las quincenas que empiezan antes de esta fecha no listan incidencias en el recibo (útil al arrancar el control de asistencia). Vacío: siempre se listan.</p>
                        </div>
                        <div className="flex gap-2 justify-end">
                          <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setSucursalDialog(false)}>Cancelar</Button>
                          <Button className="admin-touch rounded-lg" onClick={handleSaveSucursal}>Guardar</Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}
              </div>
              <CardDescription>Ubicaciones de la empresa</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <RecordList rows={sucursales} rowKey={(x) => x.id} label={(x) => x.nombre} empty="Sin sucursales"
                columns={[
                  { key: 'nombre', label: 'Nombre', value: (x) => x.nombre, className: 'font-medium' },
                  { key: 'iniciales', label: 'Iniciales', value: (x) => x.iniciales, render: (x) => <Badge variant="outline">{x.iniciales || '-'}</Badge> },
                  { key: 'direccion', label: 'Dirección', value: (x) => x.direccion || '-' },
                  { key: 'telefono', label: 'Teléfono', value: (x) => x.telefono || '-' },
                  { key: 'estado', label: 'Estado', value: (x) => x.activo ? 'Activo' : 'Inactivo', render: (x) => <StatusIndicator tone={x.activo ? 'primary' : 'muted'}>{x.activo ? 'Activo' : 'Inactivo'}</StatusIndicator> },
                ]}
                mobile={(x) => <><p className="truncate font-semibold">{x.nombre} <span className="text-xs font-normal text-muted-foreground">{x.iniciales}</span></p><p className="truncate text-xs text-muted-foreground">{x.direccion || 'Sin dirección'}{x.telefono ? ` · ${x.telefono}` : ''}</p><StatusIndicator tone={x.activo ? 'primary' : 'muted'}>{x.activo ? 'Activo' : 'Inactivo'}</StatusIndicator></>}
                actions={isAdmin ? (x) => [{ label: 'Editar', icon: Edit, onClick: () => openEditSucursal(x) }, { label: 'Eliminar', icon: Trash2, destructive: true, onClick: () => handleDeleteSucursal(x.id) }] : undefined}
              />

              {/* GPS & QR Configuration */}
              {isAdmin && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    <h3 className="font-semibold text-sm">Coordenadas GPS y Código QR</h3>
                  </div>
                  {sucursales.map((s) => (
                    <div key={s.id} className="rounded-lg border border-border p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="font-medium text-sm text-foreground">{s.nombre}</span>
                        <Button variant="outline" size="sm" onClick={() => downloadQR(s)} className="gap-1.5 admin-touch">
                          <QrCode className="h-3.5 w-3.5" />
                          <Download className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">QR</span>
                        </Button>
                      </div>
                      {editingGps === s.id ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <Label className="text-xs">Latitud</Label>
                              <Input className="admin-field rounded-lg" type="number" step="any" value={coordsForm.latitud} onChange={(e) => setCoordsForm(f => ({ ...f, latitud: e.target.value }))} placeholder="20.6597" />
                            </div>
                            <div>
                              <Label className="text-xs">Longitud</Label>
                              <Input className="admin-field rounded-lg" type="number" step="any" value={coordsForm.longitud} onChange={(e) => setCoordsForm(f => ({ ...f, longitud: e.target.value }))} placeholder="-103.3496" />
                            </div>
                            <div>
                              <Label className="text-xs">Radio (m)</Label>
                              <Input className="admin-field rounded-lg" type="number" value={coordsForm.radio_metros} onChange={(e) => setCoordsForm(f => ({ ...f, radio_metros: e.target.value }))} />
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Button className="admin-touch rounded-lg" size="sm" onClick={() => handleSaveCoords(s.id)}>Guardar</Button>
                            <Button className="admin-touch rounded-lg" size="sm" variant="outline" onClick={() => setEditingGps(null)}>Cancelar</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="text-sm text-muted-foreground">
                            {s.latitud && s.longitud ? (
                              <span className="flex items-center gap-1.5">
                                <CheckCircle className="h-3.5 w-3.5 text-primary" />
                                {s.latitud}, {s.longitud} — Radio: {s.radio_metros || 150}m
                              </span>
                            ) : (
                              <span className="flex items-center gap-1.5">
                                <XCircle className="h-3.5 w-3.5 text-destructive" />
                                Sin coordenadas configuradas
                              </span>
                            )}
                          </div>
                          <Button className="admin-touch rounded-lg" size="sm" variant="ghost" onClick={() => {
                            setEditingGps(s.id);
                            setCoordsForm({
                              latitud: s.latitud?.toString() || '',
                              longitud: s.longitud?.toString() || '',
                              radio_metros: (s.radio_metros || 150).toString(),
                            });
                          }}>
                            Editar
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tipos de contratación */}
          <Card className="rounded-xl shadow-elev-sm">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-5 w-5 text-primary" />
                  <CardTitle>Tipos de Contratación</CardTitle>
                </div>
                {isAdmin && (
                  <Dialog open={tipoDialog} onOpenChange={setTipoDialog}>
                    <DialogTrigger asChild>
                      <Button className="admin-touch rounded-lg" onClick={openNewTipo} size="sm">
                        <Plus className="h-4 w-4 mr-2" />
                        Agregar
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="rounded-xl shadow-elev-lg">
                      <DialogHeader>
                        <DialogTitle>{editingTipo ? 'Editar' : 'Nuevo'} Tipo de Contratación</DialogTitle>
                        <DialogDescription>{editingTipo ? 'Modifica los datos' : 'Agrega un nuevo tipo'}</DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div>
                          <Label htmlFor="tipo-nombre">Nombre *</Label>
                          <Input className="admin-field rounded-lg" id="tipo-nombre" value={tipoForm.nombre} onChange={(e) => setTipoForm({ ...tipoForm, nombre: e.target.value })} placeholder="Ej: Tiempo Completo" />
                        </div>
                        <div>
                          <Label htmlFor="tipo-descripcion">Descripción</Label>
                          <Textarea className="admin-field rounded-lg" id="tipo-descripcion" value={tipoForm.descripcion} onChange={(e) => setTipoForm({ ...tipoForm, descripcion: e.target.value })} placeholder="Descripción del tipo" rows={3} />
                        </div>
                        <div className="flex gap-2 justify-end">
                          <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setTipoDialog(false)}>Cancelar</Button>
                          <Button className="admin-touch rounded-lg" onClick={handleSaveTipo}>Guardar</Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}
              </div>
              <CardDescription>Modalidades de contratación disponibles</CardDescription>
            </CardHeader>
            <CardContent>
              <RecordList rows={tiposContratacion} rowKey={(x) => x.id} label={(x) => x.nombre} empty="Sin tipos de contratación"
                columns={[
                  { key: 'nombre', label: 'Nombre', value: (x) => x.nombre, className: 'font-medium' },
                  { key: 'descripcion', label: 'Descripción', value: (x) => x.descripcion || '-' },
                  { key: 'estado', label: 'Estado', value: (x) => x.activo ? 'Activo' : 'Inactivo', render: (x) => <StatusIndicator tone={x.activo ? 'primary' : 'muted'}>{x.activo ? 'Activo' : 'Inactivo'}</StatusIndicator> },
                ]}
                mobile={(x) => <><p className="truncate font-semibold">{x.nombre}</p><p className="line-clamp-2 text-xs text-muted-foreground">{x.descripcion || 'Sin descripción'}</p><StatusIndicator tone={x.activo ? 'primary' : 'muted'}>{x.activo ? 'Activo' : 'Inactivo'}</StatusIndicator></>}
                actions={isAdmin ? (x) => [{ label: 'Editar', icon: Edit, onClick: () => openEditTipo(x) }, { label: 'Eliminar', icon: Trash2, destructive: true, onClick: () => handleDeleteTipo(x.id) }] : undefined}
              />
            </CardContent>
          </Card>

          {/* Tolerancia de entrada */}
          <Card className="rounded-xl shadow-elev-sm">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-primary" />
                <CardTitle>Tolerancia de Entrada</CardTitle>
              </div>
              <CardDescription>Minutos de gracia antes de considerar una llegada como tarde</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                <Select value={tolerancia} onValueChange={async (val) => {
                  try {
                    const { data: existing } = await supabase.from('configuraciones').select('id').eq('clave', 'tolerancia_entrada_minutos').maybeSingle();
                    if (existing) {
                      await supabase.from('configuraciones').update({ valor: val }).eq('clave', 'tolerancia_entrada_minutos');
                    } else {
                      await supabase.from('configuraciones').insert({ clave: 'tolerancia_entrada_minutos', valor: val, descripcion: 'Minutos de tolerancia antes de marcar llegada tarde' });
                    }
                    setTolerancia(val);
                    void reloadGeneral().catch(() => {});
                    toast.success('Tolerancia actualizada');
                  } catch {
                    toast.error('Error al actualizar tolerancia');
                  }
                }}>
                  <SelectTrigger className="w-40 admin-touch admin-field">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-elev-lg">
                    <SelectItem value="0">0 minutos</SelectItem>
                    <SelectItem value="5">5 minutos</SelectItem>
                    <SelectItem value="10">10 minutos</SelectItem>
                    <SelectItem value="15">15 minutos</SelectItem>
                    <SelectItem value="20">20 minutos</SelectItem>
                    <SelectItem value="30">30 minutos</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-sm text-muted-foreground">
                  Actualmente: <span className="font-medium text-foreground">{tolerancia} minutos</span>
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════ TAB: NÓMINA ═══════ */}
        <TabsContent value="nomina" className="space-y-6">
          <Card className="rounded-xl shadow-elev-sm">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Eye className="h-5 w-5 text-primary" />
                <CardTitle>Visualización de Nómina</CardTitle>
              </div>
              <CardDescription>Selecciona cómo quieres ver la página de nómina</CardDescription>
            </CardHeader>
            <CardContent>
              <RadioGroup value={viewMode} onValueChange={(value) => handleViewModeChange(value as any)}>
                <div className="space-y-3">
                  <div className="flex items-center space-x-3 p-4 border rounded-lg hover:bg-muted/50 cursor-pointer">
                    <RadioGroupItem value="table" id="table" />
                    <Label htmlFor="table" className="flex-1 cursor-pointer">
                      <div className="font-medium">Modo Tabla</div>
                      <div className="text-sm text-muted-foreground">Vista detallada en formato de tabla con todas las columnas</div>
                    </Label>
                  </div>
                  <div className="flex items-center space-x-3 p-4 border rounded-lg hover:bg-muted/50 cursor-pointer">
                    <RadioGroupItem value="cards" id="cards" />
                    <Label htmlFor="cards" className="flex-1 cursor-pointer">
                      <div className="font-medium">Modo Tarjetas</div>
                      <div className="text-sm text-muted-foreground">Vista en tarjetas individuales con información resumida</div>
                    </Label>
                  </div>
                  <div className="flex items-center space-x-3 p-4 border rounded-lg hover:bg-muted/50 cursor-pointer">
                    <RadioGroupItem value="compact" id="compact" />
                    <Label htmlFor="compact" className="flex-1 cursor-pointer">
                      <div className="font-medium">Modo Compacto</div>
                      <div className="text-sm text-muted-foreground">Vista minimalista con información esencial</div>
                    </Label>
                  </div>
                </div>
              </RadioGroup>
            </CardContent>
          </Card>

          <Card className="rounded-xl shadow-elev-sm">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Download className="h-5 w-5 text-primary" />
                <CardTitle>Reporte de Quincenas por Empleado</CardTitle>
              </div>
              <CardDescription>Genera un reporte Excel con todas las quincenas pagadas a cada empleado activo</CardDescription>
            </CardHeader>
            <CardContent>
              <PayrollReportButton />
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════ TAB: PORTAL ═══════ */}
        <TabsContent value="portal" className="space-y-6">
          {isAdmin && <PortalFeaturesToggle />}
          {isAdmin && <AnnouncementsManager />}
          {isAdmin && <DocumentsManager />}
          <LeaderChecklistSettings />
        </TabsContent>

        {/* ═══════ TAB: APARIENCIA ═══════ */}
        <TabsContent value="apariencia" className="space-y-6">
          <AppearanceSettings />
        </TabsContent>

        {/* ═══════ TAB: INSUMOS ═══════ */}
        <TabsContent value="insumos" className="space-y-6">
          <SupplySettings />
        </TabsContent>

        <TabsContent value="menu" className="space-y-6">
          <MenuItemsSettings />
        </TabsContent>

        <TabsContent value="feriados" className="space-y-6">
          <HolidaysSettings />
        </TabsContent>

        <TabsContent value="feedback" className="space-y-6">
          <FeedbackQRSettings />
        </TabsContent>

        <TabsContent value="kudos" className="space-y-6">
          <KudosSettings />
        </TabsContent>

        <TabsContent value="academia" className="space-y-6">
          <Academia />
        </TabsContent>



        {/* ═══════ TAB: USUARIOS ═══════ */}
        {isAdmin && (
          <TabsContent value="usuarios" className="space-y-6">
            <Card className="rounded-xl shadow-elev-sm">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-primary" />
                    <CardTitle>Gestión de Usuarios</CardTitle>
                  </div>
                  <Dialog open={newUserDialog} onOpenChange={setNewUserDialog}>
                    <DialogTrigger asChild>
                      <Button className="admin-touch rounded-lg" size="sm">
                        <UserPlus className="h-4 w-4 mr-2" />
                        Nuevo Usuario
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="rounded-xl shadow-elev-lg">
                      <DialogHeader>
                        <DialogTitle>Crear Nuevo Usuario</DialogTitle>
                        <DialogDescription>Crea un nuevo usuario con acceso al sistema</DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div>
                          <Label htmlFor="new-email">Email *</Label>
                          <Input className="admin-field rounded-lg" id="new-email" type="email" value={newUserForm.email} onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })} placeholder="usuario@ejemplo.com" />
                        </div>
                        <div>
                          <Label htmlFor="new-password">Contraseña *</Label>
                          <PasswordInput className="admin-field rounded-lg" id="new-password" value={newUserForm.password} onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })} placeholder="Mínimo 8 caracteres" />
                        </div>
                        <div>
                          <Label htmlFor="confirm-password">Confirmar Contraseña *</Label>
                          <PasswordInput className="admin-field rounded-lg" id="confirm-password" value={newUserForm.confirmPassword} onChange={(e) => setNewUserForm({ ...newUserForm, confirmPassword: e.target.value })} placeholder="Repetir contraseña" />
                        </div>
                        <div>
                          <Label htmlFor="new-role">Rol *</Label>
                          <Select value={newUserForm.role} onValueChange={(value) => setNewUserForm({ ...newUserForm, role: value as any })}>
                            <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Seleccionar rol" /></SelectTrigger>
                            <SelectContent className="rounded-xl shadow-elev-lg">
                              <SelectItem value="admin">Administrador</SelectItem>
                              <SelectItem value="hr">Recursos Humanos</SelectItem>
                              <SelectItem value="compras">Compras (externo)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex gap-2 justify-end">
                          <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setNewUserDialog(false)}>Cancelar</Button>
                          <Button className="admin-touch rounded-lg" onClick={handleCreateUser} disabled={savingUser}>{savingUser ? 'Creando...' : 'Crear Usuario'}</Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
                <CardDescription>Administra los usuarios del sistema y sus roles</CardDescription>
              </CardHeader>
              <CardContent>
                <RecordList rows={users.filter((u) => u.role !== 'employee')} rowKey={(u) => u.id} label={(u) => u.email} empty="Sin usuarios" onRowClick={(u) => setQuickUser(u)}
                  columns={[
                    { key: 'email', label: 'Email', value: (u) => u.email, className: 'font-medium' },
                    { key: 'nick', label: 'Apodo/Nombre', value: (u) => u.nickname || '' , render: (u) => u.nickname || <span className="text-muted-foreground">Sin apodo</span> },
                    { key: 'rol', label: 'Rol', value: (u) => roleLabel(u.role), render: (u) => <StatusIndicator tone={u.role === 'admin' ? 'primary' : u.role ? 'warm' : 'muted'}>{roleLabel(u.role)}</StatusIndicator> },
                    { key: 'alta', label: 'Fecha de Registro', value: (u) => u.created_at, render: (u) => <span className="tabular-nums">{new Date(u.created_at).toLocaleDateString('es-MX')}</span> },
                  ]}
                  mobile={(u) => <><p className="truncate font-semibold">{u.nickname || u.email}</p>{u.nickname && <p className="truncate text-xs text-muted-foreground">{u.email}</p>}<StatusIndicator tone={u.role === 'admin' ? 'primary' : u.role ? 'warm' : 'muted'}>{roleLabel(u.role)}</StatusIndicator></>}
                />
                <QuickSheet open={!!quickUser} onClose={() => setQuickUser(null)} title={quickUser?.nickname || quickUser?.email} description={quickUser?.nickname ? quickUser.email : undefined}>
                  {quickUser && (() => { const user = quickUser; return <div className="mt-6 space-y-5">
                    <div className="space-y-2"><Label htmlFor="quick-nick">Apodo/Nombre</Label>
                      <Input id="quick-nick" className="h-11 rounded-lg text-base lg:text-sm" placeholder="Sin apodo" defaultValue={user.nickname || ''}
                        onBlur={(e) => { const val = e.target.value.trim(); if (val !== (user.nickname || '')) handleUpdateNickname(user.role_id, val); }}
                        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></div>
                    <div className="space-y-2"><Label>Rol</Label>
                      <Select value={user.role || 'none'} onValueChange={(value) => { if (value === 'none') return; handleChangeUserRole(user.id, value as any, user.role_id); setQuickUser(null); }}>
                        <SelectTrigger className="h-11 rounded-lg text-base lg:text-sm"><SelectValue placeholder="Seleccionar rol" /></SelectTrigger>
                        <SelectContent className="rounded-xl shadow-elev-lg">
                          <SelectItem value="none" disabled>Sin rol asignado</SelectItem>
                          <SelectItem value="admin">Administrador</SelectItem>
                          <SelectItem value="hr">Recursos Humanos</SelectItem>
                          <SelectItem value="compras">Compras (externo)</SelectItem>
                          <SelectItem value="employee">Empleado</SelectItem>
                        </SelectContent>
                      </Select></div>
                    <QuickDetails items={[['Fecha de registro', <span className="tabular-nums">{new Date(user.created_at).toLocaleDateString('es-MX')}</span>]]} />
                    <Button variant="outline" className="h-11 w-full gap-2 rounded-lg" onClick={() => { setQuickUser(null); openChangePassword(user); }}><Key className="h-4 w-4" />Cambiar contraseña</Button>
                    <div className="space-y-2 border-t border-destructive/30 pt-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-destructive">Acciones delicadas</p>
                      {user.role_id && <Button variant="outline" className="h-11 w-full gap-2 rounded-lg border-destructive/40 text-destructive hover:text-destructive" onClick={async () => { await handleDeleteUserRole(user.role_id!); setQuickUser(null); }}><Trash2 className="h-4 w-4" />Quitar rol</Button>}
                      <Button variant="destructive" className="h-11 w-full gap-2 rounded-lg" disabled={deletingUser === user.id} onClick={async () => { await handleDeleteUser(user.id, user.email); setQuickUser(null); }}><UserX className="h-4 w-4" />Eliminar usuario del sistema</Button>
                    </div>
                  </div>; })()}
                </QuickSheet>
              </CardContent>
            </Card>

            <Dialog open={passwordDialog} onOpenChange={setPasswordDialog}>
              <DialogContent className="rounded-xl shadow-elev-lg">
                <DialogHeader>
                  <DialogTitle>Cambiar Contraseña</DialogTitle>
                  <DialogDescription>Cambia la contraseña de {editingUser?.email}</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="new-pass">Nueva Contraseña *</Label>
                    <PasswordInput className="admin-field rounded-lg" id="new-pass" value={passwordForm.newPassword} onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} placeholder="Mínimo 8 caracteres" />
                  </div>
                  <div>
                    <Label htmlFor="confirm-new-pass">Confirmar Contraseña *</Label>
                    <PasswordInput className="admin-field rounded-lg" id="confirm-new-pass" value={passwordForm.confirmPassword} onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} placeholder="Repetir contraseña" />
                  </div>
                  <div className="flex gap-2 justify-end">
                    <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setPasswordDialog(false)}>Cancelar</Button>
                    <Button className="admin-touch rounded-lg" onClick={handleUpdatePassword} disabled={savingUser}>{savingUser ? 'Actualizando...' : 'Actualizar Contraseña'}</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </TabsContent>
        )}

        {/* ═══════ TAB: COMUNICACIÓN ═══════ */}
        {isAdmin && (
          <TabsContent value="comunicacion" className="space-y-6">
            <NotificationEmailsConfig />
            <PopupSettings />
            <WelcomeEmailEditor />
          </TabsContent>
        )}
          </div>
        </div>
      </Tabs>

    </div>
  );
};

// ═══════════════════════════════════════════════════
// Payroll Report Button (extracted from inline)
// ═══════════════════════════════════════════════════
const PayrollReportButton = () => {
  const handleExport = async () => {
    try {
      toast.info('Generando reporte...');

      const { data: employees, error: empError } = await supabase
        .from('employees')
        .select('id, nombre, apellido, fecha_ingreso, sucursal')
        .eq('activo', true)
        .order('nombre');

      if (empError) throw empError;
      if (!employees || employees.length === 0) {
        toast.error('No hay empleados activos');
        return;
      }

      const { data: payrolls, error: payError } = await supabase
        .from('payroll')
        .select('employee_id, periodo, total_pagar, fecha_inicio, aguinaldo')
        .in('employee_id', employees.map(e => e.id))
        .order('fecha_inicio', { ascending: true });

      if (payError) throw payError;

      const getPeriodoActual = (): string => {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1;
        const day = now.getDate();
        const quincena = day <= 15 ? 'Q1' : 'Q2';
        return `${year}-${String(month).padStart(2, '0')}-${quincena}`;
      };

      const generarPeriodosDesde = (fechaIngreso: string): string[] => {
        const periodos: string[] = [];
        const ingreso = parseISO(fechaIngreso);
        const periodoActual = getPeriodoActual();
        const [yearActual, mesActual, qActual] = periodoActual.split('-');

        let year = ingreso.getFullYear();
        let month = ingreso.getMonth() + 1;
        const diaIngreso = ingreso.getDate();
        let quincena = diaIngreso <= 15 ? 1 : 2;

        while (true) {
          const periodoStr = `${year}-${String(month).padStart(2, '0')}-Q${quincena}`;
          periodos.push(periodoStr);
          if (year === parseInt(yearActual) && month === parseInt(mesActual) && `Q${quincena}` === qActual) break;
          if (quincena === 1) { quincena = 2; } else { quincena = 1; month++; if (month > 12) { month = 1; year++; } }
          if (periodos.length > 100) break;
        }
        return periodos;
      };

      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Quincenas por Empleado');
      worksheet.columns = [
        { header: 'Empleado', key: 'empleado', width: 30 },
        { header: 'Sucursal', key: 'sucursal', width: 20 },
        { header: 'Fecha Ingreso', key: 'fecha_ingreso', width: 15 },
        { header: 'Quincena Nro.', key: 'quincena_nro', width: 15 },
        { header: 'Período', key: 'periodo', width: 20 },
        { header: 'Monto', key: 'monto', width: 15 },
      ];

      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true };
      headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
      headerRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' } };
      });

      const payrollsByEmployee = new Map<string, Map<string, typeof payrolls[0]>>();
      payrolls?.forEach(p => {
        if (!payrollsByEmployee.has(p.employee_id)) payrollsByEmployee.set(p.employee_id, new Map());
        payrollsByEmployee.get(p.employee_id)!.set(p.periodo, p);
      });

      const empleadosPorSucursal = new Map<string, typeof employees>();
      employees.forEach(emp => {
        const sucursal = emp.sucursal || 'Sin Sucursal';
        if (!empleadosPorSucursal.has(sucursal)) empleadosPorSucursal.set(sucursal, []);
        empleadosPorSucursal.get(sucursal)!.push(emp);
      });

      const sucursalesOrdenadas = Array.from(empleadosPorSucursal.keys()).sort();
      let granTotal = 0;

      sucursalesOrdenadas.forEach((sucursal, sucursalIdx) => {
        const empleadosSucursal = empleadosPorSucursal.get(sucursal)!;
        let totalSucursal = 0;
        if (sucursalIdx > 0) worksheet.addRow({});

        empleadosSucursal.forEach(emp => {
          const todosLosPeriodos = generarPeriodosDesde(emp.fecha_ingreso);
          const payrollMap = payrollsByEmployee.get(emp.id) || new Map();
          const payrollsEmpleado = payrolls?.filter(p => p.employee_id === emp.id) || [];
          const ultimoQ1 = [...payrollsEmpleado].filter(p => p.periodo.endsWith('Q1')).pop();
          const ultimoQ2 = [...payrollsEmpleado].filter(p => p.periodo.endsWith('Q2')).pop();
          const montoFallbackQ1 = ultimoQ1 ? Number(ultimoQ1.total_pagar) : 0;
          const montoFallbackQ2 = ultimoQ2 ? Number(ultimoQ2.total_pagar) : 0;

          if (todosLosPeriodos.length === 0) {
            worksheet.addRow({ empleado: `${emp.nombre} ${emp.apellido || ''}`.trim(), sucursal: emp.sucursal, fecha_ingreso: emp.fecha_ingreso, quincena_nro: '-', periodo: 'Sin quincenas', monto: 0 });
          } else {
            let quincenaNumero = 1;
            todosLosPeriodos.forEach((periodo, idx) => {
              const payroll = payrollMap.get(periodo);
              const esQ1 = periodo.endsWith('Q1');
              const montoFallback = esQ1 ? montoFallbackQ1 : montoFallbackQ2;
              const monto = payroll ? Number(payroll.total_pagar) : montoFallback;
              totalSucursal += monto;
              worksheet.addRow({
                empleado: idx === 0 ? `${emp.nombre} ${emp.apellido || ''}`.trim() : '',
                sucursal: idx === 0 ? emp.sucursal : '',
                fecha_ingreso: idx === 0 ? emp.fecha_ingreso : '',
                quincena_nro: quincenaNumero,
                periodo,
                monto,
              });
              quincenaNumero++;
              if (isAguinaldoPeriod(periodo) && payroll && Number(payroll.aguinaldo) > 0) {
                const aguinaldoMonto = Number(payroll.aguinaldo);
                totalSucursal += aguinaldoMonto;
                const yearPeriodo = periodo.split('-')[0];
                worksheet.addRow({ empleado: '', sucursal: '', fecha_ingreso: '', quincena_nro: '-', periodo: `12-${yearPeriodo} ${periodo.slice(-2)} - Agui`, monto: aguinaldoMonto });
              }
            });
          }
        });

        const totalRow = worksheet.addRow({ empleado: '', sucursal: '', fecha_ingreso: '', quincena_nro: '', periodo: `Total ${sucursal}`, monto: totalSucursal });
        totalRow.font = { bold: true };
        totalRow.getCell('monto').numFmt = '$#,##0.00';
        granTotal += totalSucursal;
      });

      worksheet.addRow({});
      const grandTotalRow = worksheet.addRow({ empleado: '', sucursal: '', fecha_ingreso: '', quincena_nro: '', periodo: 'GRAN TOTAL', monto: granTotal });
      grandTotalRow.font = { bold: true, size: 12 };
      grandTotalRow.getCell('monto').numFmt = '$#,##0.00';

      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber > 1) {
          const montoCell = row.getCell('monto');
          if (typeof montoCell.value === 'number') montoCell.numFmt = '$#,##0.00';
        }
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `reporte_quincenas_${new Date().toISOString().split('T')[0]}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Reporte generado exitosamente');
    } catch (error: any) {
      toast.error(error.message || 'Error al generar reporte');
    }
  };

  return (
    <Button className="admin-touch rounded-lg" onClick={handleExport} variant="outline">
      <Download className="h-4 w-4 mr-2" />
      Generar Reporte Excel
    </Button>
  );
};




// ═══════════════════════════════════════════════════
// Documents Manager Component
// ═══════════════════════════════════════════════════
const DocumentsManager = () => {
  const confirm = useConfirm();
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadForm, setUploadForm] = useState({ title: '', type: 'manual_convivencia' });
  const [file, setFile] = useState<File | null>(null);
  const { user } = useAuth();

  const fetchDocuments = useCachedRead('company_documents', async () => {
    const { data } = await supabase.from('company_documents').select('*').order('created_at', { ascending: false });
    return data || [];
  }, (data) => {
    setDocuments(data);
    setLoading(false);
  }, () => setLoading(false));

  const handleUpload = async () => {
    if (!uploadForm.title.trim()) { toast.error('El título es requerido'); return; }
    if (!file) { toast.error('Selecciona un archivo PDF'); return; }
    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${uploadForm.type}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('company_documents').upload(path, file);
      if (upErr) throw upErr;
      const { error: dbErr } = await supabase.from('company_documents').insert({
        title: uploadForm.title.trim(),
        type: uploadForm.type,
        file_url: path,
        created_by: user?.id,
      });
      if (dbErr) throw dbErr;
      toast.success('Documento subido');
      setDialogOpen(false);
      setUploadForm({ title: '', type: 'manual_convivencia' });
      setFile(null);
      fetchDocuments();
    } catch (err: any) {
      toast.error(err.message || 'Error al subir');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string, fileUrl: string) => {
    if (!await confirm('¿Eliminar este documento?')) return;
    try {
      const path = storagePath(fileUrl, 'company_documents');
      if (path) await supabase.storage.from('company_documents').remove([path]);
      await supabase.from('company_documents').delete().eq('id', id);
      toast.success('Documento eliminado');
      fetchDocuments();
    } catch {
      toast.error('Error al eliminar');
    }
  };

  const manuales = documents.filter(d => d.type === 'manual_convivencia');
  const reglas = documents.filter(d => d.type === 'reglas_sucursal');

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            <CardTitle>Documentos para Empleados</CardTitle>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="admin-touch rounded-lg" size="sm"><Plus className="h-4 w-4 mr-2" />Subir Documento</Button>
            </DialogTrigger>
            <DialogContent className="rounded-xl shadow-elev-lg">
              <DialogHeader>
                <DialogTitle>Subir Documento</DialogTitle>
                <DialogDescription>Los empleados podrán ver y descargar este documento desde su portal</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>Título *</Label>
                  <Input className="admin-field rounded-lg" value={uploadForm.title} onChange={e => setUploadForm(f => ({ ...f, title: e.target.value }))} placeholder="Ej: Manual de convivencia 2026" />
                </div>
                <div>
                  <Label>Tipo *</Label>
                  <Select value={uploadForm.type} onValueChange={v => setUploadForm(f => ({ ...f, type: v }))}>
                    <SelectTrigger className="admin-field rounded-lg"><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl shadow-elev-lg">
                      <SelectItem value="manual_convivencia">Manual de Convivencia</SelectItem>
                      <SelectItem value="reglas_sucursal">Reglas de Sucursal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Archivo PDF *</Label>
                  <Input className="admin-field rounded-lg" type="file" accept=".pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} />
                </div>
                <Button className="w-full admin-touch" onClick={handleUpload} disabled={uploading}>
                  {uploading ? 'Subiendo...' : 'Subir'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
        <CardDescription>Manuales de convivencia y reglas de sucursal visibles para los empleados</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="flex justify-center py-6">
            <div className="h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : (
          <>
            <div>
              <h3 className="text-sm font-semibold text-muted-foreground mb-2">Manuales de Convivencia</h3>
              {manuales.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay manuales</p>
              ) : (
                <div className="space-y-2">
                  {manuales.map(d => (
                    <div key={d.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        <span className="text-sm font-medium">{d.title}</span>
                      </div>
                      <div className="flex gap-1">
                        <Button className="admin-touch rounded-lg" variant="ghost" size="sm" onClick={() => openPrivateFile(d.file_url, 'company_documents')}><Eye className="h-4 w-4" /></Button>
                        <Button className="admin-touch rounded-lg" variant="ghost" size="sm" onClick={() => handleDelete(d.id, d.file_url)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-muted-foreground mb-2">Reglas de Sucursal</h3>
              {reglas.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay reglas</p>
              ) : (
                <div className="space-y-2">
                  {reglas.map(d => (
                    <div key={d.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        <span className="text-sm font-medium">{d.title}</span>
                      </div>
                      <div className="flex gap-1">
                        <Button className="admin-touch rounded-lg" variant="ghost" size="sm" onClick={() => openPrivateFile(d.file_url, 'company_documents')}><Eye className="h-4 w-4" /></Button>
                        <Button className="admin-touch rounded-lg" variant="ghost" size="sm" onClick={() => handleDelete(d.id, d.file_url)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};

// ═══════════════════════════════════════════════════
// Announcements Manager Component
// ═══════════════════════════════════════════════════
const AnnouncementsManager = () => {
  const confirm = useConfirm();
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [sucursales, setSucursales] = useState<{ id: string; nombre: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<any>(null);
  const [form, setForm] = useState({ title: '', content: '', active: true, sucursal: 'todas' });
  const [imageFile, setImageFile] = useState<File | null>(null);

  const fetchData = useCachedRead('announcements', async () => {
    const [{ data: annData }, { data: sucData }] = await Promise.all([
      supabase.from('company_announcements').select('*').order('created_at', { ascending: false }),
      supabase.from('sucursales').select('id, nombre').eq('activo', true).order('nombre'),
    ]);
    return { annData: annData || [], sucData: sucData || [] };
  }, ({ annData, sucData }) => {
    setAnnouncements(annData);
    setSucursales(sucData);
    setLoading(false);
  }, () => setLoading(false));

  const openNew = () => {
    setEditingAnnouncement(null);
    setForm({ title: '', content: '', active: true, sucursal: 'todas' });
    setImageFile(null);
    setDialogOpen(true);
  };

  const openEdit = (ann: any) => {
    setEditingAnnouncement(ann);
    setForm({ title: ann.title || '', content: ann.content || '', active: ann.active ?? true, sucursal: ann.sucursal || 'todas' });
    setImageFile(null);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.title.trim()) { toast.error('El título es requerido'); return; }
    setSaving(true);
    try {
      let imageUrl = editingAnnouncement?.image_url || null;
      if (imageFile) {
        const ext = imageFile.name.split('.').pop();
        const path = `anuncio-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from('announcement_images').upload(path, imageFile);
        if (upErr) throw upErr;
        imageUrl = path;
      }
      const payload = {
        title: form.title.trim(),
        content: form.content.trim() || null,
        active: form.active,
        sucursal: form.sucursal === 'todas' ? null : form.sucursal,
        image_url: imageUrl,
      };
      if (editingAnnouncement) {
        const { error } = await supabase.from('company_announcements').update(payload).eq('id', editingAnnouncement.id);
        if (error) throw error;
        toast.success('Anuncio actualizado');
      } else {
        const { error } = await supabase.from('company_announcements').insert(payload);
        if (error) throw error;
        toast.success('Anuncio creado');
      }
      setDialogOpen(false);
      setImageFile(null);
      fetchData();
    } catch (err: any) {
      toast.error(err.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!await confirm('¿Eliminar este anuncio?')) return;
    try {
      const { error } = await supabase.from('company_announcements').delete().eq('id', id);
      if (error) throw error;
      toast.success('Anuncio eliminado');
      fetchData();
    } catch {
      toast.error('Error al eliminar');
    }
  };

  const handleToggleActive = async (id: string, active: boolean) => {
    try {
      const { error } = await supabase.from('company_announcements').update({ active: !active }).eq('id', id);
      if (error) throw error;
      fetchData();
    } catch {
      toast.error('Error al actualizar');
    }
  };

  if (loading) {
    return <div className="flex justify-center py-6"><div className="h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;
  }

  return (
    <>
      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-primary" />
              <CardTitle>Anuncios para Empleados</CardTitle>
            </div>
            <Button className="admin-touch rounded-lg" size="sm" onClick={openNew}>
              <Plus className="h-4 w-4 mr-2" />
              Nuevo Anuncio
            </Button>
          </div>
          <CardDescription>Anuncios visibles en el dashboard del portal de empleados</CardDescription>
        </CardHeader>
        <CardContent>
          {announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">No hay anuncios creados</p>
          ) : (
            <div className="space-y-3">
              {announcements.map((ann) => (
                <div key={ann.id} className="flex items-start justify-between p-4 border rounded-lg gap-4">
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{ann.title}</span>
                      <Badge variant={ann.active ? 'default' : 'secondary'}>{ann.active ? 'Activo' : 'Inactivo'}</Badge>
                      <Badge variant="outline">{ann.sucursal || 'Todas las sucursales'}</Badge>
                    </div>
                    {ann.content && <p className="text-sm text-muted-foreground line-clamp-2">{ann.content}</p>}
                    {ann.image_url && <PrivateImage bucket="announcement_images" src={ann.image_url} alt="" className="mt-1 rounded max-h-16 object-cover" />}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button className="admin-touch rounded-lg" variant="ghost" size="sm" onClick={() => handleToggleActive(ann.id, ann.active)} title={ann.active ? 'Desactivar' : 'Activar'}><Eye className="h-4 w-4" /></Button>
                    <Button className="admin-touch rounded-lg" variant="ghost" size="sm" onClick={() => openEdit(ann)}><Edit className="h-4 w-4" /></Button>
                    <Button className="admin-touch rounded-lg" variant="ghost" size="sm" onClick={() => handleDelete(ann.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle>{editingAnnouncement ? 'Editar' : 'Nuevo'} Anuncio</DialogTitle>
            <DialogDescription>{editingAnnouncement ? 'Modifica el anuncio existente' : 'Crea un nuevo anuncio para el portal'}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Título *</Label>
              <Input className="admin-field rounded-lg" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ej: Junta general el viernes" maxLength={200} />
            </div>
            <div>
              <Label>Contenido</Label>
              <Textarea className="admin-field rounded-lg" value={form.content} onChange={e => setForm(f => ({ ...f, content: e.target.value }))} placeholder="Mensaje para los empleados..." rows={4} maxLength={2000} />
            </div>
            <div>
              <Label>Sucursal</Label>
              <Select value={form.sucursal} onValueChange={v => setForm(f => ({ ...f, sucursal: v }))}>
                <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Seleccionar sucursal" /></SelectTrigger>
                <SelectContent className="rounded-xl shadow-elev-lg">
                  <SelectItem value="todas">Todas las sucursales</SelectItem>
                  {sucursales.map(s => (<SelectItem key={s.id} value={s.nombre}>{s.nombre}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Imagen (opcional)</Label>
              <Input className="admin-field rounded-lg" type="file" accept="image/*" onChange={e => setImageFile(e.target.files?.[0] ?? null)} />
              {editingAnnouncement?.image_url && !imageFile && (
                <PrivateImage bucket="announcement_images" src={editingAnnouncement.image_url} alt="Imagen actual" className="mt-2 rounded-lg max-h-24 object-cover" />
              )}
              {imageFile && <p className="text-xs text-muted-foreground mt-1">📷 {imageFile.name}</p>}
            </div>
            <div className="flex items-center gap-3">
              <input type="checkbox" checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} className="h-4 w-4" id="ann-active" />
              <Label htmlFor="ann-active">Anuncio activo</Label>
            </div>
            <div className="flex gap-2 justify-end">
              <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button className="admin-touch rounded-lg" onClick={handleSave} disabled={saving}>{saving ? 'Guardando...' : editingAnnouncement ? 'Actualizar' : 'Crear Anuncio'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default Settings;
