import { readVacationHistory } from '@/lib/vacationHistory';
import { vacationBalance } from '@/lib/vacationBalance';
import type { VacationCycle } from '@/lib/vacationBalance';
import VacationExpiryNotice from '@/components/portal/VacationExpiryNotice';
import { openPrivateFile } from '@/lib/privateStorage';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { getSucursalesActivas } from '@/lib/appCache';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Plus, Plane, DollarSign, CalendarOff, Clock, Building2,
  ClipboardList, ArrowLeft, Info, ChevronRight, TrendingDown, TrendingUp, Gift, ListFilter, CalendarIcon
} from 'lucide-react';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { format } from 'date-fns';

const safeFormat = (dateStr: string | null | undefined, pattern: string, suffix = '') => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr + suffix);
    return isNaN(d.getTime()) ? '—' : format(d, pattern);
  } catch { return '—'; }
};

// ── Types ──
type RequestType = 'vacation' | 'advance' | 'justified_absence' | 'schedule_change' | 'branch_transfer';
type ScheduleSubtype = 'cambio_horario' | 'llegada_tarde' | 'salida_temprana';
type FilterType = 'all' | RequestType;

const TYPE_CONFIG: Record<RequestType, { label: string; icon: typeof Plane; color: string; description: string }> = {
  vacation: { label: 'Vacaciones', icon: Plane, color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400', description: 'Solicita días de descanso' },
  advance: { label: 'Adelanto', icon: DollarSign, color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400', description: 'Pide un adelanto de sueldo' },
  justified_absence: { label: 'Licencia', icon: CalendarOff, color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400', description: 'Reporta una falta justificada' },
  schedule_change: { label: 'Horario', icon: Clock, color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400', description: 'Cambio de horario o aviso' },
  branch_transfer: { label: 'Sucursal', icon: Building2, color: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400', description: 'Trabaja en otra sucursal' },
};

const SCHEDULE_SUBTYPE_LABELS: Record<ScheduleSubtype, string> = {
  cambio_horario: 'Cambio de horario',
  llegada_tarde: 'Llegada tarde',
  salida_temprana: 'Salida temprana',
};

const formatTo12h = (time24: string) => {
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr);
  const period = h < 12 ? 'AM' : 'PM';
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${mStr} ${period}`;
};

const scrollIntoView = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
  setTimeout(() => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
};

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(amount);

const notifyNewRequest = async (employeeId: string, requestType: string, details: string) => {
  try {
    const { data: emp } = await supabase.from('employees').select('nombre, apellido').eq('id', employeeId).single();
    await supabase.functions.invoke('notify-new-request', {
      body: {
        employee_name: emp ? `${emp.nombre} ${emp.apellido || ''}`.trim() : 'Empleado',
        request_type: requestType,
        details,
      },
    });
  } catch (e) {
    console.error('Error sending notification:', e);
  }
};

// ── Status Badge ──
const StatusBadge = ({ status }: { status: string }) => {
  switch (status) {
    case 'aprobado':
      return <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800">Aprobado</Badge>;
    case 'rechazado':
      return <Badge variant="destructive">Rechazado</Badge>;
    default:
      return <Badge variant="secondary">Pendiente</Badge>;
  }
};

// ── Type Badge ──
const TypeBadge = ({ type }: { type: RequestType }) => {
  const config = TYPE_CONFIG[type];
  if (!config) return null;
  return <Badge variant="outline" className={`${config.color} border-0 text-[10px] sm:text-xs`}>{config.label}</Badge>;
};

// ── Request Card Summary ──
const RequestSummary = ({ r }: { r: any }) => {
  const type = r.type as RequestType;
  const d = r.details || {};

  switch (type) {
    case 'vacation':
      return (
        <>
          <p className="font-medium text-sm text-foreground">
            {safeFormat(d.fecha_inicio, 'dd/MM/yyyy', 'T12:00:00')} — {safeFormat(d.fecha_fin, 'dd/MM/yyyy', 'T12:00:00')}
          </p>
          <p className="text-[11px] text-muted-foreground">{d.dias} día(s)</p>
          {d.comentarios && <p className="text-[11px] text-muted-foreground line-clamp-1">{d.comentarios}</p>}
        </>
      );
    case 'advance':
      return (
        <>
          <p className="font-medium text-sm text-foreground">{formatCurrency(d.monto || 0)}</p>
          {d.cuotas > 1 && <p className="text-[11px] text-muted-foreground">En {d.cuotas} quincenas</p>}
          {d.motivo && <p className="text-[11px] text-muted-foreground line-clamp-1">{d.motivo}</p>}
        </>
      );
    case 'justified_absence': {
      const inicio = d.fecha_inicio || d.fecha;
      const subLabel = d.subtipo === 'licencia' ? 'Licencia' : d.subtipo === 'incapacidad' ? 'Incapacidad' : d.subtipo === 'falta' ? 'Falta justificada' : null;
      return (
        <>
          <p className="font-medium text-sm text-foreground">
            {safeFormat(inicio, 'dd/MM/yyyy', 'T12:00:00')}
            {d.fecha_fin && d.fecha_fin !== inicio && ` — ${safeFormat(d.fecha_fin, 'dd/MM/yyyy', 'T12:00:00')}`}
            {d.dias > 1 && ` (${d.dias} días)`}
          </p>
          {subLabel && <Badge variant="outline" className="text-[10px] w-fit">{subLabel}</Badge>}
          <p className="text-[11px] text-muted-foreground line-clamp-1">{d.motivo}</p>
          {r.file_url && (
            <Button variant="link" onClick={() => openPrivateFile(r.file_url, 'absence_documents')} className="h-auto p-0 text-[11px]">
              📎 Ver justificante
            </Button>
          )}
        </>
      );
    }
    case 'schedule_change':
      return (
        <>
          <p className="font-medium text-sm text-foreground">
            {safeFormat(d.fecha_inicio, 'dd/MM/yyyy', 'T12:00:00')}
            {d.fecha_fin && ` — ${safeFormat(d.fecha_fin, 'dd/MM/yyyy', 'T12:00:00')}`}
          </p>
          <Badge variant="outline" className="text-[10px] w-fit">{SCHEDULE_SUBTYPE_LABELS[d.subtype as ScheduleSubtype] || d.subtype}</Badge>
          {d.hora_entrada && <p className="text-[11px] text-muted-foreground">Entrada: {d.hora_entrada}</p>}
          {d.hora_salida && <p className="text-[11px] text-muted-foreground">Salida: {d.hora_salida}</p>}
        </>
      );
    case 'branch_transfer':
      return (
        <>
          <p className="font-medium text-sm text-foreground">
            {safeFormat(d.fecha_inicio, 'dd/MM/yyyy', 'T12:00:00')}
            {d.fecha_fin && ` — ${safeFormat(d.fecha_fin, 'dd/MM/yyyy', 'T12:00:00')}`}
          </p>
          {d.sucursal_destino && <Badge variant="outline" className="text-[10px] w-fit">{d.sucursal_destino}</Badge>}
          {d.motivo && <p className="text-[11px] text-muted-foreground line-clamp-1">{d.motivo}</p>}
        </>
      );
    default:
      return null;
  }
};

// ══════════════════════════════════════════════
// ── FORMS ──
// ══════════════════════════════════════════════

const VacationForm = ({ employeeId, onSuccess }: { employeeId: string; onSuccess: () => void }) => {
  const [form, setForm] = useState({ fecha_inicio: '', fecha_fin: '', dias: 0, comentarios: '' });
  const [submitting, setSubmitting] = useState(false);
  const [vacInfo, setVacInfo] = useState<{ entitled: number; used: number; available: number; years: number; cycles: VacationCycle[] } | null>(null);

  useEffect(() => {
    (async () => {
      const { data: emp } = await supabase.from('employees').select('fecha_ingreso').eq('id', employeeId).single();
      if (!emp) return;
      const { data: vacs, error } = await readVacationHistory(supabase, employeeId);
      if (error) { toast.error('No se pudo consultar el saldo de vacaciones'); return; }
      const balance = vacationBalance(emp.fecha_ingreso, vacs || []);
      setVacInfo({ entitled: balance.entitled, used: balance.used, available: balance.available, years: balance.years, cycles: balance.cycles });
    })();
  }, [employeeId]);

  const handleSubmit = async () => {
    if (!form.fecha_inicio || !form.fecha_fin || form.dias <= 0) { toast.error('Completa todos los campos'); return; }
    if (vacInfo && form.dias > vacInfo.available) { toast.error(`Solo tienes ${vacInfo.available} días disponibles`); return; }
    setSubmitting(true);
    const { error } = await supabase.from('employee_requests').insert({
      employee_id: employeeId, type: 'vacation',
      details: { fecha_inicio: form.fecha_inicio, fecha_fin: form.fecha_fin, dias: form.dias, comentarios: form.comentarios },
    });
    if (error) toast.error('Error al enviar solicitud');
    else { toast.success('Solicitud de vacaciones enviada'); notifyNewRequest(employeeId, 'Vacaciones', `${form.fecha_inicio} al ${form.fecha_fin} (${form.dias} días)`); onSuccess(); }
    setSubmitting(false);
  };

  return (
    <div className="space-y-4">
      {vacInfo && <VacationExpiryNotice cycles={vacInfo.cycles} />}
      {vacInfo && (
        <div className="p-3 bg-muted/50 rounded-lg space-y-2">
          <div className="flex justify-between text-sm">
            <span>Balance por aniversario</span>
            <span className="text-muted-foreground">{vacInfo.years} año(s)</span>
          </div>
          <Progress value={vacInfo.entitled > 0 ? (vacInfo.used / vacInfo.entitled) * 100 : 0} className="h-2" />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{vacInfo.used} usados</span>
            <span className="font-medium text-primary">{vacInfo.available} disponibles de {vacInfo.entitled}</span>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label>Fecha inicio</Label>
          <Input type="date" value={form.fecha_inicio} onChange={e => setForm(f => ({ ...f, fecha_inicio: e.target.value }))} onFocus={scrollIntoView} />
        </div>
        <div className="space-y-2">
          <Label>Fecha fin</Label>
          <Input type="date" value={form.fecha_fin} onChange={e => setForm(f => ({ ...f, fecha_fin: e.target.value }))} onFocus={scrollIntoView} />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Días solicitados</Label>
        <Input type="number" inputMode="numeric" min={1} max={vacInfo?.available || 30} value={form.dias || ''} onChange={e => setForm(f => ({ ...f, dias: parseInt(e.target.value) || 0 }))} onFocus={scrollIntoView} />
      </div>
      <div className="space-y-2">
        <Label>Comentarios (opcional)</Label>
        <Textarea value={form.comentarios} onChange={e => setForm(f => ({ ...f, comentarios: e.target.value }))} placeholder="Motivo o comentarios..." className="min-h-[70px]" onFocus={scrollIntoView} />
      </div>
      <Button className="w-full" onClick={handleSubmit} disabled={submitting}>
        {submitting ? 'Enviando...' : 'Enviar solicitud'}
      </Button>
    </div>
  );
};

const AdvanceForm = ({ employeeId, onSuccess }: { employeeId: string; onSuccess: () => void }) => {
  const [form, setForm] = useState({ monto: 0, motivo: '', cuotas: 1 });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (form.monto <= 0) { toast.error('Ingresa un monto válido'); return; }
    setSubmitting(true);
    const { error } = await supabase.from('employee_requests').insert({
      employee_id: employeeId, type: 'advance',
      details: { monto: form.monto, motivo: form.motivo, cuotas: form.cuotas },
    });
    if (error) toast.error('Error al enviar solicitud');
    else { toast.success('Solicitud de adelanto enviada'); notifyNewRequest(employeeId, 'Adelanto', `$${form.monto}`); onSuccess(); }
    setSubmitting(false);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Monto</Label>
        <Input type="number" inputMode="decimal" min={1} value={form.monto || ''} onChange={e => setForm(f => ({ ...f, monto: parseFloat(e.target.value) || 0 }))} placeholder="$0.00" onFocus={scrollIntoView} />
      </div>
      <div className="space-y-2">
        <Label>Motivo (opcional)</Label>
        <Textarea value={form.motivo} onChange={e => setForm(f => ({ ...f, motivo: e.target.value }))} placeholder="¿Para qué necesitas el adelanto?" className="min-h-[70px]" onFocus={scrollIntoView} />
      </div>
      <div className="space-y-2">
        <Label>Descontar en</Label>
        <Select value={String(form.cuotas)} onValueChange={v => setForm(f => ({ ...f, cuotas: parseInt(v) }))}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {[1, 2, 3, 4, 5, 6, 8, 10].map(n => (
              <SelectItem key={n} value={String(n)}>
                {n === 1 ? '1 quincena (pago único)' : `${n} quincenas`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {form.cuotas > 1 && form.monto > 0 && (
          <p className="text-xs text-muted-foreground">
            Se descontarán {form.cuotas} cuotas de {formatCurrency(form.monto / form.cuotas)} c/u
          </p>
        )}
      </div>
      <Button className="w-full" onClick={handleSubmit} disabled={submitting}>
        {submitting ? 'Enviando...' : 'Enviar solicitud'}
      </Button>
    </div>
  );
};

const AbsenceForm = ({ employeeId, userId, onSuccess }: { employeeId: string; userId: string; onSuccess: () => void }) => {
  const [form, setForm] = useState({ subtipo: '' as 'falta' | 'incapacidad' | '', fecha_inicio: '', fecha_fin: '', motivo: '' });
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const dias = (() => {
    if (!form.fecha_inicio) return 0;
    if (form.subtipo === 'falta') return 1;
    if (!form.fecha_fin) return 0;
    const a = new Date(form.fecha_inicio + 'T12:00:00');
    const b = new Date(form.fecha_fin + 'T12:00:00');
    const diff = Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
    return diff > 0 ? diff : 0;
  })();

  const handleSubmit = async () => {
    if (!form.subtipo) { toast.error('Selecciona el tipo de solicitud'); return; }
    if (!form.fecha_inicio || !form.motivo) { toast.error('Completa la fecha y el motivo'); return; }
    if (form.subtipo === 'incapacidad') {
      if (!form.fecha_fin) { toast.error('Indica la fecha de fin de la incapacidad'); return; }
      if (form.fecha_fin < form.fecha_inicio) { toast.error('La fecha fin debe ser igual o posterior a la fecha inicio'); return; }
    }
    setSubmitting(true);
    let fileUrl: string | null = null;
    if (file) {
      const ext = file.name.split('.').pop();
      const path = `${userId}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('absence_documents').upload(path, file);
      if (uploadError) { toast.error('Error al subir el archivo'); setSubmitting(false); return; }
      fileUrl = path;
    }
    const fecha_fin = form.subtipo === 'falta' ? form.fecha_inicio : form.fecha_fin;
    const { error } = await supabase.from('employee_requests').insert({
      employee_id: employeeId, type: 'justified_absence',
      details: {
        subtipo: form.subtipo,
        fecha_inicio: form.fecha_inicio,
        fecha_fin,
        dias,
        motivo: form.motivo,
        // compat: campo antiguo
        fecha: form.fecha_inicio,
      },
      file_url: fileUrl,
    });
    if (error) toast.error('Error al enviar solicitud');
    else {
      const label = form.subtipo === 'incapacidad' ? 'Incapacidad' : 'Falta justificada';
      const rango = form.subtipo === 'incapacidad' ? `${form.fecha_inicio} al ${fecha_fin} (${dias} días)` : form.fecha_inicio;
      toast.success('Solicitud enviada');
      notifyNewRequest(employeeId, `Licencia (${label})`, `${rango} — ${form.motivo}`);
      onSuccess();
    }
    setSubmitting(false);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Tipo de solicitud</Label>
        <Select value={form.subtipo} onValueChange={v => setForm(f => ({ ...f, subtipo: v as 'falta' | 'incapacidad', fecha_fin: v === 'falta' ? '' : f.fecha_fin }))}>
          <SelectTrigger><SelectValue placeholder="Selecciona..." /></SelectTrigger>
          <SelectContent>
            <SelectItem value="falta">Falta justificada (1 día)</SelectItem>
            <SelectItem value="incapacidad">Incapacidad (rango de fechas)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {form.subtipo === 'incapacidad' ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Fecha inicio</Label>
            <Input type="date" value={form.fecha_inicio} onChange={e => setForm(f => ({ ...f, fecha_inicio: e.target.value }))} onFocus={scrollIntoView} />
          </div>
          <div className="space-y-2">
            <Label>Fecha fin</Label>
            <Input type="date" value={form.fecha_fin} min={form.fecha_inicio || undefined} onChange={e => setForm(f => ({ ...f, fecha_fin: e.target.value }))} onFocus={scrollIntoView} />
          </div>
        </div>
      ) : form.subtipo === 'falta' ? (
        <div className="space-y-2">
          <Label>Fecha de la falta</Label>
          <Input type="date" value={form.fecha_inicio} onChange={e => setForm(f => ({ ...f, fecha_inicio: e.target.value }))} onFocus={scrollIntoView} />
        </div>
      ) : null}

      {form.subtipo === 'incapacidad' && dias > 0 && (
        <p className="text-xs text-muted-foreground">Total: <strong>{dias} día{dias === 1 ? '' : 's'}</strong> de incapacidad</p>
      )}

      {form.subtipo && (
        <>
          <div className="space-y-2">
            <Label>Motivo</Label>
            <Textarea value={form.motivo} onChange={e => setForm(f => ({ ...f, motivo: e.target.value }))} placeholder={form.subtipo === 'incapacidad' ? 'Describe la razón médica...' : 'Describe el motivo de tu falta...'} className="min-h-[70px]" onFocus={scrollIntoView} />
          </div>
          <div className="space-y-2">
            <Label>{form.subtipo === 'incapacidad' ? 'Certificado médico (recomendado)' : 'Justificante (opcional)'}</Label>
            <Input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e => setFile(e.target.files?.[0] ?? null)} />
            {file && <p className="text-xs text-muted-foreground">📎 {file.name}</p>}
          </div>
          <Button className="w-full" onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Enviando...' : 'Enviar solicitud'}
          </Button>
        </>
      )}
    </div>
  );
};

