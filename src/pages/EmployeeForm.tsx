import { useGiro } from '@/lib/empresa';
import { pendingAguinaldo } from '../../supabase/functions/_shared/aguinaldo';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageHeader } from '@/components/admin/PageHeader';
import { useConfirm } from '@/hooks/useConfirm';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PrivateImage } from '@/components/PrivateImage';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { getSucursalesActivas } from '@/lib/appCache';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
// Tabs removed — form is now a single scrollable page with sections
import { toast } from 'sonner';
import { ArrowLeft, Download, FileText, Loader2, KeyRound, UserPlus, Mail, User, Briefcase, DollarSign, Phone, Heart, CreditCard, FileCheck, ExternalLink, AlertCircle as AlertCircleIcon, Trash2, Pencil, Upload } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { validateEmployeeData } from '@/lib/validations/employee';
import { useAuth } from '@/contexts/AuthContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ProcessingOverlay } from '@/components/ui/processing-overlay';

const EmployeeForm = () => {
  const giro = useGiro();
  const confirm = useConfirm();
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const isEdit = !!id;

  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEdit);
  const [downloadingFile, setDownloadingFile] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [archivoIdentificacionUrl, setArchivoIdentificacionUrl] = useState<string | null>(null);
  const [comprobanteDomicilioUrl, setComprobanteDomicilioUrl] = useState<string | null>(null);
  const [contratoFirmadoUrl, setContratoFirmadoUrl] = useState<string | null>(null);
  const [uploadingContrato, setUploadingContrato] = useState(false);
  const contratoInputRef = useRef<HTMLInputElement | null>(null);
  const [formData, setFormData] = useState({
    employee_number: '',
    nombre: '',
    apellido: '',
    puesto: '',
    sucursal: '',
    tipo_contratacion: 'tiempo completo',
    salario_mensual: '',
    salario_declarado_imss: '',
    bono_productividad: '0',
    bono_puntualidad: '0',
    propinas_promedio: '0',
    bono_ventas: false,
    bono_ventas_porcentaje: '0',
    fecha_ingreso: new Date().toISOString().split('T')[0],
    fecha_fin_contrato: '',
    fecha_nacimiento: '',
    activo: true,
    asistencia_requerida: true,
    puede_generar_cotizaciones: false,
    puede_cargar_compras: false,
    puede_pedir_insumos: false,
    puede_comprar_insumos: false,
    puede_ver_proveedores: false,
    sin_nomina: false,
    es_lider_sucursal: false,
    // Contacto
    email: '',
    telefono: '',
    direccion: '',
    // Identificación
    tipo_identificacion: '',
    numero_identificacion: '',
    // Fiscales
    curp: '',
    // Bancarios
    cuenta_bancaria: '',
    banco: '',
    tarjeta: '',
    banco_tarjeta: '',
    // Contactos de emergencia
    contacto_emergencia_1_nombre: '',
    contacto_emergencia_1_telefono: '',
    contacto_emergencia_1_parentesco: '',
    contacto_emergencia_2_nombre: '',
    contacto_emergencia_2_telefono: '',
    contacto_emergencia_2_parentesco: '',
    // Salud
    estado_salud: '',
    // Otros
    horario: '',
    hora_entrada: '',
    hora_salida: '',
    horarios_por_dia: {} as Record<string, { entrada: string; salida: string }>,
    comentarios: '',
    // Portal access (new employees only)
    portal_email: '',
    portal_password: '',
    portal_confirm_password: '',
  });

  const formatCurrencyDisplay = (value: string): string => {
    // Only format for display, don't force decimals while typing
    const number = value.replace(/[^0-9.]/g, '');
    if (!number) return '';

    // Don't format if user is still typing (ends with . or has incomplete decimal)
    if (number.endsWith('.') || (number.includes('.') && number.split('.')[1]?.length === 1)) {
      const parts = number.split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return `$${parts.join('.')}`;
    }

    const numValue = parseFloat(number);
    if (isNaN(numValue)) return '';

    // Format with thousand separators but preserve user's decimal input
    const parts = number.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');

    if (parts.length > 1) {
      return `$${parts[0]}.${parts[1]}`;
    }
    return `$${parts[0]}`;
  };

  const parseCurrency = (value: string): string => {
    return value.replace(/[$,]/g, '');
  };

  const handleCurrencyChange = (field: string, value: string) => {
    // Remove non-numeric except decimal point
    const cleaned = value.replace(/[^0-9.]/g, '');
    // Prevent multiple decimal points
    const parts = cleaned.split('.');
    const sanitized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
    setFormData({ ...formData, [field]: sanitized });
  };

  const [sucursalesList, setSucursalesList] = useState<string[]>([]);
  const [lastEmployeeNumber, setLastEmployeeNumber] = useState<number | null>(null);

  useEffect(() => {
    getSucursalesActivas().then((data) => {
      setSucursalesList(data.map((s) => s.nombre));
      // Alta nueva: preselecciona la primera sucursal activa.
      setFormData((f) => (f.sucursal || !data.length ? f : { ...f, sucursal: data[0].nombre }));
    });
  }, []);

  useEffect(() => {
    if (isEdit) {
      loadEmployee();
    } else {
      loadNextEmployeeNumber();
    }
  }, [id]);


  const loadNextEmployeeNumber = async () => {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('employee_number')
        .order('employee_number', { ascending: false, nullsFirst: false })
        .limit(1)
        .not('employee_number', 'is', null)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error loading max employee number:', error);
        return;
      }

      const nextNumber = (data?.employee_number || 0) + 1;
      setLastEmployeeNumber(data?.employee_number ?? null);
      setFormData(prev => ({ ...prev, employee_number: nextNumber.toString() }));
    } catch (error) {
      console.error('Error loading next employee number:', error);
    }
  };

  const loadEmployee = async () => {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        console.error('Error loading employee:', error);
        throw error;
      }

      if (data) {
        setFormData({
          employee_number: data.employee_number?.toString() || '',
          nombre: data.nombre || '',
          apellido: data.apellido || '',
          puesto: data.puesto || '',
          sucursal: data.sucursal || '',
          tipo_contratacion: data.tipo_contratacion || 'tiempo completo',
          salario_mensual: data.salario_mensual?.toString() || '',
          salario_declarado_imss: (data as any).salario_declarado_imss?.toString() || '',
          bono_productividad: data.bono_productividad?.toString() || '0',
          bono_puntualidad: data.bono_puntualidad?.toString() || '0',
          propinas_promedio: data.propinas_promedio?.toString() || '0',
          bono_ventas: data.bono_ventas || false,
          bono_ventas_porcentaje: data.bono_ventas_porcentaje?.toString() || '0',
          fecha_ingreso: data.fecha_ingreso || new Date().toISOString().split('T')[0],
          fecha_fin_contrato: (data as any).fecha_fin_contrato || '',
          fecha_nacimiento: data.fecha_nacimiento || '',
          activo: data.activo ?? true,
          asistencia_requerida: (data as any).asistencia_requerida ?? true,
          puede_generar_cotizaciones: (data as any).puede_generar_cotizaciones ?? false,
          puede_cargar_compras: (data as any).puede_cargar_compras ?? false,
          puede_pedir_insumos: (data as any).puede_pedir_insumos ?? false,
          puede_comprar_insumos: (data as any).puede_comprar_insumos ?? false,
          puede_ver_proveedores: (data as any).puede_ver_proveedores ?? false,
          sin_nomina: (data as any).sin_nomina ?? false,
          es_lider_sucursal: (data as any).es_lider_sucursal ?? false,
          // Contacto
          email: data.email || '',
          telefono: data.telefono || '',
          direccion: data.direccion || '',
          // Identificación
          tipo_identificacion: data.tipo_identificacion || '',
          numero_identificacion: data.numero_identificacion || '',
          // Fiscales
          curp: data.curp || '',
          // Bancarios
          cuenta_bancaria: data.cuenta_bancaria || '',
          banco: data.banco || '',
          tarjeta: data.tarjeta || '',
          banco_tarjeta: data.banco_tarjeta || '',
          // Contactos de emergencia
          contacto_emergencia_1_nombre: data.contacto_emergencia_1_nombre || '',
          contacto_emergencia_1_telefono: data.contacto_emergencia_1_telefono || '',
          contacto_emergencia_1_parentesco: data.contacto_emergencia_1_parentesco || '',
          contacto_emergencia_2_nombre: data.contacto_emergencia_2_nombre || '',
          contacto_emergencia_2_telefono: data.contacto_emergencia_2_telefono || '',
          contacto_emergencia_2_parentesco: data.contacto_emergencia_2_parentesco || '',
          // Salud
          estado_salud: data.estado_salud || '',
          // Otros
          horario: data.horario || '',
          hora_entrada: data.hora_entrada ? data.hora_entrada.substring(0, 5) : '',
          hora_salida: data.hora_salida ? data.hora_salida.substring(0, 5) : '',
          horarios_por_dia: (() => {
            const pd = (data as any).horarios_por_dia;
            if (pd && Object.keys(pd).length > 0) return pd;
            // Backward compat: build from global schedule + days
            if (data.hora_entrada && data.horario) {
              const entrada = data.hora_entrada.substring(0, 5);
              const salida = data.hora_salida ? data.hora_salida.substring(0, 5) : '17:00';
              const days = data.horario.split(',').map((d: string) => d.trim()).filter(Boolean);
              const result: Record<string, { entrada: string; salida: string }> = {};
              for (const d of days) result[d] = { entrada, salida };
              return result;
            }
            return {};
          })(),
          comentarios: data.comentarios || '',
          // Portal fields not needed in edit mode
          portal_email: '',
          portal_password: '',
          portal_confirm_password: '',
        });


        // Set archivo identificacion
        setArchivoIdentificacionUrl(data.archivo_identificacion_url || null);
        setComprobanteDomicilioUrl((data as any).comprobante_domicilio_url || null);
        setContratoFirmadoUrl((data as any).contrato_firmado_url || null);
        setAvatarUrl((data as any).avatar_url || null);
      }
    } catch (error: any) {
      console.error('Error loading employee:', error);
      toast.error('Error al cargar el empleado');
      // Si es un error de permisos, redirigir a la lista
      if (error?.code === 'PGRST301' || error?.message?.includes('permission')) {
        console.error('Permission error - redirecting to employees list');
        navigate('/employees');
      }
    } finally {
      setInitialLoading(false);
    }
  };

  const handleDownloadIdentification = async () => {
    if (!archivoIdentificacionUrl) {
      toast.error('No hay archivo de identificación disponible');
      return;
    }

    setDownloadingFile(true);
    try {
      const { data, error } = await supabase.storage
        .from('identificaciones')
        .download(archivoIdentificacionUrl);

      if (error) throw error;

      // Create download link
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = archivoIdentificacionUrl.split('/').pop() || 'identificacion';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success('Archivo descargado');
    } catch (error: any) {
      console.error('Error downloading file:', error);
      toast.error('Error al descargar el archivo');
    } finally {
      setDownloadingFile(false);
    }
  };

  const handleViewDocument = async (storagePath: string) => {
    if (!storagePath) {
      toast.error('Documento no disponible');
      return;
    }
    try {
      const { data, error } = await supabase.storage
        .from('identificaciones')
        .createSignedUrl(storagePath, 60);
      if (error) throw error;
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (error: any) {
      console.error('Error opening document:', error);
      toast.error('Error al abrir el documento');
    }
  };

  const handleViewContrato = async () => {
    if (!contratoFirmadoUrl) return;
    try {
      const { data, error } = await supabase.storage
        .from('contratos_firmados')
        .createSignedUrl(contratoFirmadoUrl, 60);
      if (error) throw error;
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (error: any) {
      console.error('Error opening contract:', error);
      toast.error('Error al abrir el contrato');
    }
  };

  const handleUploadContrato = async (file: File) => {
    if (!id) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('El archivo no puede superar 10MB');
      return;
    }
    setUploadingContrato(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${id}/contrato-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('contratos_firmados')
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { error: dbErr } = await supabase
        .from('employees')
        .update({ contrato_firmado_url: path } as any)
        .eq('id', id);
      if (dbErr) throw dbErr;
      // Remove previous file if existed and is different
      if (contratoFirmadoUrl && contratoFirmadoUrl !== path) {
        await supabase.storage.from('contratos_firmados').remove([contratoFirmadoUrl]);
      }
      setContratoFirmadoUrl(path);
      toast.success('Contrato firmado cargado correctamente');
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Error al subir el contrato');
    } finally {
      setUploadingContrato(false);
    }
  };

  const handleDeleteContrato = async () => {
    if (!id || !contratoFirmadoUrl) return;
    if (!await confirm('¿Eliminar el contrato firmado de este empleado?')) return;
    try {
      await supabase.storage.from('contratos_firmados').remove([contratoFirmadoUrl]);
      const { error } = await supabase
        .from('employees')
        .update({ contrato_firmado_url: null } as any)
        .eq('id', id);
      if (error) throw error;
      setContratoFirmadoUrl(null);
      toast.success('Contrato eliminado');
    } catch (err: any) {
      toast.error(err.message || 'Error al eliminar contrato');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setLoading(true);

    try {
      // Prepare data for validation
      const dataToValidate = {
        employee_number: formData.employee_number ? parseInt(formData.employee_number) : null,
        nombre: formData.nombre,
        apellido: formData.apellido,
        puesto: formData.puesto,
        sucursal: formData.sucursal,
        tipo_contratacion: formData.tipo_contratacion,
        salario_mensual: parseFloat(parseCurrency(formData.salario_mensual)) || 0,
        // Vacío = igual al salario mensual (se guarda sin valor para que siga al salario)
        salario_declarado_imss: parseFloat(parseCurrency(formData.salario_declarado_imss)) || null,
        bono_productividad: parseFloat(parseCurrency(formData.bono_productividad)),
        bono_puntualidad: parseFloat(parseCurrency(formData.bono_puntualidad)),
        propinas_promedio: parseFloat(parseCurrency(formData.propinas_promedio)),
        bono_ventas: formData.bono_ventas,
        bono_ventas_porcentaje: parseFloat(formData.bono_ventas_porcentaje),
        fecha_ingreso: formData.fecha_ingreso,
        fecha_fin_contrato: formData.tipo_contratacion === 'temporal' ? (formData.fecha_fin_contrato || null) : null,
        fecha_nacimiento: formData.fecha_nacimiento || null,
        activo: formData.activo,
        asistencia_requerida: formData.asistencia_requerida,
        puede_generar_cotizaciones: formData.puede_generar_cotizaciones,
        puede_cargar_compras: formData.puede_cargar_compras,
        puede_pedir_insumos: formData.puede_pedir_insumos,
        puede_comprar_insumos: formData.puede_comprar_insumos,
        puede_ver_proveedores: formData.puede_ver_proveedores,
        sin_nomina: formData.sin_nomina,
        es_lider_sucursal: formData.es_lider_sucursal,
        // Contacto
        email: formData.email?.trim() || null,
        telefono: formData.telefono?.trim() || null,
        direccion: formData.direccion?.trim() || null,
        // Identificación
        tipo_identificacion: formData.tipo_identificacion || null,
        numero_identificacion: formData.numero_identificacion?.trim() || null,
        // Fiscales
        curp: formData.curp?.trim().toUpperCase() || null,
        // Bancarios
        cuenta_bancaria: formData.cuenta_bancaria?.trim() || null,
        banco: formData.banco || null,
        tarjeta: formData.tarjeta?.trim() || null,
        banco_tarjeta: formData.banco_tarjeta || null,
        // Contactos de emergencia
        contacto_emergencia_1_nombre: formData.contacto_emergencia_1_nombre?.trim() || null,
        contacto_emergencia_1_telefono: formData.contacto_emergencia_1_telefono?.trim() || null,
        contacto_emergencia_1_parentesco: formData.contacto_emergencia_1_parentesco || null,
        contacto_emergencia_2_nombre: formData.contacto_emergencia_2_nombre?.trim() || null,
        contacto_emergencia_2_telefono: formData.contacto_emergencia_2_telefono?.trim() || null,
        contacto_emergencia_2_parentesco: formData.contacto_emergencia_2_parentesco || null,
        // Salud
        estado_salud: formData.estado_salud?.trim() || null,
        // Otros
        horario: formData.horario || null,
        hora_entrada: (() => {
          const pd = (formData as any).horarios_por_dia;
          if (pd && Object.keys(pd).length > 0) {
            const first = Object.values(pd)[0] as any;
            return first?.entrada || formData.hora_entrada || null;
          }
          return formData.hora_entrada || null;
        })(),
        hora_salida: (() => {
          const pd = (formData as any).horarios_por_dia;
          if (pd && Object.keys(pd).length > 0) {
            const first = Object.values(pd)[0] as any;
            return first?.salida || formData.hora_salida || null;
          }
          return formData.hora_salida || null;
        })(),
        horarios_por_dia: (formData as any).horarios_por_dia && Object.keys((formData as any).horarios_por_dia).length > 0
          ? (formData as any).horarios_por_dia
          : null,
        comentarios: formData.comentarios || null,
      };

      // Validate data
      const validation = validateEmployeeData(dataToValidate);
      if (!validation.success) {
        toast.error((validation as any).error);
        setLoading(false);
        return;
      }

      // Validate sucursal exists and is active (fresh check against DB)
      {
        const { data: sucRow, error: sucErr } = await supabase
          .from('sucursales')
          .select('nombre, activo')
          .eq('nombre', formData.sucursal)
          .maybeSingle();
        if (sucErr) {
          toast.error('No se pudo validar la sucursal. Intenta de nuevo.');
          setLoading(false);
          return;
        }
        if (!sucRow) {
          toast.error(`La sucursal "${formData.sucursal}" no existe. Selecciona una sucursal válida.`);
          setLoading(false);
          return;
        }
        if (!sucRow.activo) {
          toast.error(`La sucursal "${formData.sucursal}" está desactivada. Selecciona una sucursal activa.`);
          setLoading(false);
          return;
        }
      }


      // Validate temporal contract
      if (formData.tipo_contratacion === 'temporal') {
        if (!formData.fecha_fin_contrato) {
          toast.error('La fecha fin del contrato es requerida para contratos temporales');
          setLoading(false);
          return;
        }
        if (formData.fecha_fin_contrato <= formData.fecha_ingreso) {
          toast.error('La fecha fin debe ser posterior a la fecha de ingreso');
          setLoading(false);
          return;
        }
      }

      const employeeData = validation.data as any;

      if (isEdit) {
        // Check if employee is being deactivated
        const wasActive = formData.activo;
        const { data: currentEmployee } = await supabase
          .from('employees')
          .select('activo')
          .eq('id', id)
          .single();

        const { error } = await supabase
          .from('employees')
          .update(employeeData)
          .eq('id', id);

        if (error) throw error;

        // Contrato temporal: recortar nóminas al fin de la relación laboral
        if (employeeData.tipo_contratacion === 'temporal' && employeeData.fecha_fin_contrato) {
          const finContrato: string = employeeData.fecha_fin_contrato;
          // Eliminar nóminas no pagadas que inician después del fin del contrato
          await supabase
            .from('payroll')
            .delete()
            .eq('employee_id', id)
            .eq('pagado', false)
            .gt('fecha_inicio', finContrato);

          // Recortar la quincena que contiene la fecha de fin de contrato
          const { data: partial } = await supabase
            .from('payroll')
            .select('*')
            .eq('employee_id', id)
            .eq('pagado', false)
            .lte('fecha_inicio', finContrato)
            .gt('fecha_fin', finContrato);

          const salarioMensual = Number(employeeData.salario_mensual) || 0;
          const salarioDiario = salarioMensual / 30;

          for (const p of partial || []) {
            const inicio = new Date(p.fecha_inicio + 'T12:00:00');
            const fin = new Date(p.fecha_fin + 'T12:00:00');
            const finEfectivo = new Date(finContrato + 'T12:00:00');
            const diasPeriodo = Math.round((fin.getTime() - inicio.getTime()) / 86400000) + 1;
            const dias = Math.max(0, Math.round((finEfectivo.getTime() - inicio.getTime()) / 86400000) + 1);
            const nuevoSalario = dias >= diasPeriodo
              ? Math.round(salarioMensual / 2)
              : Math.round(salarioDiario * dias);
            await supabase
              .from('payroll')
              .update({
                dias_trabajados: dias,
                salario_quincenal_calculado: nuevoSalario,
                total_pagar:
                  nuevoSalario +
                  Number(p.bonos || 0) +
                  pendingAguinaldo(p) -
                  Number(p.descuentos || 0) -
                  Number(p.adelantos || 0),
              })
              .eq('id', p.id);
          }
        }


        // If employee was deactivated, remove their unpaid future payrolls
        if (currentEmployee?.activo && !employeeData.activo) {
          const today = new Date().toISOString().split('T')[0];
          await supabase
            .from('payroll')
            .delete()
            .eq('employee_id', id)
            .eq('pagado', false)
            .gte('fecha_inicio', today);

          toast.success('Empleado inhabilitado y nóminas futuras eliminadas');
        } else if (!currentEmployee?.activo && employeeData.activo) {
          await supabase.functions.invoke('generate-payrolls', {
            body: { monthsAhead: 6 }
          });
          toast.success('Empleado reactivado y nóminas generadas');
        } else {
          toast.success('Empleado actualizado exitosamente');
        }
      } else {
        // NEW EMPLOYEE: Unified onboarding flow
        // Validate portal credentials
        if (!formData.portal_email?.trim()) {
          toast.error('El email de acceso al portal es requerido para nuevos empleados');
          setLoading(false);
          return;
        }
        if (!formData.portal_password) {
          toast.error('La contraseña temporal es requerida');
          setLoading(false);
          return;
        }
        if (formData.portal_password !== formData.portal_confirm_password) {
          toast.error('Las contraseñas no coinciden');
          setLoading(false);
          return;
        }

        // Call onboard-employee edge function (creates auth user + employee record atomically)
        const { data, error } = await supabase.functions.invoke('onboard-employee', {
          body: {
            nombre: formData.nombre.trim(),
            apellido: formData.apellido?.trim() || null,
            email: formData.portal_email.trim(),
            password: formData.portal_password,
            puesto: formData.puesto.trim(),
            sucursal: formData.sucursal,
            salario_mensual: parseFloat(parseCurrency(formData.salario_mensual)) || 0,
            sin_nomina: formData.sin_nomina,
            puede_comprar_insumos: formData.puede_comprar_insumos,
            puede_ver_proveedores: formData.puede_ver_proveedores,
            puede_pedir_insumos: formData.puede_pedir_insumos,
            tipo_contratacion: formData.tipo_contratacion,
            fecha_ingreso: formData.fecha_ingreso,
            fecha_fin_contrato: formData.tipo_contratacion === 'temporal' ? (formData.fecha_fin_contrato || null) : null,
            employee_number: formData.employee_number ? parseInt(formData.employee_number) : null,
            bono_productividad: parseFloat(parseCurrency(formData.bono_productividad)) || 0,
            bono_puntualidad: parseFloat(parseCurrency(formData.bono_puntualidad)) || 0,
            propinas_promedio: parseFloat(parseCurrency(formData.propinas_promedio)) || 0,
            bono_ventas: formData.bono_ventas,
            bono_ventas_porcentaje: parseFloat(formData.bono_ventas_porcentaje) || 0,
            hora_entrada: (() => {
              const pd = formData.horarios_por_dia;
              if (pd && Object.keys(pd).length > 0) {
                const first = Object.values(pd)[0];
                return first?.entrada || formData.hora_entrada || null;
              }
              return formData.hora_entrada || null;
            })(),
            hora_salida: (() => {
              const pd = formData.horarios_por_dia;
              if (pd && Object.keys(pd).length > 0) {
                const first = Object.values(pd)[0];
                return first?.salida || formData.hora_salida || null;
              }
              return formData.hora_salida || null;
            })(),
            horario: formData.horario || null,
            horarios_por_dia: Object.keys(formData.horarios_por_dia).length > 0 ? formData.horarios_por_dia : null,
          },
        });

        if (error) throw error;
        if (data?.error) throw new Error(data.error);

        // Generate payrolls for the new employee
        await supabase.functions.invoke('generate-payrolls', {
          body: { monthsAhead: 6 }
        });
        toast.success('Empleado creado con acceso al portal y nóminas generadas');
      }

      navigate('/employees');
    } catch (error: any) {
      toast.error(error.message || 'Error al guardar el empleado');
    } finally {
      setLoading(false);
    }
  };

  // Las propinas solo aplican a ciertos giros; si un empleado ya tiene un monto cargado, el campo sigue visible.
  const mostrarPropinas = giro.propinas || (parseFloat(parseCurrency(formData.propinas_promedio)) || 0) > 0;

  if (initialLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando empleado...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={<>{isEdit ? `${formData.nombre}${formData.apellido ? ` ${formData.apellido}` : ''}` : 'Nuevo empleado'}</>} description={<>
{isEdit ? 'Actualiza la información del empleado' : 'Completa los datos del nuevo empleado'}
</>} leading={<><Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Volver a empleados" onClick={() => navigate('/employees')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
{isEdit && (
              <div className="h-14 w-14 rounded-full bg-muted border-2 border-primary/20 overflow-hidden flex items-center justify-center flex-shrink-0">
                {avatarUrl ? (
                  <PrivateImage bucket="employee_avatars" src={avatarUrl} alt="Avatar" className="h-full w-full object-cover" />
                ) : (
                  <User className="h-7 w-7 text-muted-foreground" />
                )}
              </div>
            )}
{isEdit && !formData.activo && (
          <StatusIndicator tone="muted">Inactivo</StatusIndicator>
        )}
{isEdit && formData.activo && !(formData.tipo_contratacion === 'temporal' && formData.fecha_fin_contrato && new Date(formData.fecha_fin_contrato + 'T23:59:59') < new Date()) && (
          <StatusIndicator tone="primary">Activo</StatusIndicator>
        )}
{isEdit && formData.activo && formData.tipo_contratacion === 'temporal' && formData.fecha_fin_contrato && new Date(formData.fecha_fin_contrato + 'T23:59:59') < new Date() && (
          <Badge className="text-sm bg-warm hover:bg-warm">Pausado · Pendiente de pago final</Badge>
        )}</>} actions={<Button form="employee-form" className="hidden h-11 rounded-lg lg:inline-flex" type="submit" disabled={loading}>{loading ? 'Guardando...' : isEdit ? 'Actualizar Empleado' : 'Agregar Empleado'}</Button>} />

      <form id="employee-form" onSubmit={handleSubmit} className="pb-40 lg:pb-0">
        {/* Section navigation stays in the document flow. */}
        <nav aria-label="Secciones del empleado" className="-mx-4 mb-6 max-w-[100vw] overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <div className="flex gap-2 whitespace-nowrap pb-1">
            {[
              { id: 'personal', label: 'Personal', icon: User },
              { id: 'laboral', label: 'Laboral', icon: Briefcase },
              { id: 'horario', label: 'Horario', icon: Briefcase },
              { id: 'compensacion', label: 'Compensación', icon: DollarSign },
              { id: 'emergencia', label: 'Emergencia', icon: Heart },
              { id: 'banco', label: 'Banco', icon: CreditCard },
              ...(isEdit ? [{ id: 'docs', label: 'Documentos', icon: FileCheck }] : []),
            ].map(({ id, label, icon: Icon }) => (
              <a
                key={id}
                href={`#section-${id}`}
                onClick={(e) => {
                  e.preventDefault();
                  const el = document.getElementById(`section-${id}`);
                  if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
                }}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground motion-reduce:transition-none lg:min-h-9"
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </a>
            ))}
          </div>
        </nav>

        <div className="space-y-8">
          {/* ═══════ SECTION: PERSONAL ═══════ */}
          <section id="section-personal" aria-labelledby="h-personal" className="scroll-mt-20 space-y-4">
            <h2 id="h-personal" className="text-lg font-semibold">Datos personales</h2>
            <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle>Datos Personales</CardTitle>
                <CardDescription>Nombre, identificación y fecha de nacimiento</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="nombre">Nombre *</Label>
                    <Input className="admin-field rounded-lg" id="nombre" value={formData.nombre} onChange={(e) => setFormData({ ...formData, nombre: e.target.value })} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="apellido">Apellido *</Label>
                    <Input className="admin-field rounded-lg" id="apellido" value={formData.apellido} onChange={(e) => setFormData({ ...formData, apellido: e.target.value })} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="employee_number">Número de Empleado</Label>
                    <Input className="admin-field rounded-lg" id="employee_number" type="number" value={formData.employee_number} onChange={(e) => setFormData({ ...formData, employee_number: e.target.value })} />
                    {!isEdit && (
                      <p className="text-xs text-muted-foreground">
                        {lastEmployeeNumber
                          ? `El último empleado registrado es el #${lastEmployeeNumber}. Se asignará el #${lastEmployeeNumber + 1}.`
                          : 'Aún no hay empleados con número registrado. Se asignará el #1.'}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="fecha_nacimiento">Fecha de Nacimiento</Label>
                    <Input className="admin-field rounded-lg" id="fecha_nacimiento" type="date" value={formData.fecha_nacimiento} onChange={(e) => setFormData({ ...formData, fecha_nacimiento: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="curp">CURP</Label>
                    <Input className="admin-field rounded-lg" id="curp" value={formData.curp} onChange={(e) => setFormData({ ...formData, curp: e.target.value })} />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Portal Access — only for new employees */}
            {!isEdit && (
              <Card className="shadow-elev-sm border-primary/20 bg-primary/5 rounded-xl">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5 text-primary" />
                    Acceso al Portal
                  </CardTitle>
                  <CardDescription>
                    El empleado podrá acceder al portal inmediatamente para completar su perfil, subir documentos e información personal.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="portal_email">Email de acceso *</Label>
                      <Input className="admin-field rounded-lg"
                        id="portal_email"
                        type="email"
                        value={formData.portal_email}
                        onChange={(e) => setFormData({ ...formData, portal_email: e.target.value })}
                        placeholder="correo@ejemplo.com"
                        required
                      />
                      <p className="text-xs text-muted-foreground">Este será el usuario para iniciar sesión en el portal</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="portal_password">Contraseña temporal *</Label>
                      <PasswordInput className="admin-field rounded-lg"
                        id="portal_password"
                        value={formData.portal_password}
                        onChange={(e) => setFormData({ ...formData, portal_password: e.target.value })}
                        placeholder="Mínimo 8 caracteres"
                        required
                      />
                      <p className="text-xs text-muted-foreground">Mayúsculas, minúsculas y un número o carácter especial</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="portal_confirm_password">Confirmar contraseña *</Label>
                      <PasswordInput className="admin-field rounded-lg"
                        id="portal_confirm_password"
                        value={formData.portal_confirm_password}
                        onChange={(e) => setFormData({ ...formData, portal_confirm_password: e.target.value })}
                        placeholder="Repetir contraseña"
                        required
                      />

                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Phone className="h-5 w-5 text-primary" />
                  Información de Contacto
                </CardTitle>
              </CardHeader>
              <CardContent>
                 <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="telefono">Teléfono</Label>
                    <Input className="admin-field rounded-lg" id="telefono" value={formData.telefono} onChange={(e) => setFormData({ ...formData, telefono: e.target.value })} placeholder="10 dígitos" />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="direccion">Dirección</Label>
                    <Textarea className="admin-field rounded-lg" id="direccion" value={formData.direccion} onChange={(e) => setFormData({ ...formData, direccion: e.target.value })} rows={2} placeholder="Calle, número, colonia, ciudad, estado, CP" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle>Identificación Oficial</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="tipo_identificacion">Tipo de Identificación</Label>
                    <Select value={formData.tipo_identificacion} onValueChange={(value) => setFormData({ ...formData, tipo_identificacion: value })}>
                      <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                      <SelectContent className="rounded-xl shadow-elev-lg">
                        <SelectItem value="INE">INE</SelectItem>
                        <SelectItem value="Pasaporte">Pasaporte</SelectItem>
                        <SelectItem value="Licencia">Licencia de Conducir</SelectItem>
                        <SelectItem value="Otro">Otro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="numero_identificacion">Número de Identificación</Label>
                    <Input className="admin-field rounded-lg" id="numero_identificacion" value={formData.numero_identificacion} onChange={(e) => setFormData({ ...formData, numero_identificacion: e.target.value })} placeholder="Número o clave" />
                  </div>
                </div>
                {isEdit && archivoIdentificacionUrl && (
                  <div className="mt-4 p-4 bg-muted rounded-lg">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
                        <FileText className="h-8 w-8 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="font-medium">Documento de Identificación</p>
                          <p className="truncate text-sm text-muted-foreground">{archivoIdentificacionUrl.split('/').pop()}</p>
                        </div>
                      </div>
                      <Button className="admin-touch rounded-lg" type="button" variant="outline" onClick={handleDownloadIdentification} disabled={downloadingFile}>
                        {downloadingFile ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Download className="h-4 w-4 mr-2" />}
                        Descargar
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
          </section>

          {/* ═══════ SECTION: LABORAL ═══════ */}
          <section id="section-laboral" aria-labelledby="h-laboral" className="scroll-mt-20 space-y-4">
            <h2 id="h-laboral" className="text-lg font-semibold">Puesto, sucursal y horario</h2>
            <div className="space-y-6">
            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle>Puesto y Sucursal</CardTitle>
                <CardDescription>Información del cargo y ubicación</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="puesto">Puesto *</Label>
                    <Input className="admin-field rounded-lg" id="puesto" value={formData.puesto} onChange={(e) => setFormData({ ...formData, puesto: e.target.value })} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sucursal">Sucursal *</Label>
                    <Select value={formData.sucursal} onValueChange={(value) => setFormData({ ...formData, sucursal: value })}>
                      <SelectTrigger className="admin-field rounded-lg"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl shadow-elev-lg">
                        {Array.from(new Set([...sucursalesList, formData.sucursal].filter(Boolean))).map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}{!sucursalesList.includes(s) ? ' (inactiva o inexistente)' : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {formData.sucursal && sucursalesList.length > 0 && !sucursalesList.includes(formData.sucursal) && (
                      <p className="text-xs text-destructive">
                        Esta sucursal ya no está activa. Selecciona una sucursal válida para poder guardar.
                      </p>
                    )}

                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tipo_contratacion">Tipo de Contratación</Label>
                    <Select value={formData.tipo_contratacion} onValueChange={(value) => setFormData({ ...formData, tipo_contratacion: value })}>
                      <SelectTrigger className="admin-field rounded-lg"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl shadow-elev-lg">
                        <SelectItem value="tiempo completo">Tiempo Completo</SelectItem>
                        <SelectItem value="medio tiempo">Medio Tiempo</SelectItem>
                        <SelectItem value="temporal">Temporal</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="fecha_ingreso">
                      {formData.tipo_contratacion === 'temporal' ? 'Fecha de Inicio *' : 'Fecha de Ingreso *'}
                    </Label>
                    <Input className="admin-field rounded-lg" id="fecha_ingreso" type="date" value={formData.fecha_ingreso} onChange={(e) => setFormData({ ...formData, fecha_ingreso: e.target.value })} required />
                  </div>
                  {formData.tipo_contratacion === 'temporal' && (
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="fecha_fin_contrato">Fecha Fin del Contrato *</Label>
                      <Input className="admin-field rounded-lg"
                        id="fecha_fin_contrato"
                        type="date"
                        value={formData.fecha_fin_contrato}
                        min={formData.fecha_ingreso}
                        onChange={(e) => setFormData({ ...formData, fecha_fin_contrato: e.target.value })}
                        required
                      />
                      <p className="text-xs text-muted-foreground">
                        Solo se generarán nóminas hasta la quincena que cubra esta fecha. El empleado quedará en estado <strong>Pausado</strong> tras finalizar y se marcará como <strong>Inactivo</strong> al pagar la última nómina.
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <div id="section-horario" className="scroll-mt-20" />
            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle>Horario de Trabajo *</CardTitle>
                <CardDescription>Activa cada día y asigna horarios individuales</CardDescription>
              </CardHeader>
              <CardContent>
                {(() => {
                  const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
                  // Solo para mostrar: se sigue guardando la clave corta de cada día.
                  const DAY_NAMES: Record<(typeof DAYS)[number], string> = { Lun: 'Lunes', Mar: 'Martes', 'Mié': 'Miércoles', Jue: 'Jueves', Vie: 'Viernes', 'Sáb': 'Sábado', Dom: 'Domingo' };
                  // Parse horarios_por_dia from formData (stored as JSON object)
                  const perDay: Record<string, { entrada: string; salida: string }> = (() => {
                    try {
                      if ((formData as any).horarios_por_dia && typeof (formData as any).horarios_por_dia === 'object') {
                        return (formData as any).horarios_por_dia;
                      }
                      return {};
                    } catch { return {}; }
                  })();

                  const selectedDays = Array.from(new Set(
                    formData.horario
                      ? formData.horario
                          .split(',')
                          .map(d => d.trim())
                          .filter((d): d is (typeof DAYS)[number] => DAYS.includes(d as (typeof DAYS)[number]))
                      : []
                  ));

                  const updatePerDay = (day: (typeof DAYS)[number], field: 'entrada' | 'salida', value: string) => {
                    const updated = { ...perDay };
                    if (!updated[day]) updated[day] = { entrada: formData.hora_entrada || '08:00', salida: formData.hora_salida || '17:00' };
                    updated[day][field] = value;
                    setFormData(prev => ({ ...prev, horarios_por_dia: updated } as any));
                  };

                  const toggleDay = (day: (typeof DAYS)[number]) => {
                    const days = [...selectedDays];
                    const updatedPerDay = { ...perDay };
                    if (days.includes(day)) {
                      const filtered = days.filter(d => d !== day);
                      delete updatedPerDay[day];
                      const order = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
                      filtered.sort((a, b) => order.indexOf(a) - order.indexOf(b));
                      setFormData(prev => ({ ...prev, horario: filtered.join(', '), horarios_por_dia: updatedPerDay } as any));
                    } else {
                      days.push(day);
                      const order = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
                      days.sort((a, b) => order.indexOf(a) - order.indexOf(b));
                      if (!updatedPerDay[day]) {
                        // Default: copy from first existing day or use global defaults
                        const firstExisting = Object.values(updatedPerDay)[0];
                        updatedPerDay[day] = firstExisting
                          ? { ...firstExisting }
                          : { entrada: formData.hora_entrada || '08:00', salida: formData.hora_salida || '17:00' };
                      }
                      setFormData(prev => ({ ...prev, horario: days.join(', '), horarios_por_dia: updatedPerDay } as any));
                    }
                  };

                  const timeOptions = Array.from({ length: 24 * 4 }, (_, i) => {
                    const h = String(Math.floor(i / 4)).padStart(2, '0');
                    const m = String((i % 4) * 15).padStart(2, '0');
                    return `${h}:${m}`;
                  });

                  // Calculate weekly hours (subtract 1hr lunch break per active day)
                  const LUNCH_BREAK_MINUTES = 60;
                  let activeDayCount = 0;
                  const totalMinutesRaw = selectedDays.reduce((sum, day) => {
                    const sched = perDay[day];
                    if (!sched) return sum;
                    const entrada = sched.entrada || formData.hora_entrada || '08:00';
                    const salida = sched.salida || formData.hora_salida || '17:00';
                    const [eh, em] = entrada.split(':').map(Number);
                    const [sh, sm] = salida.split(':').map(Number);
                    const diff = (sh * 60 + sm) - (eh * 60 + em);
                    if (diff > 0) activeDayCount++;
                    return sum + Math.max(diff, 0);
                  }, 0);
                  const totalBreak = activeDayCount * LUNCH_BREAK_MINUTES;
                  const totalMinutes = Math.max(totalMinutesRaw - totalBreak, 0);
                  const weeklyHrs = Math.floor(totalMinutes / 60);
                  const weeklyMins = totalMinutes % 60;
                  const rawHrs = Math.floor(totalMinutesRaw / 60);
                  const rawMins = totalMinutesRaw % 60;
                  const breakHrs = Math.floor(totalBreak / 60);

                  return (
                    <div className="space-y-3">
                      {DAYS.map((day) => {
                        const isActive = selectedDays.includes(day);
                        const daySchedule = perDay[day];
                        return (
                          <div
                            key={day}
                            className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2 transition-colors motion-reduce:transition-none lg:flex-nowrap ${
                              isActive ? 'border-primary/30 bg-primary/5' : 'border-input bg-muted/30'
                            }`}
                          >
                            <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 lg:w-40 lg:flex-none">
                              <Switch
                                checked={isActive}
                                onCheckedChange={() => toggleDay(day)}
                                className="shrink-0"
                                aria-label={`Trabaja el ${DAY_NAMES[day]}`}
                              />
                              <span className={`text-sm font-semibold ${isActive ? 'text-foreground' : 'text-muted-foreground'}`}>
                                {DAY_NAMES[day]}
                              </span>
                              {!isActive && <span className="ml-auto text-xs text-muted-foreground lg:ml-2">Descanso</span>}
                            </label>
                            {isActive && (
                              <div className="flex w-full items-end gap-2 lg:w-auto lg:flex-1 lg:items-center">
                                <div className="min-w-0 flex-1 lg:flex-none">
                                  <span className="mb-1 block text-xs text-muted-foreground lg:sr-only">Entrada</span>
                                  <Select
                                    value={daySchedule?.entrada || formData.hora_entrada || '08:00'}
                                    onValueChange={(v) => updatePerDay(day, 'entrada', v)}
                                  >
                                    <SelectTrigger aria-label={`Entrada del ${DAY_NAMES[day]}`} className="h-11 w-full rounded-lg text-base tabular-nums lg:h-9 lg:w-[110px] lg:text-sm">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl shadow-elev-lg">
                                      {timeOptions.map(t => (
                                        <SelectItem key={`e-${day}-${t}`} value={t}>{t}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <span aria-hidden="true" className="pb-3 text-xs text-muted-foreground lg:pb-0">a</span>
                                <div className="min-w-0 flex-1 lg:flex-none">
                                  <span className="mb-1 block text-xs text-muted-foreground lg:sr-only">Salida</span>
                                  <Select
                                    value={daySchedule?.salida || formData.hora_salida || '17:00'}
                                    onValueChange={(v) => updatePerDay(day, 'salida', v)}
                                  >
                                    <SelectTrigger aria-label={`Salida del ${DAY_NAMES[day]}`} className="h-11 w-full rounded-lg text-base tabular-nums lg:h-9 lg:w-[110px] lg:text-sm">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl shadow-elev-lg">
                                      {timeOptions.map(t => (
                                        <SelectItem key={`s-${day}-${t}`} value={t}>{t}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Weekly hours counter */}
                      {activeDayCount > 0 && (
                        <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 mt-1">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-semibold text-foreground">Resumen semanal</span>
                            <span className="text-xs text-muted-foreground">{activeDayCount} días laborales</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm tabular-nums">
                            <span className="font-bold text-primary text-lg">
                              {weeklyHrs}h{weeklyMins > 0 ? `${weeklyMins}m` : ''}
                            </span>
                            <span className="text-muted-foreground">laborales</span>
                            <span className="text-muted-foreground/60 mx-0.5">+</span>
                            <span className="font-medium text-muted-foreground">
                              {breakHrs}h
                            </span>
                            <span className="text-muted-foreground">descanso</span>
                            <span className="text-muted-foreground/60 mx-0.5">=</span>
                            <span className="font-semibold text-foreground">
                              {rawHrs}h{rawMins > 0 ? `${rawMins}m` : ''}
                            </span>
                            <span className="text-muted-foreground">totales</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            <Card className="shadow-elev-sm rounded-xl">
              <CardContent className="pt-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="activo" className="text-base font-semibold">Estado del Empleado</Label>
                    <p className="text-sm text-muted-foreground">
                      {formData.activo ? 'Empleado activo — aparece en nómina y portal' : 'Empleado inactivo — no aparece en nómina'}
                    </p>
                  </div>
                  <Switch id="activo" checked={formData.activo} onCheckedChange={(checked) => setFormData({ ...formData, activo: checked })} />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="asistencia_requerida" className="text-base font-semibold">Chequeo de Asistencia</Label>
                    <p className="text-sm text-muted-foreground">
                      {formData.asistencia_requerida ? 'Debe registrar entrada y salida con QR' : 'No requiere marcar asistencia'}
                    </p>
                  </div>
                  <Switch id="asistencia_requerida" checked={formData.asistencia_requerida} onCheckedChange={(checked) => setFormData({ ...formData, asistencia_requerida: checked })} />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="puede_generar_cotizaciones" className="text-base font-semibold">Generar Cotizaciones</Label>
                    <p className="text-sm text-muted-foreground">
                      {formData.puede_generar_cotizaciones ? 'Puede acceder al módulo de Cotizaciones' : 'No tiene acceso al módulo de Cotizaciones'}
                    </p>
                  </div>
                  <Switch id="puede_generar_cotizaciones" checked={formData.puede_generar_cotizaciones} onCheckedChange={(checked) => setFormData({ ...formData, puede_generar_cotizaciones: checked })} />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="puede_cargar_compras" className="text-base font-semibold">Compras</Label>
                    <p className="text-sm text-muted-foreground">
                      {formData.puede_cargar_compras ? 'Puede cargar tickets de compras de insumos' : 'No tiene acceso al módulo de Compras'}
                    </p>
                  </div>
                  <Switch id="puede_cargar_compras" checked={formData.puede_cargar_compras} onCheckedChange={(checked) => setFormData({ ...formData, puede_cargar_compras: checked })} />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="puede_pedir_insumos" className="text-base font-semibold">Pedir Insumos</Label>
                    <p className="text-sm text-muted-foreground">
                      {formData.puede_pedir_insumos ? 'Puede enviar pedidos de insumos de su sucursal' : 'No puede pedir insumos'}
                    </p>
                  </div>
                  <Switch id="puede_pedir_insumos" checked={formData.puede_pedir_insumos} onCheckedChange={(checked) => setFormData({ ...formData, puede_pedir_insumos: checked })} />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="puede_comprar_insumos" className="text-base font-semibold">Comprador de Insumos</Label>
                    <p className="text-sm text-muted-foreground">
                      {formData.puede_comprar_insumos ? 'Ve la lista consolidada, marca lo comprado y deja notas a quien pidió' : 'Sin acceso a la lista de compras de insumos'}
                    </p>
                  </div>
                  <Switch id="puede_comprar_insumos" checked={formData.puede_comprar_insumos} onCheckedChange={(checked) => setFormData({ ...formData, puede_comprar_insumos: checked })} />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="puede_ver_proveedores" className="text-base font-semibold">Ver Agenda Proveedores</Label>
                    <p className="text-sm text-muted-foreground">
                      {formData.puede_ver_proveedores ? 'Ve y agrega contactos en el directorio de proveedores' : 'Sin acceso al directorio de proveedores'}
                    </p>
                  </div>
                  <Switch id="puede_ver_proveedores" checked={formData.puede_ver_proveedores} onCheckedChange={(checked) => setFormData({ ...formData, puede_ver_proveedores: checked })} />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="sin_nomina" className="text-base font-semibold">No cobra nómina</Label>
                    <p className="text-sm text-muted-foreground">
                      {formData.sin_nomina ? 'Solo usa el portal (ej. comprador). No se le generan quincenas y el salario es opcional' : 'Cobra nómina normalmente'}
                    </p>
                  </div>
                  <Switch id="sin_nomina" checked={formData.sin_nomina} onCheckedChange={(checked) => setFormData({ ...formData, sin_nomina: checked })} />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="es_lider_sucursal" className="text-base font-semibold">Empleado con Rol Gerente de Sucursal</Label>
                    <p className="text-sm text-muted-foreground">
                      {formData.es_lider_sucursal ? 'Puede ver vacaciones, asistencias y solicitudes de su sucursal (solo lectura)' : 'Sin acceso a la información de su sucursal'}
                    </p>
                  </div>
                  <Switch id="es_lider_sucursal" checked={formData.es_lider_sucursal} onCheckedChange={(checked) => setFormData({ ...formData, es_lider_sucursal: checked })} />
                </div>
              </CardContent>
            </Card>

            {/* Portal Account — inside Laboral tab */}
            {isEdit && isAdmin && (
              <EmployeeAccountCard employeeId={id!} employeeEmail={formData.email} employeeName={`${formData.nombre} ${formData.apellido}`.trim()} />
            )}
          </div>
          </section>

          {/* ═══════ SECTION: COMPENSACIÓN ═══════ */}
          <section id="section-compensacion" aria-labelledby="h-compensacion" className="scroll-mt-20 space-y-4">
            <h2 id="h-compensacion" className="text-lg font-semibold">Salario y bonos</h2>
            <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            {isEdit && (
              <div className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
                <AlertCircleIcon className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-foreground">Los cambios de compensación se realizan desde la sección Empleados → botón Acciones → Ajuste Salarial.</p>
                  <p className="text-xs text-muted-foreground mt-1">Esto permite llevar un historial completo de cada ajuste con motivo y aprobación.</p>
                </div>
              </div>
            )}
            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle>Salario Base</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="salario_mensual">Salario Mensual {formData.sin_nomina ? '(opcional)' : '*'}</Label>
                    <Input className="admin-field rounded-lg" id="salario_mensual" type="text" inputMode="decimal" value={formData.salario_mensual ? formatCurrencyDisplay(formData.salario_mensual) : ''} onChange={(e) => handleCurrencyChange('salario_mensual', e.target.value)} placeholder="$0.00" required={!formData.sin_nomina} disabled={isEdit} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="salario_declarado_imss">Salario declarado ante IMSS</Label>
                    <Input className="admin-field rounded-lg" id="salario_declarado_imss" type="text" inputMode="decimal" value={formData.salario_declarado_imss ? formatCurrencyDisplay(formData.salario_declarado_imss) : ''} onChange={(e) => handleCurrencyChange('salario_declarado_imss', e.target.value)} placeholder={formData.salario_mensual ? formatCurrencyDisplay(formData.salario_mensual) : '$0.00'} aria-describedby="salario_declarado_imss_ayuda" />
                    <p id="salario_declarado_imss_ayuda" className="text-xs text-muted-foreground">Si lo dejas vacío, es igual al salario mensual. Se usa para repartir los pagos patronales.</p>
                  </div>
                  {mostrarPropinas && (
                  <div className="space-y-2">
                    <Label htmlFor="propinas_promedio">Propinas Promedio</Label>
                    <Input className="admin-field rounded-lg" id="propinas_promedio" type="text" inputMode="decimal" value={formData.propinas_promedio ? formatCurrencyDisplay(formData.propinas_promedio) : ''} onChange={(e) => handleCurrencyChange('propinas_promedio', e.target.value)} placeholder="$0.00" disabled={isEdit} />
                  </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle>Bonos</CardTitle>
                <CardDescription>Bonos quincenales que aplican automáticamente</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="bono_productividad">Bono Productividad</Label>
                    <Input className="admin-field rounded-lg" id="bono_productividad" type="text" inputMode="decimal" value={formData.bono_productividad ? formatCurrencyDisplay(formData.bono_productividad) : ''} onChange={(e) => handleCurrencyChange('bono_productividad', e.target.value)} placeholder="$0.00" disabled={isEdit} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="bono_puntualidad">Bono Puntualidad</Label>
                    <Input className="admin-field rounded-lg" id="bono_puntualidad" type="text" inputMode="decimal" value={formData.bono_puntualidad ? formatCurrencyDisplay(formData.bono_puntualidad) : ''} onChange={(e) => handleCurrencyChange('bono_puntualidad', e.target.value)} placeholder="$0.00" disabled={isEdit} />
                  </div>
                </div>
                <Separator className="my-4" />
                <div className="space-y-4">
                  <div className="flex items-center space-x-2">
                    <Checkbox className="admin-checkbox" id="bono_ventas" checked={formData.bono_ventas} onCheckedChange={(checked) => setFormData({ ...formData, bono_ventas: checked as boolean })} disabled={isEdit} />
                    <Label htmlFor="bono_ventas" className="cursor-pointer">Recibe bono de ventas</Label>
                  </div>
                  {formData.bono_ventas && (
                    <div className="space-y-2 ml-6">
                      <Label htmlFor="bono_ventas_porcentaje">Porcentaje del promedio de venta diaria (%)</Label>
                      <Input className="admin-field rounded-lg" id="bono_ventas_porcentaje" type="number" step="0.01" min="0" max="100" value={formData.bono_ventas_porcentaje} onChange={(e) => setFormData({ ...formData, bono_ventas_porcentaje: e.target.value })} placeholder="0.00" disabled={isEdit} />
                      <p className="text-xs text-muted-foreground">La venta diaria se calcula dividiendo la venta total de la sucursal entre los días hábiles del mes.</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
          </section>

          {/* ═══════ SECTION: EMERGENCIA Y SALUD ═══════ */}
          <section id="section-emergencia" aria-labelledby="h-emergencia" className="scroll-mt-20 space-y-4">
            <h2 id="h-emergencia" className="text-lg font-semibold">Contactos de emergencia</h2>
            <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle>Contacto de Emergencia 1</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label>Nombre Completo</Label>
                    <Input className="admin-field rounded-lg" value={formData.contacto_emergencia_1_nombre} onChange={(e) => setFormData({ ...formData, contacto_emergencia_1_nombre: e.target.value })} placeholder="Nombre del contacto" />
                  </div>
                  <div className="space-y-2">
                    <Label>Teléfono</Label>
                    <Input className="admin-field rounded-lg" value={formData.contacto_emergencia_1_telefono} onChange={(e) => setFormData({ ...formData, contacto_emergencia_1_telefono: e.target.value })} placeholder="10 dígitos" />
                  </div>
                  <div className="space-y-2">
                    <Label>Parentesco</Label>
                    <Select value={formData.contacto_emergencia_1_parentesco} onValueChange={(value) => setFormData({ ...formData, contacto_emergencia_1_parentesco: value })}>
                      <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                      <SelectContent className="rounded-xl shadow-elev-lg">
                        <SelectItem value="Padre/Madre">Padre/Madre</SelectItem>
                        <SelectItem value="Esposo(a)">Esposo(a)</SelectItem>
                        <SelectItem value="Hijo(a)">Hijo(a)</SelectItem>
                        <SelectItem value="Hermano(a)">Hermano(a)</SelectItem>
                        <SelectItem value="Tío(a)">Tío(a)</SelectItem>
                        <SelectItem value="Primo(a)">Primo(a)</SelectItem>
                        <SelectItem value="Amigo(a)">Amigo(a)</SelectItem>
                        <SelectItem value="Otro">Otro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle>Contacto de Emergencia 2</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label>Nombre Completo</Label>
                    <Input className="admin-field rounded-lg" value={formData.contacto_emergencia_2_nombre} onChange={(e) => setFormData({ ...formData, contacto_emergencia_2_nombre: e.target.value })} placeholder="Nombre del contacto" />
                  </div>
                  <div className="space-y-2">
                    <Label>Teléfono</Label>
                    <Input className="admin-field rounded-lg" value={formData.contacto_emergencia_2_telefono} onChange={(e) => setFormData({ ...formData, contacto_emergencia_2_telefono: e.target.value })} placeholder="10 dígitos" />
                  </div>
                  <div className="space-y-2">
                    <Label>Parentesco</Label>
                    <Select value={formData.contacto_emergencia_2_parentesco} onValueChange={(value) => setFormData({ ...formData, contacto_emergencia_2_parentesco: value })}>
                      <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                      <SelectContent className="rounded-xl shadow-elev-lg">
                        <SelectItem value="Padre/Madre">Padre/Madre</SelectItem>
                        <SelectItem value="Esposo(a)">Esposo(a)</SelectItem>
                        <SelectItem value="Hijo(a)">Hijo(a)</SelectItem>
                        <SelectItem value="Hermano(a)">Hermano(a)</SelectItem>
                        <SelectItem value="Tío(a)">Tío(a)</SelectItem>
                        <SelectItem value="Primo(a)">Primo(a)</SelectItem>
                        <SelectItem value="Amigo(a)">Amigo(a)</SelectItem>
                        <SelectItem value="Otro">Otro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Heart className="h-5 w-5 text-destructive" />
                  Estado de Salud
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <Label htmlFor="estado_salud">Condiciones de Salud o Alergias</Label>
                  <Textarea className="admin-field rounded-lg" id="estado_salud" value={formData.estado_salud} onChange={(e) => setFormData({ ...formData, estado_salud: e.target.value })} rows={3} placeholder="Condiciones médicas, alergias o información de salud relevante" />
                </div>
              </CardContent>
            </Card>
          </div>
          </section>

          {/* ═══════ SECTION: BANCO ═══════ */}
          <section id="section-banco" aria-labelledby="h-banco" className="scroll-mt-20 space-y-4">
            <h2 id="h-banco" className="text-lg font-semibold">Banco y notas</h2>
            <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-primary" />
                  Cuenta Bancaria
                </CardTitle>
                <CardDescription>Para depósito de nómina</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="cuenta_bancaria">Cuenta Bancaria / CLABE</Label>
                    <Input className="admin-field rounded-lg" id="cuenta_bancaria" value={formData.cuenta_bancaria} onChange={(e) => setFormData({ ...formData, cuenta_bancaria: e.target.value })} placeholder="CLABE interbancaria" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="banco">Banco</Label>
                    <Input className="admin-field rounded-lg" id="banco" value={formData.banco} onChange={(e) => setFormData({ ...formData, banco: e.target.value })} placeholder="Nombre del banco" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle>Tarjeta Bancaria</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="tarjeta">Número de Tarjeta</Label>
                    <Input className="admin-field rounded-lg" id="tarjeta" value={formData.tarjeta} onChange={(e) => setFormData({ ...formData, tarjeta: e.target.value })} placeholder="Últimos 4 dígitos o completo" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="banco_tarjeta">Banco (Tarjeta)</Label>
                    <Input className="admin-field rounded-lg" id="banco_tarjeta" value={formData.banco_tarjeta} onChange={(e) => setFormData({ ...formData, banco_tarjeta: e.target.value })} placeholder="Banco emisor" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-elev-sm rounded-xl">
              <CardHeader>
                <CardTitle>Notas</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <Label htmlFor="comentarios">Comentarios</Label>
                  <Textarea className="admin-field rounded-lg" id="comentarios" value={formData.comentarios} onChange={(e) => setFormData({ ...formData, comentarios: e.target.value })} rows={3} placeholder="Información adicional relevante" />
                </div>
              </CardContent>
            </Card>
          </div>
          </section>

          {/* ═══════ SECTION: DOCS ═══════ */}
          {isEdit && (
            <section id="section-docs" aria-labelledby="h-docs" className="scroll-mt-20 space-y-4">
            <h2 id="h-docs" className="text-lg font-semibold">Documentos y acceso al portal</h2>
            <div className="space-y-6">
              <Card className="shadow-elev-sm rounded-xl">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileCheck className="h-5 w-5 text-primary" />
                    Documentos del Empleado
                  </CardTitle>
                  <CardDescription>Archivos subidos por el empleado desde su portal</CardDescription>
                </CardHeader>
                <CardContent>
                  {!archivoIdentificacionUrl && !comprobanteDomicilioUrl ? (
                    <EmptyState icon={FileText} title="Sin documentos" text="El empleado aún no ha subido documentos desde su portal." className="py-8" />
                  ) : (
                    <ul className="divide-y divide-border">
                      <DocRow title="INE / Identificación" uploaded={!!archivoIdentificacionUrl} status={archivoIdentificacionUrl ? 'Subido' : 'No subido aún'}>
                        {archivoIdentificacionUrl && (
                          <Button type="button" variant="outline" className="h-11 gap-1.5 rounded-lg lg:h-9" onClick={() => handleViewDocument(archivoIdentificacionUrl)}>
                            <ExternalLink className="h-4 w-4" /> Ver
                          </Button>
                        )}
                      </DocRow>
                      <DocRow title="Comprobante de Domicilio" uploaded={!!comprobanteDomicilioUrl} status={comprobanteDomicilioUrl ? 'Subido' : 'No subido aún'}>
                        {comprobanteDomicilioUrl && (
                          <Button type="button" variant="outline" className="h-11 gap-1.5 rounded-lg lg:h-9" onClick={() => handleViewDocument(comprobanteDomicilioUrl)}>
                            <ExternalLink className="h-4 w-4" /> Ver
                          </Button>
                        )}
                      </DocRow>
                    </ul>
                  )}
                </CardContent>
              </Card>

              {/* Contrato firmado (subido por admin) */}
              <Card className="shadow-elev-sm rounded-xl">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-5 w-5 text-primary" />
                    Contrato firmado
                  </CardTitle>
                  <CardDescription>
                    Sube aquí el contrato escaneado y firmado. El empleado podrá consultarlo desde su portal.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul>
                    <DocRow title="Contrato escaneado y firmado" uploaded={!!contratoFirmadoUrl} status={contratoFirmadoUrl ? 'Cargado · visible para el empleado' : 'Aún no se ha cargado'}>
                      {contratoFirmadoUrl && (
                        <Button type="button" variant="outline" className="h-11 gap-1.5 rounded-lg lg:h-9" onClick={handleViewContrato}>
                          <ExternalLink className="h-4 w-4" /> Ver
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant={contratoFirmadoUrl ? 'outline' : 'default'}
                        className="h-11 gap-1.5 rounded-lg lg:h-9"
                        disabled={uploadingContrato}
                        onClick={() => contratoInputRef.current?.click()}
                      >
                        {uploadingContrato ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Upload className="h-4 w-4" />}
                        {uploadingContrato ? 'Subiendo...' : contratoFirmadoUrl ? 'Reemplazar' : 'Subir'}
                      </Button>
                      {contratoFirmadoUrl && (
                        <Button type="button" variant="ghost" size="icon" className="ml-auto h-11 w-11 rounded-lg text-destructive hover:text-destructive lg:ml-0" onClick={handleDeleteContrato} title="Eliminar contrato" aria-label="Eliminar contrato">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                      <input
                        ref={contratoInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadContrato(f);
                          e.target.value = '';
                        }}
                      />
                    </DocRow>
                  </ul>
                </CardContent>
              </Card>
            </div>
          </section>
          )}
        </div>

        <ProcessingOverlay
          open={loading}
          title={isEdit ? 'Actualizando empleado...' : 'Creando empleado...'}
          description="Estamos guardando la información y configurando su acceso. Puede tardar unos segundos."
        />

        <div className="fixed bottom-[calc(4.0625rem+env(safe-area-inset-bottom,0px))] left-0 right-0 z-20 grid grid-cols-2 gap-2 border-t border-border bg-background p-3 shadow-elev-lg lg:static lg:mt-6 lg:flex lg:justify-end lg:gap-4 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
          <Button className="h-11 rounded-lg" type="button" variant="outline" onClick={() => navigate('/employees')}>
            Cancelar
          </Button>
          <Button className="h-11 rounded-lg" type="submit" disabled={loading}>
            {loading ? 'Guardando...' : isEdit ? 'Actualizar Empleado' : 'Agregar Empleado'}
          </Button>
        </div>
      </form>
    </div>
  );
};

// Fila de documento: nombre, estado y acciones; en teléfono las acciones bajan a su propia línea. Solo presentación.
const DocRow = ({ title, uploaded, status, children }: { title: string; uploaded: boolean; status: string; children?: ReactNode }) => (
  <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
    <div className="min-w-0 flex-1 basis-48">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <StatusIndicator tone={uploaded ? 'primary' : 'muted'}>{status}</StatusIndicator>
    </div>
    <div className="flex flex-wrap items-center gap-2 empty:hidden">{children}</div>
  </li>
);

// Employee Account Management Card
const EmployeeAccountCard = ({ employeeId, employeeEmail, employeeName }: { employeeId: string; employeeEmail: string; employeeName: string }) => {
  const [hasAccount, setHasAccount] = useState(false);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [sendingWelcome, setSendingWelcome] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [changingEmail, setChangingEmail] = useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [resetPwOnEmailChange, setResetPwOnEmailChange] = useState(true);
  const [newPasswordForEmail, setNewPasswordForEmail] = useState('');
  const [createForm, setCreateForm] = useState({ email: employeeEmail, password: '', confirmPassword: '' });
  const [pwForm, setPwForm] = useState({ password: '', confirmPassword: '' });
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [pwDialogOpen, setPwDialogOpen] = useState(false);

  useEffect(() => {
    checkAccount();
  }, [employeeId]);

  const checkAccount = async () => {
    const { data } = await supabase
      .from('employees')
      .select('auth_user_id')
      .eq('id', employeeId)
      .single();
    const uid = data?.auth_user_id ?? null;
    setHasAccount(!!uid);
    setAuthUserId(uid);
    // Get account email if has account
    if (uid) {
      const { data: emailData } = await supabase.rpc('get_user_email', { _user_id: uid });
      setAccountEmail(emailData ?? null);
    }
    setLoading(false);
  };

  const handleCreate = async () => {
    if (!createForm.email || !createForm.password) {
      toast.error('Email y contraseña son requeridos');
      return;
    }
    if (createForm.password.length < 8) {
      toast.error('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    if (createForm.password !== createForm.confirmPassword) {
      toast.error('Las contraseñas no coinciden');
      return;
    }
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-employee-account', {
        body: { employeeId, email: createForm.email, password: createForm.password },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success('Cuenta de empleado creada exitosamente');
      setCreateDialogOpen(false);
      checkAccount();
    } catch (err: any) {
      toast.error(err.message || 'Error al crear cuenta');
    } finally {
      setCreating(false);
    }
  };

  const handleChangePassword = async () => {
    if (!pwForm.password || pwForm.password.length < 8) {
      toast.error('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    if (pwForm.password !== pwForm.confirmPassword) {
      toast.error('Las contraseñas no coinciden');
      return;
    }
    setChangingPw(true);
    try {
      const { data, error } = await supabase.functions.invoke('update-user', {
        body: { userId: authUserId, password: pwForm.password },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success('Contraseña actualizada');
      setPwDialogOpen(false);
      setPwForm({ password: '', confirmPassword: '' });
    } catch (err: any) {
      toast.error(err.message || 'Error al cambiar contraseña');
    } finally {
      setChangingPw(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!accountEmail) {
      toast.error('No se encontró el email de la cuenta');
      return;
    }
    setSendingReset(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(accountEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success(`Correo de restablecimiento enviado a ${accountEmail}`);
    } catch (err: any) {
      toast.error(err.message || 'Error al enviar correo');
    } finally {
      setSendingReset(false);
    }
  };

  const handleSendWelcomeEmail = async () => {
    if (!accountEmail) {
      toast.error('No se encontró el email de la cuenta');
      return;
    }
    setSendingWelcome(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-welcome-email', {
        body: { employeeId, email: accountEmail },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Correo de bienvenida reenviado a ${accountEmail}`);
    } catch (err: any) {
      toast.error(err.message || 'Error al enviar correo de bienvenida');
    } finally {
      setSendingWelcome(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!authUserId) return;
    setDeletingAccount(true);
    try {
      const { data, error } = await supabase.functions.invoke('delete-user', {
        body: { userId: authUserId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success('Cuenta de usuario eliminada exitosamente');
      checkAccount();
    } catch (err: any) {
      toast.error(err.message || 'Error al eliminar la cuenta');
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleChangeEmail = async () => {
    if (!newEmail || !authUserId) {
      toast.error('El nuevo email es requerido');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newEmail)) {
      toast.error('Ingresa un email válido');
      return;
    }
    if (resetPwOnEmailChange && !newPasswordForEmail) {
      toast.error('Ingresa la nueva contraseña para incluirla en el correo de bienvenida');
      return;
    }
    setChangingEmail(true);
    try {
      // Update email (and password if requested)
      const updateBody: any = { userId: authUserId, email: newEmail };
      if (resetPwOnEmailChange && newPasswordForEmail) {
        updateBody.password = newPasswordForEmail;
      }
      const { data, error } = await supabase.functions.invoke('update-user', {
        body: updateBody,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // Also update the employee email in the employees table
      await supabase.from('employees').update({ email: newEmail }).eq('id', employeeId);

      // Send welcome email with new credentials if requested
      if (resetPwOnEmailChange) {
        await supabase.functions.invoke('send-welcome-email', {
          body: { employeeId, email: newEmail, password: newPasswordForEmail },
        });
        toast.success(`Email actualizado y correo de bienvenida enviado a ${newEmail}`);
      } else {
        toast.success('Email actualizado exitosamente');
      }

      setEmailDialogOpen(false);
      setNewEmail('');
      setNewPasswordForEmail('');
      checkAccount();
    } catch (err: any) {
      toast.error(err.message || 'Error al cambiar el email');
    } finally {
      setChangingEmail(false);
    }
  };

  if (loading) return null;

  return (
    <Card className="mt-6 shadow-elev-sm rounded-xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" />
          Cuenta del Portal de Empleado
        </CardTitle>
        <CardDescription>
          {hasAccount
            ? 'Este empleado tiene una cuenta activa en el portal'
            : 'Este empleado aún no tiene cuenta para acceder al portal'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {hasAccount ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3 flex-wrap">
              <Badge className="bg-primary/10 text-primary border-primary/20">Cuenta activa</Badge>
              {accountEmail && <span className="text-sm text-muted-foreground">{accountEmail}</span>}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
            <Dialog open={pwDialogOpen} onOpenChange={setPwDialogOpen}>
              <DialogTrigger asChild>
                <Button className="admin-touch rounded-lg" variant="outline" size="sm">
                  <KeyRound className="h-4 w-4 mr-2" />
                  Cambiar contraseña
                </Button>
              </DialogTrigger>
              <DialogContent className="rounded-xl shadow-elev-lg">
                <DialogHeader>
                  <DialogTitle>Cambiar contraseña de {employeeName}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>Nueva contraseña *</Label>
                    <PasswordInput className="admin-field rounded-lg" value={pwForm.password} onChange={e => setPwForm(f => ({ ...f, password: e.target.value }))} placeholder="Mínimo 8 caracteres" />
                  </div>
                  <div className="space-y-2">
                    <Label>Confirmar contraseña *</Label>
                    <PasswordInput className="admin-field rounded-lg" value={pwForm.confirmPassword} onChange={e => setPwForm(f => ({ ...f, confirmPassword: e.target.value }))} />
                  </div>
                  <Button className="w-full admin-touch" onClick={handleChangePassword} disabled={changingPw}>
                    {changingPw ? 'Actualizando...' : 'Actualizar contraseña'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
              <Button className="admin-touch rounded-lg" variant="outline" size="sm" onClick={handleSendResetEmail} disabled={sendingReset}>
                <Mail className="h-4 w-4 mr-2" />
                {sendingReset ? 'Enviando...' : 'Enviar correo de restablecimiento'}
              </Button>
              <Button className="admin-touch rounded-lg" variant="outline" size="sm" onClick={handleSendWelcomeEmail} disabled={sendingWelcome}>
                <Mail className="h-4 w-4 mr-2" />
                {sendingWelcome ? 'Enviando...' : 'Reenviar correo de bienvenida'}
              </Button>

              {/* Change Email */}
              <Dialog open={emailDialogOpen} onOpenChange={setEmailDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="admin-touch rounded-lg" variant="outline" size="sm">
                    <Pencil className="h-4 w-4 mr-2" />
                    Cambiar email
                  </Button>
                </DialogTrigger>
                <DialogContent className="rounded-xl shadow-elev-lg">
                  <DialogHeader>
                    <DialogTitle>Cambiar email de {employeeName}</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Email actual</Label>
                      <Input value={accountEmail || ''} disabled className="bg-muted admin-field" />
                    </div>
                    <div className="space-y-2">
                      <Label>Nuevo email *</Label>
                      <Input className="admin-field rounded-lg" type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="nuevo@correo.com" />
                    </div>
                    <div className="flex items-center space-x-2 pt-2">
                      <Checkbox className="admin-checkbox"
                        id="reset-pw-email"
                        checked={resetPwOnEmailChange}
                        onCheckedChange={(v) => setResetPwOnEmailChange(!!v)}
                      />
                      <Label htmlFor="reset-pw-email" className="text-sm cursor-pointer">
                        Asignar nueva contraseña y enviar correo de bienvenida
                      </Label>
                    </div>
                    {resetPwOnEmailChange && (
                      <div className="space-y-2">
                        <Label>Nueva contraseña *</Label>
                        <PasswordInput className="admin-field rounded-lg" value={newPasswordForEmail} onChange={e => setNewPasswordForEmail(e.target.value)} placeholder="Mín. 8 caracteres" />
                        <p className="text-xs text-muted-foreground">Mayúsculas, minúsculas y un número o carácter especial</p>
                      </div>
                    )}
                    <Button className="w-full admin-touch" onClick={handleChangeEmail} disabled={changingEmail}>
                      {changingEmail ? 'Actualizando...' : resetPwOnEmailChange ? 'Actualizar y enviar bienvenida' : 'Actualizar email'}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>

              {/* Delete Account */}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" className="text-destructive border-destructive/30 hover:bg-destructive/10 admin-touch">
                    <Trash2 className="h-4 w-4 mr-2" />
                    Eliminar cuenta
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="rounded-xl shadow-elev-lg">
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Eliminar cuenta de usuario?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta acción eliminará permanentemente la cuenta de acceso al portal de <strong>{employeeName}</strong> ({accountEmail}). El registro del empleado se conservará. Esta acción no se puede deshacer.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="admin-touch rounded-lg">Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDeleteAccount} disabled={deletingAccount} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 admin-touch">
                      {deletingAccount ? 'Eliminando...' : 'Eliminar cuenta'}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        ) : (
          <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button className="admin-touch rounded-lg">
                <UserPlus className="h-4 w-4 mr-2" />
                Crear cuenta de portal
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-xl shadow-elev-lg">
              <DialogHeader>
                <DialogTitle>Crear cuenta para {employeeName}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Email *</Label>
                  <Input className="admin-field rounded-lg" type="email" value={createForm.email} onChange={e => setCreateForm(f => ({ ...f, email: e.target.value }))} placeholder="correo@ejemplo.com" />
                </div>
                <div className="space-y-2">
                  <Label>Contraseña *</Label>
                  <PasswordInput className="admin-field rounded-lg" value={createForm.password} onChange={e => setCreateForm(f => ({ ...f, password: e.target.value }))} placeholder="Mínimo 8 caracteres" />
                </div>
                <div className="space-y-2">
                  <Label>Confirmar contraseña *</Label>
                  <PasswordInput className="admin-field rounded-lg" value={createForm.confirmPassword} onChange={e => setCreateForm(f => ({ ...f, confirmPassword: e.target.value }))} />
                </div>
                <Button className="w-full admin-touch" onClick={handleCreate} disabled={creating}>
                  {creating ? 'Creando...' : 'Crear cuenta'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </CardContent>
    </Card>
  );
};

export default EmployeeForm;
