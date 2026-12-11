import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import HistoryPagination from '@/components/history/HistoryPagination';
import { HISTORY_PAGE_SIZE } from '@/lib/historyView';
import { TableSkeleton } from '@/components/skeletons/CommonSkeletons';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { User, Calendar, CheckCircle, XCircle, Clock, AlertTriangle, FileDown, Undo2, Printer, Mail, Pencil, MoreHorizontal, Search, Upload, Eye, FileCheck, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { generateLiquidacionPDFHtml } from '@/lib/generateLiquidacionPDF';
import { generateFiniquitoPDFHtml } from '@/lib/generateFiniquitoPDF';
import { printHtmlDocument } from '@/lib/printHtmlDocument';
import EnviarLiquidacionDialog from '@/components/EnviarLiquidacionDialog';
import { SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { EmptyState } from '@/components/admin/EmptyState';
import { ErrorState } from '@/components/admin/ErrorState';

interface Liquidacion {
  id: string;
  employee_id: string;
  tipo: string;
  estado: string;
  salario_diario: number;
  dias_trabajados_periodo: number;
  salario_proporcional: number;
  dias_vacaciones_pendientes: number;
  vacaciones_monto: number;
  prima_vacacional: number;
  aguinaldo_proporcional: number;
  indemnizacion_3_meses: number;
  prima_antiguedad: number;
  total_liquidacion: number;
  comentarios: string | null;
  fecha_liquidacion: string;
  created_at: string;
  created_by: string | null;
  aprobado_at: string | null;
  aprobado_por: string | null;
  rechazado_motivo: string | null;
  pdf_url: string | null;
  documento_firmado_url: string | null;
  documento_firmado_at: string | null;
  employees: {
    nombre: string;
    apellido: string | null;
    employee_number: number | null;
    fecha_fin_contrato: string | null;
    tipo_contratacion: string | null;
  };
}

interface EditForm {
  fecha_liquidacion: string;
  salario_diario: number;
  dias_trabajados_periodo: number;
  salario_proporcional: number;
  dias_vacaciones_pendientes: number;
  vacaciones_monto: number;
  prima_vacacional: number;
  aguinaldo_proporcional: number;
  indemnizacion_3_meses: number;
  prima_antiguedad: number;
  ajustes: number;
  comentarios: string;
}

type LiqSortKey = 'empleado' | 'fecha' | 'tipo' | 'estado' | 'total';
const fmtMx = (v: number) => `$${Math.round(v).toLocaleString('es-MX')}`;

const normalizeText = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const LIQ_COLUMNS = 'id, employee_id, tipo, estado, salario_diario, dias_trabajados_periodo, salario_proporcional, dias_vacaciones_pendientes, vacaciones_monto, prima_vacacional, aguinaldo_proporcional, indemnizacion_3_meses, prima_antiguedad, total_liquidacion, comentarios, fecha_liquidacion, created_at, created_by, aprobado_at, aprobado_por, rechazado_motivo, pdf_url, documento_firmado_url, documento_firmado_at';

// Días de la quincena en curso hasta la fecha de finiquito
const diasQuincenaHasta = (fecha: string) => {
  const d = new Date(fecha + 'T12:00:00');
  const day = d.getDate();
  const inicio = day <= 15 ? 1 : 16;
  return day - inicio + 1;
};

interface LiquidacionesListProps {
  onUpdate?: () => void;
  employeeId?: string;
  page?: number;
  onPageChange?: (page: number) => void;
  onClearFilters?: () => void;
}

const LiquidacionesList = ({ onUpdate, employeeId = 'all', page = 0, onPageChange, onClearFilters }: LiquidacionesListProps) => {
  const { user, isAdmin } = useAuth();

  const [selectedLiquidacion, setSelectedLiquidacion] = useState<Liquidacion | null>(null);
  const [actionType, setActionType] = useState<'approve' | 'reject' | 'cancel' | 'view' | 'revert' | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processing, setProcessing] = useState(false);
  const [emailLiq, setEmailLiq] = useState<Liquidacion | null>(null);
  const [editLiq, setEditLiq] = useState<Liquidacion | null>(null);
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [search, setSearch] = useState('');
  const [liqSort, setLiqSort] = useState<SortState<LiqSortKey>>({ key: 'fecha', direction: 'desc' });
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState('');
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const previewFrameRef = useRef<HTMLIFrameElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<Liquidacion | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = search.trim();
      setDebouncedSearch((prev) => {
        if (prev !== next && page !== 0) onPageChange?.(0);
        return next;
      });
    }, 300);
    return () => window.clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const openEdit = (liq: Liquidacion) => {
    const componentes =
      Number(liq.salario_proporcional) + Number(liq.vacaciones_monto) +
      Number(liq.prima_vacacional) + Number(liq.aguinaldo_proporcional) +
      Number(liq.indemnizacion_3_meses) + Number(liq.prima_antiguedad);
    setEditLiq(liq);
    setEditForm({
      fecha_liquidacion: liq.fecha_liquidacion,
      salario_diario: Number(liq.salario_diario),
      dias_trabajados_periodo: Number(liq.dias_trabajados_periodo),
      salario_proporcional: Number(liq.salario_proporcional),
      dias_vacaciones_pendientes: Number(liq.dias_vacaciones_pendientes),
      vacaciones_monto: Number(liq.vacaciones_monto),
      prima_vacacional: Number(liq.prima_vacacional),
      aguinaldo_proporcional: Number(liq.aguinaldo_proporcional),
      indemnizacion_3_meses: Number(liq.indemnizacion_3_meses),
      prima_antiguedad: Number(liq.prima_antiguedad),
      ajustes: Math.round(Number(liq.total_liquidacion) - componentes),
      comentarios: liq.comentarios || '',
    });
  };

  const editTotal = editForm
    ? Math.round(
        editForm.salario_proporcional + editForm.vacaciones_monto + editForm.prima_vacacional +
        editForm.aguinaldo_proporcional + editForm.indemnizacion_3_meses + editForm.prima_antiguedad +
        editForm.ajustes
      )
    : 0;

  const handleSaveEdit = async () => {
    if (!editLiq || !editForm) return;
    setProcessing(true);
    try {
      const { error } = await supabase
        .from('liquidaciones')
        .update({
          fecha_liquidacion: editForm.fecha_liquidacion,
          salario_diario: editForm.salario_diario,
          dias_trabajados_periodo: editForm.dias_trabajados_periodo,
          salario_proporcional: editForm.salario_proporcional,
          dias_vacaciones_pendientes: editForm.dias_vacaciones_pendientes,
          vacaciones_monto: editForm.vacaciones_monto,
          prima_vacacional: editForm.prima_vacacional,
          aguinaldo_proporcional: editForm.aguinaldo_proporcional,
          indemnizacion_3_meses: editForm.indemnizacion_3_meses,
          prima_antiguedad: editForm.prima_antiguedad,
          total_liquidacion: editTotal,
          comentarios: editForm.comentarios || null,
        })
        .eq('id', editLiq.id);
      if (error) throw error;
      toast.success('Finiquito actualizado');
      setEditLiq(null);
      setEditForm(null);
      loadLiquidaciones();
      onUpdate?.();
    } catch (error: any) {
      console.error('Error updating liquidacion:', error);
      toast.error(error.message || 'Error al actualizar el finiquito');
    } finally {
      setProcessing(false);
    }
  };

  const liquidacionesQuery = useQuery({
    queryKey: ['history-liquidaciones', employeeId, debouncedSearch, onPageChange ? page : 'unpaged'],
    queryFn: async ({ signal }) => {
      let query = supabase.from('liquidaciones').select(`${LIQ_COLUMNS}, employees(nombre, apellido, employee_number, fecha_fin_contrato, tipo_contratacion)`, { count: 'exact' })
        .in('estado', ['pendiente', 'aprobado']);
      if (employeeId !== 'all') query = query.eq('employee_id', employeeId);
      if (debouncedSearch) {
        // Accent-insensitive name search: "jose" also finds "José"
        const all = await queryClient.fetchQuery({
          queryKey: ['liq-employee-names'],
          staleTime: 5 * 60_000,
          queryFn: async () => {
            const { data, error } = await supabase.from('employees').select('id, nombre, apellido');
            if (error) throw error;
            return data ?? [];
          },
        });
        const terms = normalizeText(debouncedSearch).split(/\s+/).filter(Boolean);
        const ids = all.filter((e) => {
          const full = normalizeText(`${e.nombre} ${e.apellido || ''}`);
          return terms.every((t) => full.includes(t));
        }).map((e) => e.id);
        if (ids.length === 0) return { rows: [] as Liquidacion[], count: 0 };
        query = query.in('employee_id', ids);
      }
      query = query.order('created_at', { ascending: false }).order('id');
      if (onPageChange) query = query.range(page * HISTORY_PAGE_SIZE, (page + 1) * HISTORY_PAGE_SIZE - 1);
      const { data, error, count } = await query.abortSignal(signal);
      if (error) throw error;
      return { rows: (data ?? []) as unknown as Liquidacion[], count: count ?? 0 };
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const liquidaciones = liquidacionesQuery.data?.rows ?? [];
  const loadLiquidaciones = () => { void liquidacionesQuery.refetch(); };
  const loading = liquidacionesQuery.isLoading;

  const handleViewPDF = async (pdfPath: string) => {
    try {
      const { data, error } = await supabase.storage
        .from('liquidaciones')
        .createSignedUrl(pdfPath, 3600);
      if (error) throw error;
      window.open(data.signedUrl, '_blank');
    } catch (error) {
      console.error('Error getting PDF URL:', error);
      toast.error('Error al abrir el documento');
    }
  };

  const openSigned = async (path: string) => {
    // Open the window synchronously so mobile browsers don't block it
    const win = window.open('', '_blank');
    const { data, error } = await supabase.storage.from('liquidaciones').createSignedUrl(path, 3600);
    if (error || !data) { win?.close(); toast.error('No se pudo abrir el documento firmado'); return; }
    if (win) win.location.href = data.signedUrl; else window.location.href = data.signedUrl;
  };

  const pickSignedFile = (liq: Liquidacion) => {
    uploadTargetRef.current = liq;
    fileInputRef.current?.click();
  };

  const handleUploadSigned = async (file: File) => {
    const liq = uploadTargetRef.current;
    if (!liq) return;
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') { toast.error('Solo fotos o PDF'); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error('El archivo no debe pasar de 10 MB'); return; }
    setUploadingId(liq.id);
    try {
      const ext = (file.name.split('.').pop() || (file.type === 'application/pdf' ? 'pdf' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `firmados/${liq.employee_id}/${liq.id}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('liquidaciones').upload(path, file, { contentType: file.type });
      if (upErr) throw upErr;
      const { error } = await supabase.from('liquidaciones')
        .update({ documento_firmado_url: path, documento_firmado_at: new Date().toISOString() })
        .eq('id', liq.id);
      if (error) throw error;
      toast.success('Documento firmado guardado');
      setSelectedLiquidacion((cur) => cur && cur.id === liq.id ? { ...cur, documento_firmado_url: path } : cur);
      void queryClient.invalidateQueries({ queryKey: ['history-liquidaciones'] });
    } catch (e: any) {
      console.error('Error uploading signed doc:', e);
      toast.error(e.message || 'No se pudo subir el documento');
    } finally {
      setUploadingId(null);
      uploadTargetRef.current = null;
    }
  };

  const buildLiquidacionHtml = async (liq: Liquidacion): Promise<string> => {
    const emp = await queryClient.fetchQuery({
      queryKey: ['liq-employee', liq.employee_id],
      staleTime: 5 * 60_000,
      queryFn: async () => {
        const { data, error } = await supabase
          .from('employees')
          .select('nombre, apellido, fecha_ingreso, salario_mensual, bono_puntualidad, bono_productividad')
          .eq('id', liq.employee_id)
          .maybeSingle();
        if (error) throw error;
        return data;
      },
    });
    if (!emp) throw new Error('No se encontró el empleado');

    const fechaLiquidacion = new Date(liq.fecha_liquidacion + 'T12:00:00');
    const employeeData = {
      nombre: emp.nombre,
      apellido: emp.apellido,
      fecha_ingreso: emp.fecha_ingreso,
      salario_mensual: Number(emp.salario_mensual),
    };

    if (liq.tipo === 'renuncia' || liq.tipo === 'periodo_prueba') {
      const baseSum = Number(liq.salario_proporcional) + Number(liq.vacaciones_monto) +
        Number(liq.prima_vacacional) + Number(liq.aguinaldo_proporcional);
      const bonosProporcionales = Math.max(0, Math.round(Number(liq.total_liquidacion) - baseSum));
      const bonosMensuales = Number(emp.bono_puntualidad || 0) + Number(emp.bono_productividad || 0);
      const bonosDesc = [
        Number(emp.bono_puntualidad) > 0 ? 'puntualidad' : '',
        Number(emp.bono_productividad) > 0 ? 'productividad' : '',
      ].filter(Boolean).join(' y ');

      return generateFiniquitoPDFHtml({
        employee: employeeData,
        fechaFiniquito: fechaLiquidacion,
        percepciones: {
          salarioDiario: Number(liq.salario_diario),
          diasProporcionales: Number(liq.dias_trabajados_periodo),
          salarioProporcional: Number(liq.salario_proporcional),
          bonosProporcionales,
          diasVacaciones: Number(liq.dias_vacaciones_pendientes),
          vacacionesMonto: Number(liq.vacaciones_monto),
          primaVacacional: Number(liq.prima_vacacional),
          aguinaldoProporcional: Number(liq.aguinaldo_proporcional),
          total: Number(liq.total_liquidacion),
        },
        bonosDescripcion: bonosDesc ? `por ${bonosDesc}` : '',
        bonosMensuales,
        tipo: liq.tipo,
        motivo: liq.tipo === 'periodo_prueba' ? (liq.comentarios || '').match(/Motivo: ([^.]+)/)?.[1] : undefined,
      } as any);
    }
    return generateLiquidacionPDFHtml({
      employee: employeeData,
      fechaLiquidacion,
      yearsOfService: Math.max(0, Math.floor((fechaLiquidacion.getTime() - new Date(emp.fecha_ingreso + 'T12:00:00').getTime()) / (365.25 * 24 * 60 * 60 * 1000))),
      percepciones: {
        salarioDiario: Number(liq.salario_diario),
        diasProporcionales: Number(liq.dias_trabajados_periodo),
        salarioProporcional: Number(liq.salario_proporcional),
        diasVacaciones: Number(liq.dias_vacaciones_pendientes),
        vacacionesMonto: Number(liq.vacaciones_monto),
        primaVacacional: Number(liq.prima_vacacional),
        aguinaldoProporcional: Number(liq.aguinaldo_proporcional),
        indemnizacion3Meses: Number(liq.indemnizacion_3_meses),
        primaAntiguedad: Number(liq.prima_antiguedad),
        total: Number(liq.total_liquidacion),
      },
      comentarios: liq.comentarios || '',
    });
  };

  const openPreview = async (liq: Liquidacion) => {
    setProcessing(true);
    try {
      const html = await buildLiquidacionHtml(liq);
      const nombreCompleto = `${liq.employees.nombre} ${liq.employees.apellido || ''}`.trim();
      const tipoDocumento = liq.tipo !== 'desvinculacion' ? 'Finiquito' : 'Liquidación';
      setPreviewTitle(`${nombreCompleto} (${tipoDocumento})`);
      setPreviewHtml(html);
    } catch (error: any) {
      console.error('Error building preview:', error);
      toast.error(error.message || 'No se pudo generar la vista imprimible');
    } finally {
      setProcessing(false);
    }
  };

  const handleReprintPDF = async (liq: Liquidacion) => {
    setProcessing(true);
    try {
      printHtmlDocument(await buildLiquidacionHtml(liq));
    } catch (error: any) {
      console.error('Error reprinting PDF:', error);
      toast.error(error.message || 'Error al imprimir');
    } finally {
      setProcessing(false);
    }
  };

  const handleApprove = async () => {
    if (!selectedLiquidacion) return;
    setProcessing(true);

    try {
      // Update liquidacion status
      const { error: updateError } = await supabase
        .from('liquidaciones')
        .update({
          estado: 'aprobado',
          aprobado_at: new Date().toISOString(),
          aprobado_por: user?.id,
        })
        .eq('id', selectedLiquidacion.id);

      if (updateError) throw updateError;

      // Mark employee as inactive
      const motivoTexto = selectedLiquidacion.tipo === 'renuncia' ? 'Renuncia voluntaria' : selectedLiquidacion.tipo === 'periodo_prueba' ? 'Fin de periodo de prueba (Art. 39-A LFT)' : 'Desvinculación';
      const comentarioLiquidacion = `[LIQUIDACIÓN ${new Date().toLocaleDateString('es-MX')}] ${motivoTexto}. Total: $${selectedLiquidacion.total_liquidacion.toLocaleString('es-MX')}. ${selectedLiquidacion.comentarios || ''}`;

      const { error: employeeError } = await supabase
        .from('employees')
        .update({
          activo: false,
          comentarios: comentarioLiquidacion
        })
        .eq('id', selectedLiquidacion.employee_id);

      if (employeeError) throw employeeError;

      toast.success('Liquidación aprobada. Empleado marcado como inactivo.');
      setSelectedLiquidacion(null);
      setActionType(null);
      loadLiquidaciones();
      onUpdate?.();
    } catch (error: any) {
      console.error('Error approving liquidacion:', error);
      toast.error(error.message || 'Error al aprobar la liquidación');
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!selectedLiquidacion || !rejectReason.trim()) {
      toast.error('Debes proporcionar un motivo de rechazo');
      return;
    }
    setProcessing(true);

    try {
      const { error } = await supabase
        .from('liquidaciones')
        .update({
          estado: 'rechazado',
          rechazado_motivo: rejectReason,
        })
        .eq('id', selectedLiquidacion.id);

      if (error) throw error;

      toast.success('Liquidación rechazada');
      setSelectedLiquidacion(null);
      setActionType(null);
      setRejectReason('');
      loadLiquidaciones();
      onUpdate?.();
    } catch (error: any) {
      console.error('Error rejecting liquidacion:', error);
      toast.error(error.message || 'Error al rechazar la liquidación');
    } finally {
      setProcessing(false);
    }
  };

  const handleCancel = async () => {
    if (!selectedLiquidacion) return;
    setProcessing(true);

    try {
      const { error } = await supabase
        .from('liquidaciones')
        .update({ estado: 'cancelado' })
        .eq('id', selectedLiquidacion.id);

      if (error) throw error;

      toast.success('Liquidación cancelada');
      setSelectedLiquidacion(null);
      setActionType(null);
      loadLiquidaciones();
      onUpdate?.();
    } catch (error: any) {
      console.error('Error cancelling liquidacion:', error);
      toast.error(error.message || 'Error al cancelar la liquidación');
    } finally {
      setProcessing(false);
    }
  };

  const handleRevert = async () => {
    if (!selectedLiquidacion) return;
    setProcessing(true);

    try {
      // 1. Mark liquidación as reverted
      const { error: liqError } = await supabase
        .from('liquidaciones')
        .update({ estado: 'cancelado' })
        .eq('id', selectedLiquidacion.id);

      if (liqError) throw liqError;

      // 2. Reactivate the employee
      const { error: empError } = await supabase
        .from('employees')
        .update({ activo: true, portal_blocked: false })
        .eq('id', selectedLiquidacion.employee_id);

      if (empError) throw empError;

      // 3. Try to re-enable auth user access
      try {
        await supabase.functions.invoke('toggle-employee-access', {
          body: { employeeId: selectedLiquidacion.employee_id, block: false },
        });
      } catch (e) {
        console.warn('Could not toggle access:', e);
      }

      toast.success('Liquidación revertida. Empleado reactivado.');
      setSelectedLiquidacion(null);
      setActionType(null);
      loadLiquidaciones();
      onUpdate?.();
    } catch (error: any) {
      console.error('Error reverting liquidacion:', error);
      toast.error(error.message || 'Error al revertir la liquidación');
    } finally {
      setProcessing(false);
    }
  };

  const getStatusBadge = (estado: string) => {
    switch (estado) {
      case 'pendiente':
        return <Badge variant="outline" className="bg-muted text-muted-foreground border-border"><Clock className="h-3 w-3 mr-1" />Pendiente</Badge>;
      case 'aprobado':
        return <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30"><CheckCircle className="h-3 w-3 mr-1" />Aprobado</Badge>;
      case 'rechazado':
        return <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30"><XCircle className="h-3 w-3 mr-1" />Rechazado</Badge>;
      case 'cancelado':
        return <Badge variant="secondary"><XCircle className="h-3 w-3 mr-1" />Cancelado</Badge>;
      default:
        return <Badge variant="secondary">{estado}</Badge>;
    }
  };

  const getTipoBadge = (tipo: string) => {
    if (tipo === 'periodo_prueba') return <Badge variant="secondary">Fin de periodo de prueba</Badge>;
    return tipo === 'renuncia'
      ? <Badge variant="outline">Renuncia</Badge>
      : <Badge variant="destructive">Desvinculación</Badge>;
  };

  // Solo presentación: acciones existentes compartidas por lista móvil y tabla de escritorio.
  const renderActions = (liq: Liquidacion) => { const nombre = `${liq.employees.nombre} ${liq.employees.apellido || ''}`.trim(); return (
              <div className="flex items-center gap-1">
                <Button className="admin-touch rounded-lg" size="sm" variant="outline" onClick={() => { setSelectedLiquidacion(liq); setActionType('view'); }}>Ver detalle</Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-9 w-9"
                  title={liq.documento_firmado_url ? 'Reemplazar firmado' : 'Subir firmado'}
                  aria-label={`Subir documento firmado de ${nombre}`}
                  disabled={uploadingId === liq.id}
                  onClick={() => pickSignedFile(liq)}
                >
                  <Upload className={`h-4 w-4 ${uploadingId === liq.id ? 'animate-pulse' : ''}`} />
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-9 w-9" title="Acciones" aria-label={`Acciones de ${liq.employees.nombre}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent className="rounded-xl shadow-elev-lg" align="end">
                    <DropdownMenuItem className="admin-touch rounded-lg" disabled={processing} onSelect={() => void openPreview(liq)}><Eye className="h-4 w-4 mr-2" />Ver PDF imprimible</DropdownMenuItem>
                    <DropdownMenuItem className="admin-touch rounded-lg" disabled={processing} onSelect={() => void handleReprintPDF(liq)}><Printer className="h-4 w-4 mr-2" />Imprimir</DropdownMenuItem>
                    {liq.documento_firmado_url && <DropdownMenuItem className="admin-touch rounded-lg" onSelect={() => void openSigned(liq.documento_firmado_url!)}><FileCheck className="h-4 w-4 mr-2" />Ver firmado</DropdownMenuItem>}
                    <DropdownMenuItem className="admin-touch rounded-lg" onSelect={() => pickSignedFile(liq)}><Upload className="h-4 w-4 mr-2" />{liq.documento_firmado_url ? 'Reemplazar firmado' : 'Subir firmado'}</DropdownMenuItem>
                    {liq.pdf_url && <DropdownMenuItem className="admin-touch rounded-lg" onSelect={() => { if (liq.pdf_url) void handleViewPDF(liq.pdf_url); }}><FileDown className="h-4 w-4 mr-2" />PDF guardado</DropdownMenuItem>}
                    {liq.pdf_url && <DropdownMenuItem className="admin-touch rounded-lg" onSelect={() => setEmailLiq(liq)}><Mail className="h-4 w-4 mr-2" />Enviar</DropdownMenuItem>}
                    {liq.estado === 'pendiente' && isAdmin && <DropdownMenuItem className="admin-touch rounded-lg" onSelect={() => openEdit(liq)}><Pencil className="h-4 w-4 mr-2" />Editar</DropdownMenuItem>}
                    {(liq.estado === 'pendiente' || (liq.estado === 'aprobado' && isAdmin)) && <DropdownMenuSeparator />}
                    {liq.estado === 'aprobado' && isAdmin && <DropdownMenuItem className="admin-touch rounded-lg" onSelect={() => { setSelectedLiquidacion(liq); setActionType('revert'); }}><Undo2 className="h-4 w-4 mr-2" />Revertir</DropdownMenuItem>}
                    {liq.estado === 'pendiente' && <>
                      {isAdmin && <><DropdownMenuItem className="admin-touch rounded-lg" onSelect={() => { setSelectedLiquidacion(liq); setActionType('approve'); }}><CheckCircle className="h-4 w-4 mr-2" />Aprobar</DropdownMenuItem><DropdownMenuItem className="text-destructive admin-touch" onSelect={() => { setSelectedLiquidacion(liq); setActionType('reject'); }}><XCircle className="h-4 w-4 mr-2" />Rechazar</DropdownMenuItem></>}
                      <DropdownMenuItem className="text-destructive admin-touch" onSelect={() => { setSelectedLiquidacion(liq); setActionType('cancel'); }}>Cancelar</DropdownMenuItem>
                    </>}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
  ); };
  const liqTone = (e: string) => e === 'aprobado' ? 'primary' as const : e === 'pendiente' ? 'warm' as const : e === 'rechazado' ? 'destructive' as const : 'muted' as const;
  const liqLabel = (e: string) => ({ aprobado: 'Aprobado', pendiente: 'Pendiente', rechazado: 'Rechazado', cancelado: 'Cancelado' } as Record<string, string>)[e] ?? e;
  const tipoLabel = (t: string) => t === 'periodo_prueba' ? 'Fin de periodo de prueba' : t === 'renuncia' ? 'Renuncia' : 'Desvinculación';
  const onLiqSort = (k: LiqSortKey) => setLiqSort(x => toggleSort(x, k));
  const liqValue = (l: Liquidacion) => ({ empleado: `${l.employees.nombre} ${l.employees.apellido || ''}`, fecha: l.fecha_liquidacion, tipo: tipoLabel(l.tipo), estado: l.estado, total: Number(l.total_liquidacion) })[liqSort.key];
  const sortedLiquidaciones = [...liquidaciones].sort((a, b) => compareValues(liqValue(a), liqValue(b)) * (liqSort.direction === 'asc' ? 1 : -1));

  const pendingCount = liquidaciones.filter(l => l.estado === 'pendiente').length;
  const hasFilters = employeeId !== 'all' || !!debouncedSearch;

  let body: React.ReactNode;
  if (loading) body = <TableSkeleton rows={5} />;
  else if (liquidacionesQuery.isError) body = <ErrorState message={<>No se pudieron cargar las bajas de empleados.</>} onRetry={loadLiquidaciones} />;
  else if (liquidaciones.length === 0) body = <EmptyState icon={AlertTriangle} text={<>{hasFilters ? 'No hay liquidaciones con este filtro' : 'No hay liquidaciones registradas'}</>} action={hasFilters ? <Button className="admin-touch rounded-lg" variant="ghost" onClick={() => { setSearch(''); onClearFilters?.(); }}>Limpiar filtros</Button> : undefined} />;
  else body = (<>
    <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:block"><table className="w-full text-sm">
      <thead className="border-b border-border bg-muted/40"><tr>
        <SortHeader sort={liqSort} sortKey="empleado" onSort={onLiqSort} className="pl-4">Empleado</SortHeader>
        <SortHeader sort={liqSort} sortKey="fecha" onSort={onLiqSort}>Fecha</SortHeader>
        <SortHeader sort={liqSort} sortKey="tipo" onSort={onLiqSort}>Tipo</SortHeader>
        <SortHeader sort={liqSort} sortKey="estado" onSort={onLiqSort}>Estado</SortHeader>
        <SortHeader sort={liqSort} sortKey="total" onSort={onLiqSort} className="text-right">Total</SortHeader>
        <th scope="col" className="h-11 px-4 text-right text-xs font-medium text-muted-foreground">Acciones</th>
      </tr></thead>
      <tbody className="divide-y divide-border">{sortedLiquidaciones.map(liq => <tr key={liq.id} onClick={() => { setSelectedLiquidacion(liq); setActionType('view'); }} className="cursor-pointer hover:bg-muted/40">
        <td className="px-4 py-3"><p className="font-medium">{liq.employees.nombre} {liq.employees.apellido || ''}</p>{liq.employees.employee_number != null && <p className="text-xs text-muted-foreground">#{liq.employees.employee_number}</p>}</td>
        <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{new Date(liq.fecha_liquidacion + 'T12:00:00').toLocaleDateString('es-MX')}</td>
        <td className="px-3 py-3">{tipoLabel(liq.tipo)}</td>
        <td className="px-3 py-3"><div className="flex flex-col gap-0.5"><StatusIndicator tone={liqTone(liq.estado)}>{liqLabel(liq.estado)}</StatusIndicator><StatusIndicator tone={liq.documento_firmado_url ? 'primary' : 'muted'}>{liq.documento_firmado_url ? 'Firmado' : 'Sin firma'}</StatusIndicator></div></td>
        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{fmtMx(Number(liq.total_liquidacion))}</td>
        <td className="px-4 py-3" onClick={e => e.stopPropagation()}><div className="flex justify-end">{renderActions(liq)}</div></td>
      </tr>)}</tbody>
    </table></div>
    <div className="rounded-xl border bg-card divide-y shadow-elev-sm lg:hidden">
      {liquidaciones.map((liq) => {
        const nombre = `${liq.employees.nombre} ${liq.employees.apellido || ''}`.trim();
        const initials = `${liq.employees.nombre?.[0] || ''}${liq.employees.apellido?.[0] || ''}`.toUpperCase();
        return (
          <div key={liq.id} className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-muted/40 transition-colors">
            <button
              type="button"
              className="flex items-center gap-3 min-w-0 flex-1 text-left"
              onClick={() => { setSelectedLiquidacion(liq); setActionType('view'); }}
            >
              <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 text-sm font-semibold">{initials || <User className="h-4 w-4" />}</div>
              <div className="min-w-0">
                <div className="font-semibold truncate">{nombre}</div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground mt-0.5">
                  {liq.employees.employee_number != null && <span>#{liq.employees.employee_number}</span>}
                  <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{new Date(liq.fecha_liquidacion + 'T12:00:00').toLocaleDateString('es-MX')}</span>
                  <span>{tipoLabel(liq.tipo)}</span>
                  <StatusIndicator tone={liqTone(liq.estado)}>{liqLabel(liq.estado)}</StatusIndicator>
                  <StatusIndicator tone={liq.documento_firmado_url ? 'primary' : 'muted'}>{liq.documento_firmado_url ? 'Firmado' : 'Sin firma'}</StatusIndicator>
                </div>
              </div>
            </button>

            <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3">
              <div className="text-lg font-bold text-foreground tabular-nums">{fmtMx(Number(liq.total_liquidacion))}</div>
              {renderActions(liq)}
            </div>
          </div>
        );
      })}
    </div>
  </>);

  return (
    <>
      <div className="space-y-3">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar empleado por nombre o apellido..."
            className="pl-9 admin-field h-11 rounded-lg text-base lg:h-10 lg:text-sm"
            aria-label="Buscar empleado"
          />
        </div>

        {pendingCount > 0 && isAdmin && (
          <div className="flex items-center gap-2 p-3 bg-muted border border-border rounded-lg">
            <Clock className="h-5 w-5 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">
              {pendingCount} liquidación{pendingCount !== 1 ? 'es' : ''} pendiente{pendingCount !== 1 ? 's' : ''} de aprobación
            </span>
          </div>
        )}

        {body}
      </div>

      {onPageChange && !loading && <HistoryPagination page={page} count={liquidacionesQuery.data?.count ?? 0} onChange={onPageChange} loading={liquidacionesQuery.isFetching} />}

      {/* Detail/Action Dialog */}
      <Dialog open={!!selectedLiquidacion && !!actionType} onOpenChange={() => {
        setSelectedLiquidacion(null);
        setActionType(null);
        setRejectReason('');
      }}>
        <DialogContent className="w-[95vw] max-w-lg sm:max-w-xl max-h-[90vh] flex flex-col p-0 rounded-xl shadow-elev-lg">
          <DialogHeader className="p-4 sm:p-6 pb-2">
            <DialogTitle>
              {actionType === 'view' && 'Detalle de Liquidación'}
              {actionType === 'approve' && 'Aprobar Liquidación'}
              {actionType === 'reject' && 'Rechazar Liquidación'}
              {actionType === 'cancel' && 'Cancelar Liquidación'}
              {actionType === 'revert' && 'Revertir Liquidación'}
            </DialogTitle>
          </DialogHeader>

          <ScrollArea className="flex-1 px-4 sm:px-6">
            {selectedLiquidacion && (
              <div className="space-y-4 pb-4">
                {/* Employee info */}
                <div className="bg-muted/50 rounded-lg p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{selectedLiquidacion.employees.nombre} {selectedLiquidacion.employees.apellido}</span>
                    {getTipoBadge(selectedLiquidacion.tipo)}
                  </div>
                </div>

                <Separator />

                {/* Breakdown */}
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Salario proporcional ({selectedLiquidacion.dias_trabajados_periodo} días)</span>
                    <span>${selectedLiquidacion.salario_proporcional.toLocaleString('es-MX')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Vacaciones ({selectedLiquidacion.dias_vacaciones_pendientes} días)</span>
                    <span>${selectedLiquidacion.vacaciones_monto.toLocaleString('es-MX')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Prima vacacional (25%)</span>
                    <span>${selectedLiquidacion.prima_vacacional.toLocaleString('es-MX')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Aguinaldo proporcional</span>
                    <span>${selectedLiquidacion.aguinaldo_proporcional.toLocaleString('es-MX')}</span>
                  </div>
                  {selectedLiquidacion.tipo === 'desvinculacion' && (
                    <>
                      <div className="flex justify-between text-destructive">
                        <span>Indemnización 3 meses</span>
                        <span>${selectedLiquidacion.indemnizacion_3_meses.toLocaleString('es-MX')}</span>
                      </div>
                      <div className="flex justify-between text-destructive">
                        <span>Prima de antigüedad</span>
                        <span>${selectedLiquidacion.prima_antiguedad.toLocaleString('es-MX')}</span>
                      </div>
                    </>
                  )}
                  <Separator />
                  <div className="flex justify-between font-bold text-lg">
                    <span>Total</span>
                    <span className="text-primary">${selectedLiquidacion.total_liquidacion.toLocaleString('es-MX')}</span>
                  </div>
                </div>

                {(() => {
                  const dias = diasQuincenaHasta(selectedLiquidacion.fecha_liquidacion);
                  const importe = Math.round(dias * Number(selectedLiquidacion.salario_diario));
                  const yaIncluido = Number(selectedLiquidacion.salario_proporcional) > 0;
                  if (yaIncluido) return null;
                  return (
                    <div className="rounded-lg border border-dashed p-3 text-sm space-y-1 bg-muted/40">
                      <p className="font-medium">Escenario con la última quincena laborada</p>
                      <div className="flex justify-between text-muted-foreground">
                        <span>Última quincena ({dias} días × {fmtMx(Number(selectedLiquidacion.salario_diario))})</span>
                        <span>{fmtMx(importe)}</span>
                      </div>
                      <div className="flex justify-between font-semibold">
                        <span>Total si se incluyera</span>
                        <span>{fmtMx(Number(selectedLiquidacion.total_liquidacion) + importe)}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Esta quincena ya fue pagada en nómina, por eso no se suma al finiquito.
                      </p>
                    </div>
                  );
                })()}

                {actionType === 'view' && (
                  <div className="rounded-lg border p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm">
                      <FileCheck className={`h-4 w-4 ${selectedLiquidacion.documento_firmado_url ? 'text-primary' : 'text-muted-foreground'}`} />
                      <span>{selectedLiquidacion.documento_firmado_url ? 'Documento firmado guardado' : 'Aún no se sube el documento firmado'}</span>
                    </div>
                    <div className="flex gap-2">
                      {selectedLiquidacion.documento_firmado_url && (
                        <Button className="admin-touch rounded-lg" size="sm" variant="outline" onClick={() => void openSigned(selectedLiquidacion.documento_firmado_url!)}>Ver firmado</Button>
                      )}
                      <Button size="sm" variant="outline" className="gap-1 admin-touch" disabled={uploadingId === selectedLiquidacion.id} onClick={() => pickSignedFile(selectedLiquidacion)}>
                        <Upload className="h-4 w-4" />
                        {uploadingId === selectedLiquidacion.id ? 'Subiendo...' : selectedLiquidacion.documento_firmado_url ? 'Reemplazar' : 'Subir firmado'}
                      </Button>
                    </div>
                  </div>
                )}

                {selectedLiquidacion.comentarios && (
                  <>
                    <Separator />
                    <div>
                      <Label className="text-xs text-muted-foreground">Comentarios</Label>
                      <p className="text-sm mt-1">{selectedLiquidacion.comentarios}</p>
                    </div>
                  </>
                )}

                {actionType === 'reject' && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <Label>Motivo del rechazo *</Label>
                      <Textarea
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Explica el motivo del rechazo..."
                        className="min-h-[80px] admin-field"
                      />
                    </div>
                  </>
                )}

                {actionType === 'cancel' && (
                  <div className="p-3 bg-muted border border-border rounded-lg text-sm text-muted-foreground">
                    ¿Estás seguro que deseas cancelar esta liquidación? Esta acción no se puede deshacer.
                  </div>
                )}

                {actionType === 'approve' && (
                  <div className="p-3 bg-primary/10 border border-primary/30 rounded-lg text-sm text-primary">
                    Al aprobar, el empleado será marcado como inactivo y la liquidación quedará registrada.
                  </div>
                )}

                {actionType === 'revert' && (
                  <div className="p-3 bg-muted border border-border rounded-lg text-sm text-muted-foreground">
                    Al revertir, el empleado será reactivado y su acceso al portal será restaurado. La liquidación será marcada como cancelada.
                  </div>
                )}
              </div>
            )}
          </ScrollArea>

          <DialogFooter className="p-4 sm:p-6 pt-2 border-t gap-2">
            {actionType === 'view' && selectedLiquidacion && (
              <div className="flex flex-wrap gap-2 mr-auto">
                <Button className="gap-1 admin-touch" disabled={processing} onClick={() => void openPreview(selectedLiquidacion)}>
                  <Eye className="h-4 w-4" />
                  Ver PDF imprimible
                </Button>
                {selectedLiquidacion.pdf_url && (
                  <Button
                    variant="outline"
                    className="gap-1 admin-touch"
                    onClick={() => {
                      setEmailLiq(selectedLiquidacion);
                      setSelectedLiquidacion(null);
                      setActionType(null);
                    }}
                  >
                    <Mail className="h-4 w-4" />
                    Enviar
                  </Button>
                )}
              </div>
            )}
            <Button className="admin-touch rounded-lg"
              variant="outline"
              onClick={() => {
                setSelectedLiquidacion(null);
                setActionType(null);
                setRejectReason('');
              }}
              disabled={processing}
            >
              {actionType === 'view' ? 'Cerrar' : 'Cancelar'}
            </Button>

            {actionType === 'approve' && (
              <Button className="admin-touch rounded-lg" onClick={handleApprove} disabled={processing}>
                {processing ? 'Procesando...' : 'Confirmar Aprobación'}
              </Button>
            )}

            {actionType === 'reject' && (
              <Button className="admin-touch rounded-lg" variant="destructive" onClick={handleReject} disabled={processing || !rejectReason.trim()}>
                {processing ? 'Procesando...' : 'Confirmar Rechazo'}
              </Button>
            )}

            {actionType === 'cancel' && (
              <Button className="admin-touch rounded-lg" variant="destructive" onClick={handleCancel} disabled={processing}>
                {processing ? 'Procesando...' : 'Confirmar Cancelación'}
              </Button>
            )}

            {actionType === 'revert' && (
              <Button className="admin-touch rounded-lg" variant="destructive" onClick={handleRevert} disabled={processing}>
                {processing ? 'Procesando...' : 'Confirmar Reversión'}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Printable preview */}
      <Dialog open={!!previewHtml} onOpenChange={(v) => { if (!v) setPreviewHtml(null); }}>
        <DialogContent className="w-[96vw] max-w-4xl h-[92vh] flex flex-col p-0 gap-0 rounded-xl shadow-elev-lg">
          <DialogHeader className="p-3 sm:p-4 border-b flex-row items-center justify-between space-y-0 gap-2 mr-14">
            <DialogTitle className="min-w-0 flex-1 text-sm sm:text-base">{previewTitle}</DialogTitle>
            <div className="flex items-center gap-2 flex-shrink-0">
              <Button size="sm" variant="outline" className="gap-1 admin-touch" onClick={() => setPreviewHtml(null)}>
                <X className="h-4 w-4" /> Cerrar
              </Button>
              <Button size="sm" className="gap-1 admin-touch" onClick={() => previewFrameRef.current?.contentWindow?.print()}>
                <Printer className="h-4 w-4" /> Imprimir
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 bg-muted p-2 sm:p-4 overflow-hidden">
            {previewHtml && (
              <iframe ref={previewFrameRef} title="Vista imprimible" srcDoc={previewHtml} className="w-full h-full rounded-lg border bg-background" />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void handleUploadSigned(f); }}
      />

      {/* Edit Dialog */}
      <Dialog open={!!editLiq} onOpenChange={(v) => { if (!v) { setEditLiq(null); setEditForm(null); } }}>
        <DialogContent className="w-[95vw] max-w-lg sm:max-w-xl max-h-[90vh] flex flex-col p-0 rounded-xl shadow-elev-lg">
          <DialogHeader className="p-4 sm:p-6 pb-2">
            <DialogTitle>Editar finiquito</DialogTitle>
          </DialogHeader>

          <ScrollArea className="flex-1 px-4 sm:px-6">
            {editLiq && editForm && (
              <div className="space-y-4 pb-4">
                <div className="bg-muted/50 rounded-lg p-3 text-sm font-medium">
                  {editLiq.employees.nombre} {editLiq.employees.apellido}
                </div>

                <div className="space-y-2">
                  <Label>Fecha del finiquito</Label>
                  <Input className="admin-field rounded-lg"
                    type="date"
                    value={editForm.fecha_liquidacion}
                    onChange={(e) => setEditForm({ ...editForm, fecha_liquidacion: e.target.value })}
                  />
                  {editLiq.employees.fecha_fin_contrato && (
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        Fin de contrato del empleado:{' '}
                        {new Date(editLiq.employees.fecha_fin_contrato + 'T12:00:00').toLocaleDateString('es-MX')}
                      </span>
                      {editForm.fecha_liquidacion !== editLiq.employees.fecha_fin_contrato && (
                        <Button className="admin-touch rounded-lg"
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => { if (editLiq.employees.fecha_fin_contrato) setEditForm({ ...editForm, fecha_liquidacion: editLiq.employees.fecha_fin_contrato }); }}
                        >
                          Usar esa fecha
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Salario diario</Label>
                    <Input className="admin-field rounded-lg" type="number" value={editForm.salario_diario}
                      onChange={(e) => setEditForm({ ...editForm, salario_diario: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Días trabajados</Label>
                    <Input className="admin-field rounded-lg" type="number" value={editForm.dias_trabajados_periodo}
                      onChange={(e) => {
                        const dias = Number(e.target.value);
                        setEditForm({
                          ...editForm,
                          dias_trabajados_periodo: dias,
                          salario_proporcional: Math.round(dias * editForm.salario_diario),
                        });
                      }} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Salario proporcional</Label>
                    <Input className="admin-field rounded-lg" type="number" value={editForm.salario_proporcional}
                      onChange={(e) => setEditForm({ ...editForm, salario_proporcional: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Días de vacaciones</Label>
                    <Input className="admin-field rounded-lg" type="number" value={editForm.dias_vacaciones_pendientes}
                      onChange={(e) => setEditForm({ ...editForm, dias_vacaciones_pendientes: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Monto vacaciones</Label>
                    <Input className="admin-field rounded-lg" type="number" value={editForm.vacaciones_monto}
                      onChange={(e) => setEditForm({ ...editForm, vacaciones_monto: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Prima vacacional</Label>
                    <Input className="admin-field rounded-lg" type="number" value={editForm.prima_vacacional}
                      onChange={(e) => setEditForm({ ...editForm, prima_vacacional: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Aguinaldo proporcional</Label>
                    <Input className="admin-field rounded-lg" type="number" value={editForm.aguinaldo_proporcional}
                      onChange={(e) => setEditForm({ ...editForm, aguinaldo_proporcional: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Otros ajustes (bonos / adeudos)</Label>
                    <Input className="admin-field rounded-lg" type="number" value={editForm.ajustes}
                      onChange={(e) => setEditForm({ ...editForm, ajustes: Number(e.target.value) })} />
                  </div>
                  {editLiq.tipo === 'desvinculacion' && (
                    <>
                      <div className="space-y-1">
                        <Label className="text-xs">Indemnización 3 meses</Label>
                        <Input className="admin-field rounded-lg" type="number" value={editForm.indemnizacion_3_meses}
                          onChange={(e) => setEditForm({ ...editForm, indemnizacion_3_meses: Number(e.target.value) })} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Prima de antigüedad</Label>
                        <Input className="admin-field rounded-lg" type="number" value={editForm.prima_antiguedad}
                          onChange={(e) => setEditForm({ ...editForm, prima_antiguedad: Number(e.target.value) })} />
                      </div>
                    </>
                  )}
                </div>

                {(() => {
                  const dias = diasQuincenaHasta(editForm.fecha_liquidacion);
                  const importe = Math.round(dias * editForm.salario_diario);
                  return (
                    <div className="rounded-lg border border-dashed p-3 text-sm space-y-1 bg-muted/40">
                      <p className="font-medium">Última quincena laborada</p>
                      <div className="flex justify-between text-muted-foreground">
                        <span>{dias} días × {fmtMx(editForm.salario_diario)}</span>
                        <span>{fmtMx(importe)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Total con esa quincena incluida</span>
                        <span className="font-semibold">{fmtMx(editTotal - editForm.salario_proporcional + importe)}</span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-1 admin-touch"
                        onClick={() => setEditForm({
                          ...editForm,
                          dias_trabajados_periodo: dias,
                          salario_proporcional: importe,
                        })}
                      >
                        Incluir última quincena
                      </Button>
                    </div>
                  );
                })()}

                <div className="space-y-1">
                  <Label className="text-xs">Comentarios</Label>
                  <Textarea
                    value={editForm.comentarios}
                    onChange={(e) => setEditForm({ ...editForm, comentarios: e.target.value })}
                    className="min-h-[70px] admin-field"
                  />
                </div>

                <Separator />
                <div className="flex justify-between font-bold text-lg">
                  <span>Total</span>
                  <span className="text-primary">{fmtMx(editTotal)}</span>
                </div>
              </div>
            )}
          </ScrollArea>

          <DialogFooter className="p-4 sm:p-6 pt-2 border-t gap-2">
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => { setEditLiq(null); setEditForm(null); }} disabled={processing}>
              Cancelar
            </Button>
            <Button className="admin-touch rounded-lg" onClick={handleSaveEdit} disabled={processing}>
              {processing ? 'Guardando...' : 'Guardar cambios'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {emailLiq && (
        <EnviarLiquidacionDialog
          open={!!emailLiq}
          onOpenChange={(v) => !v && setEmailLiq(null)}
          liquidacionId={emailLiq.id}
          employeeName={`${emailLiq.employees.nombre} ${emailLiq.employees.apellido || ''}`.trim()}
          tipo={emailLiq.tipo}
        />
      )}
    </>
  );
};

export default LiquidacionesList;