const ScheduleForm = ({ employeeId, onSuccess }: { employeeId: string; onSuccess: () => void }) => {
  const [form, setForm] = useState({ subtype: '' as ScheduleSubtype | '', fecha_inicio: '', fecha_fin: '', hora_entrada: '', hora_salida: '', motivo: '' });
  const [submitting, setSubmitting] = useState(false);

  const timeOptions = Array.from({ length: 24 * 4 }, (_, i) => {
    const h24 = Math.floor(i / 4);
    const m = String((i % 4) * 15).padStart(2, '0');
    const value = `${String(h24).padStart(2, '0')}:${m}`;
    const period = h24 < 12 ? 'AM' : 'PM';
    const h12 = h24 === 0 ? 12 : h24 > 12 ? h24 - 12 : h24;
    return { value, label: `${h12}:${m} ${period}` };
  });

  const handleSubmit = async () => {
    if (!form.subtype || !form.fecha_inicio || !form.motivo) { toast.error('Completa tipo, fecha y motivo'); return; }
    if (form.subtype === 'cambio_horario' && (!form.hora_entrada || !form.hora_salida)) { toast.error('Indica entrada y salida'); return; }
    if (form.subtype === 'llegada_tarde' && !form.hora_entrada) { toast.error('Indica hora de llegada'); return; }
    if (form.subtype === 'salida_temprana' && !form.hora_salida) { toast.error('Indica hora de salida'); return; }
    setSubmitting(true);
    const details: Record<string, string> = { subtype: form.subtype, fecha_inicio: form.fecha_inicio, motivo: form.motivo };
    if (form.fecha_fin) details.fecha_fin = form.fecha_fin;
    if (form.hora_entrada) details.hora_entrada = form.hora_entrada;
    if (form.hora_salida) details.hora_salida = form.hora_salida;
    const { error } = await supabase.from('employee_requests').insert({ employee_id: employeeId, type: 'schedule_change', details });
    if (error) toast.error('Error al enviar solicitud');
    else { const subtypeLabel = SCHEDULE_SUBTYPE_LABELS[form.subtype as ScheduleSubtype] || form.subtype; toast.success('Solicitud de horario enviada'); notifyNewRequest(employeeId, 'Cambio de Horario', `${subtypeLabel} — ${form.fecha_inicio}`); onSuccess(); }
    setSubmitting(false);
  };

  const showSummary = form.subtype && form.fecha_inicio && (
    (form.subtype === 'llegada_tarde' && form.hora_entrada) ||
    (form.subtype === 'salida_temprana' && form.hora_salida) ||
    (form.subtype === 'cambio_horario' && form.hora_entrada && form.hora_salida)
  );

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Tipo</Label>
        <Select value={form.subtype} onValueChange={v => setForm(f => ({ ...f, subtype: v as ScheduleSubtype }))}>
          <SelectTrigger><SelectValue placeholder="Selecciona..." /></SelectTrigger>
          <SelectContent>
            <SelectItem value="cambio_horario">Cambio de horario completo</SelectItem>
            <SelectItem value="llegada_tarde">Aviso de llegada tarde</SelectItem>
            <SelectItem value="salida_temprana">Aviso de salida temprana</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {form.subtype === 'cambio_horario' ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Fecha inicio</Label>
            <Input type="date" value={form.fecha_inicio} onChange={e => setForm(f => ({ ...f, fecha_inicio: e.target.value }))} onFocus={scrollIntoView} />
          </div>
          <div className="space-y-2">
            <Label>Fecha fin <span className="text-muted-foreground font-normal text-xs">(opc.)</span></Label>
            <Input type="date" value={form.fecha_fin} onChange={e => setForm(f => ({ ...f, fecha_fin: e.target.value }))} min={form.fecha_inicio || undefined} onFocus={scrollIntoView} />
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <Label>Fecha</Label>
          <Input type="date" value={form.fecha_inicio} onChange={e => setForm(f => ({ ...f, fecha_inicio: e.target.value, fecha_fin: '' }))} onFocus={scrollIntoView} />
        </div>
      )}
      {(form.subtype === 'cambio_horario' || form.subtype === 'llegada_tarde') && (
        <div className="space-y-2">
          <Label>{form.subtype === 'llegada_tarde' ? 'Hora estimada de llegada' : 'Nueva hora de entrada'}</Label>
          <Select value={form.hora_entrada} onValueChange={v => setForm(f => ({ ...f, hora_entrada: v }))}>
            <SelectTrigger><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
            <SelectContent>{timeOptions.map(t => <SelectItem key={`e-${t.value}`} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}
      {(form.subtype === 'cambio_horario' || form.subtype === 'salida_temprana') && (
        <div className="space-y-2">
          <Label>{form.subtype === 'salida_temprana' ? 'Hora de salida' : 'Nueva hora de salida'}</Label>
          <Select value={form.hora_salida} onValueChange={v => setForm(f => ({ ...f, hora_salida: v }))}>
            <SelectTrigger><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
            <SelectContent>{timeOptions.map(t => <SelectItem key={`s-${t.value}`} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}
      {showSummary && (
        <div className="bg-primary/5 border border-primary/10 rounded-lg p-3 flex gap-2 items-start">
          <Info className="h-4 w-4 text-primary mt-0.5 shrink-0" />
          <p className="text-sm text-foreground">
            {form.subtype === 'llegada_tarde' && <>Llegaré a las <strong>{formatTo12h(form.hora_entrada)}</strong> el {format(new Date(form.fecha_inicio + 'T12:00:00'), 'dd/MM/yyyy')}</>}
            {form.subtype === 'salida_temprana' && <>Saldré a las <strong>{formatTo12h(form.hora_salida)}</strong> el {format(new Date(form.fecha_inicio + 'T12:00:00'), 'dd/MM/yyyy')}</>}
            {form.subtype === 'cambio_horario' && <>Entrada: <strong>{formatTo12h(form.hora_entrada)}</strong>, Salida: <strong>{formatTo12h(form.hora_salida)}</strong></>}
          </p>
        </div>
      )}
      <div className="space-y-2">
        <Label>Motivo</Label>
        <Textarea value={form.motivo} onChange={e => setForm(f => ({ ...f, motivo: e.target.value }))} placeholder="Describe el motivo..." className="min-h-[70px]" onFocus={scrollIntoView} />
      </div>
      <Button className="w-full" onClick={handleSubmit} disabled={submitting}>
        {submitting ? 'Enviando...' : 'Enviar solicitud'}
      </Button>
    </div>
  );
};

const BranchTransferForm = ({ employeeId, onSuccess }: { employeeId: string; onSuccess: () => void }) => {
  const [form, setForm] = useState({ sucursal_destino: '', fecha_inicio: '', fecha_fin: '', motivo: '' });
  const [sucursales, setSucursales] = useState<{ id: string; nombre: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getSucursalesActivas().then((data) => setSucursales(data));
  }, []);

  const handleSubmit = async () => {
    if (!form.sucursal_destino || !form.fecha_inicio || !form.motivo) { toast.error('Completa sucursal, fecha y motivo'); return; }
    setSubmitting(true);
    const details: Record<string, string> = { sucursal_destino: form.sucursal_destino, fecha_inicio: form.fecha_inicio, motivo: form.motivo };
    if (form.fecha_fin) details.fecha_fin = form.fecha_fin;
    const { error } = await supabase.from('employee_requests').insert({ employee_id: employeeId, type: 'branch_transfer', details });
    if (error) toast.error('Error al enviar solicitud');
    else { toast.success('Solicitud de cambio de sucursal enviada'); notifyNewRequest(employeeId, 'Cambio de Sucursal', `${form.sucursal_destino} — ${form.fecha_inicio}`); onSuccess(); }
    setSubmitting(false);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Sucursal destino</Label>
        <Select value={form.sucursal_destino} onValueChange={v => setForm(f => ({ ...f, sucursal_destino: v }))}>
          <SelectTrigger><SelectValue placeholder="Selecciona sucursal..." /></SelectTrigger>
          <SelectContent>{sucursales.map(s => <SelectItem key={s.id} value={s.nombre}>{s.nombre}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label>Fecha inicio</Label>
          <Input type="date" value={form.fecha_inicio} onChange={e => setForm(f => ({ ...f, fecha_inicio: e.target.value }))} onFocus={scrollIntoView} />
        </div>
        <div className="space-y-2">
          <Label>Fecha fin <span className="text-muted-foreground font-normal text-xs">(opc.)</span></Label>
          <Input type="date" value={form.fecha_fin} onChange={e => setForm(f => ({ ...f, fecha_fin: e.target.value }))} min={form.fecha_inicio || undefined} onFocus={scrollIntoView} />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Motivo</Label>
        <Textarea value={form.motivo} onChange={e => setForm(f => ({ ...f, motivo: e.target.value }))} placeholder="Describe el motivo del cambio..." className="min-h-[70px]" onFocus={scrollIntoView} />
      </div>
      <Button className="w-full" onClick={handleSubmit} disabled={submitting}>
        {submitting ? 'Enviando...' : 'Enviar solicitud'}
      </Button>
    </div>
  );
};

// ══════════════════════════════════════════════
// ── NOVEDADES TAB TYPES & CONFIG ──
// ══════════════════════════════════════════════

type NovedadType = 'adelanto' | 'descuento' | 'bono' | 'compensacion';
type NovedadFilterType = 'todos' | NovedadType;

interface PortalNovedad {
  id: string;
  type: NovedadType;
  monto: number;
  fecha: string;
  label: string;
  aplicado: boolean;
}

const NOVEDAD_CONFIG: Record<NovedadType, { label: string; color: string; bgColor: string; borderColor: string; icon: typeof DollarSign }> = {
  adelanto: { label: 'Adelanto', color: 'text-red-600 dark:text-red-400', bgColor: 'bg-red-50 dark:bg-red-950/20', borderColor: 'border-l-red-500', icon: DollarSign },
  descuento: { label: 'Descuento', color: 'text-orange-600 dark:text-orange-400', bgColor: 'bg-orange-50 dark:bg-orange-950/20', borderColor: 'border-l-orange-500', icon: TrendingDown },
  bono: { label: 'Bono', color: 'text-green-600 dark:text-green-400', bgColor: 'bg-green-50 dark:bg-green-950/20', borderColor: 'border-l-green-500', icon: TrendingUp },
  compensacion: { label: 'Compensación', color: 'text-purple-600 dark:text-purple-400', bgColor: 'bg-purple-50 dark:bg-purple-950/20', borderColor: 'border-l-purple-500', icon: Gift },
};

const parseDateString = (dateStr: string): Date => {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const formatDateDisplay = (dateStr: string, formatStr: string = "d 'de' MMM yyyy"): string => {
  return format(parseDateString(dateStr), formatStr, { locale: es });
};

// ── Novedades Tab Content ──
const NovedadesTab = ({ employeeId }: { employeeId: string }) => {
  const { user } = useAuth();
  const [novedades, setNovedades] = useState<PortalNovedad[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<NovedadFilterType>('todos');

  useEffect(() => {
    if (user) loadNovedades();
  }, [user]);

  const loadNovedades = async () => {
    try {
      const { data: employee } = await supabase.from('employees').select('id').eq('auth_user_id', user!.id).single();
      if (!employee) { setLoading(false); return; }

      const [advRes, dedRes, bonRes] = await Promise.all([
        supabase.from('advances').select('id, monto, fecha, motivo, aplicado_en_quincena').eq('employee_id', employee.id).eq('aplicado_en_quincena', false).order('fecha', { ascending: false }),
        supabase.from('deductions').select('id, monto, fecha, concepto, aplicado').eq('employee_id', employee.id).eq('aplicado', false).order('fecha', { ascending: false }),
        supabase.from('bonuses').select('id, monto, fecha, concepto, aplicado, advance_id').eq('employee_id', employee.id).eq('aplicado', false).order('fecha', { ascending: false }),
      ]);

      const items: PortalNovedad[] = [];
      (advRes.data || []).forEach(a => items.push({ id: a.id, type: 'adelanto', monto: Number(a.monto), fecha: a.fecha, label: a.motivo || '', aplicado: !!a.aplicado_en_quincena }));
      (dedRes.data || []).forEach(d => items.push({ id: d.id, type: 'descuento', monto: Number(d.monto), fecha: d.fecha, label: d.concepto || '', aplicado: !!d.aplicado }));
      (bonRes.data || []).forEach(b => {
        if (b.advance_id) return;
        const isComp = b.concepto?.startsWith('[COMPENSACIÓN]');
        let label = b.concepto || '';
        if (isComp) label = label.replace('[COMPENSACIÓN]', '').trim();
        items.push({ id: b.id, type: isComp ? 'compensacion' : 'bono', monto: Number(b.monto), fecha: b.fecha, label, aplicado: !!b.aplicado });
      });
      items.sort((a, b) => b.fecha.localeCompare(a.fecha));
      setNovedades(items);
    } catch (error) {
      console.error('Error loading novedades:', error);
    } finally {
      setLoading(false);
    }
  };

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const quincena = now.getDate() <= 15 ? 1 : 2;
  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  const filteredList = activeFilter === 'todos' ? novedades : novedades.filter(n => n.type === activeFilter);
  const counts: Record<NovedadFilterType, number> = {
    todos: novedades.length,
    adelanto: novedades.filter(n => n.type === 'adelanto').length,
    descuento: novedades.filter(n => n.type === 'descuento').length,
    bono: novedades.filter(n => n.type === 'bono').length,
    compensacion: novedades.filter(n => n.type === 'compensacion').length,
  };
  const filterChips: { key: NovedadFilterType; label: string }[] = [
    { key: 'todos', label: 'Todos' },
    { key: 'adelanto', label: 'Adelantos' },
    { key: 'descuento', label: 'Descuentos' },
    { key: 'bono', label: 'Bonos' },
    { key: 'compensacion', label: 'Extras' },
  ];

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 bg-primary/10 px-3 py-2 rounded-lg border border-primary/20 w-fit">
        <CalendarIcon className="h-4 w-4 text-primary" />
        <div className="text-xs">
          <div className="font-semibold text-foreground">{quincena === 1 ? 'Primera' : 'Segunda'} Quincena</div>
          <div className="text-muted-foreground">{monthNames[month - 1]} {year}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <ListFilter className="h-4 w-4 text-muted-foreground flex-shrink-0" />
        {filterChips.map(chip => (
          <button
            key={chip.key}
            onClick={() => setActiveFilter(chip.key)}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap border",
              activeFilter === chip.key ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground border-border hover:bg-accent hover:text-accent-foreground"
            )}
          >
            {chip.label}
            <span className={cn("rounded-full px-1.5 py-0.5 text-[10px]", activeFilter === chip.key ? "bg-primary-foreground/20" : "bg-muted")}>{counts[chip.key]}</span>
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filteredList.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <ListFilter className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <p className="text-muted-foreground text-center">No tienes movimientos activos</p>
            </CardContent>
          </Card>
        ) : (
          filteredList.map(item => {
            const config = NOVEDAD_CONFIG[item.type];
            const Icon = config.icon;
            return (
              <Card key={item.id} className={cn("border-l-4", config.borderColor)}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className={cn("h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0", config.bgColor)}>
                        <Icon className={cn("h-4 w-4", config.color)} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="outline" className={cn("text-xs font-semibold", config.bgColor, config.color)}>{config.label}</Badge>
                          <span className="text-xs text-muted-foreground">{formatDateDisplay(item.fecha)}</span>
                        </div>
                        {item.label && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{item.label}</p>}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className={cn("text-base font-bold", config.color)}>
                        {item.type === 'adelanto' || item.type === 'descuento' ? '-' : '+'}${item.monto.toLocaleString('es-MX')}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
};

// ══════════════════════════════════════════════
// ── MAIN PAGE ──
// ══════════════════════════════════════════════

const PortalSolicitudes = () => {
  const { employeeId, user } = useAuth();
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterType>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<RequestType | null>(null);
  const [activeTab, setActiveTab] = useState('solicitudes');

  useEffect(() => {
    if (employeeId) fetchRequests();
  }, [employeeId]);

  const fetchRequests = async () => {
    const { data } = await supabase
      .from('employee_requests')
      .select('*')
      .eq('employee_id', employeeId!)
      .order('created_at', { ascending: false });
    setRequests(data || []);
    setLoading(false);
  };

  const filtered = filter === 'all' ? requests : requests.filter(r => r.type === filter);

  const handleFormSuccess = () => {
    setDialogOpen(false);
    setSelectedType(null);
    fetchRequests();
  };

  const handleDialogChange = (open: boolean) => {
    setDialogOpen(open);
    if (!open) setSelectedType(null);
  };

  const filters: { value: FilterType; label: string }[] = [
    { value: 'all', label: 'Todas' },
    { value: 'vacation', label: 'Vacaciones' },
    { value: 'advance', label: 'Adelantos' },
    { value: 'justified_absence', label: 'Licencias' },
    { value: 'schedule_change', label: 'Horarios' },
    { value: 'branch_transfer', label: 'Sucursal' },
  ];

  const typeCards: RequestType[] = ['vacation', 'advance', 'justified_absence', 'schedule_change', 'branch_transfer'];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex items-start sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-bold text-foreground">Mis Solicitudes</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">Gestiona tus solicitudes y movimientos de nómina</p>
        </div>
        {activeTab === 'solicitudes' && (
          <Button size="sm" className="shrink-0" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-1.5" />Nueva Solicitud
          </Button>
        )}
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="w-full">
          <TabsTrigger value="solicitudes" className="flex-1 text-xs sm:text-sm">Solicitudes</TabsTrigger>
          <TabsTrigger value="movimientos" className="flex-1 text-xs sm:text-sm">Movimientos</TabsTrigger>
        </TabsList>

        <TabsContent value="solicitudes" className="space-y-4 mt-4">
          {/* Filter chips */}
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
            {filters.map(f => (
              <button
                key={f.value}
                onClick={() => setFilter(f.value)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  filter === f.value
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Request list */}
          {loading ? (
            <div className="flex justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <ClipboardList className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground">No tienes solicitudes{filter !== 'all' ? ` de ${filters.find(f => f.value === filter)?.label?.toLowerCase()}` : ''}</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {filtered.map(r => (
                <Card key={r.id}>
                  <CardContent className="p-3 sm:p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <TypeBadge type={r.type} />
                          <span className="text-[10px] text-muted-foreground">
                            {safeFormat(r.created_at, 'dd/MM/yyyy')}
                          </span>
                        </div>
                        <RequestSummary r={r} />
                        {r.reject_reason && <p className="text-[11px] text-destructive">Motivo: {r.reject_reason}</p>}
                        {(r as any).approval_comment && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 rounded px-2 py-1 mt-1">
                            <span className="font-medium">Nota:</span> {(r as any).approval_comment}
                          </p>
                        )}
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="movimientos" className="mt-4">
          {employeeId && <NovedadesTab employeeId={employeeId} />}
        </TabsContent>
      </Tabs>

      {/* New Request Dialog */}
      <Dialog open={dialogOpen} onOpenChange={handleDialogChange}>
        <DialogContent onOpenAutoFocus={e => e.preventDefault()} className={selectedType ? 'sm:max-w-lg' : 'sm:max-w-md'}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedType && (
                <button onClick={() => setSelectedType(null)} className="p-1 -ml-1 rounded-md hover:bg-muted transition-colors">
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              {selectedType ? TYPE_CONFIG[selectedType].label : 'Nueva Solicitud'}
            </DialogTitle>
          </DialogHeader>

          {!selectedType ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground mb-3">¿Qué deseas solicitar?</p>
              {typeCards.map(type => {
                const config = TYPE_CONFIG[type];
                const Icon = config.icon;
                return (
                  <button
                    key={type}
                    onClick={() => setSelectedType(type)}
                    className="w-full flex items-center gap-3 p-3 rounded-xl border border-border hover:border-primary/30 hover:bg-muted/50 transition-all text-left group"
                  >
                    <div className={`p-2.5 rounded-lg ${config.color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-foreground">{config.label}</p>
                      <p className="text-xs text-muted-foreground">{config.description}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {selectedType === 'vacation' && <VacationForm employeeId={employeeId!} onSuccess={handleFormSuccess} />}
              {selectedType === 'advance' && <AdvanceForm employeeId={employeeId!} onSuccess={handleFormSuccess} />}
              {selectedType === 'justified_absence' && <AbsenceForm employeeId={employeeId!} userId={user!.id} onSuccess={handleFormSuccess} />}
              {selectedType === 'schedule_change' && <ScheduleForm employeeId={employeeId!} onSuccess={handleFormSuccess} />}
              {selectedType === 'branch_transfer' && <BranchTransferForm employeeId={employeeId!} onSuccess={handleFormSuccess} />}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PortalSolicitudes;
