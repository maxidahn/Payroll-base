import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Camera, Upload, Loader2, Plus, Trash2, RotateCcw, Search } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import TicketDocumentViewer from '@/components/portal/TicketDocumentViewer';
import { DIALOG_SAVE_BAR } from '@/components/settings/SettingsForm';
import { privateFileUrl } from '@/lib/privateStorage';
import {
  INSTITUCIONES, MESES, currentEmployerPaymentMonth, declaredSalary, receiptPeriodLabel, splitDifference, splitWithOverrides,
  type Institucion,
} from '@/lib/employerPaymentSplit';

export const EMPLOYER_PAYMENTS_BUCKET = 'pagos_patronales';

export interface PaymentEmployee {
  id: string; nombre: string; apellido: string | null; puesto: string | null; sucursal: string | null;
  salario_mensual: number | null; salario_declarado_imss: number | null;
}
export interface EmployerPayment {
  id: string; institucion: Institucion; periodo_cubierto: string | null; periodo_recibo: string; fecha_pago: string;
  folio: string | null; total: number; conceptos: { concepto: string; monto: number }[]; comprobante_path: string | null;
  distribuir_todos: boolean; notas: string | null; created_at: string;
  employer_payment_allocations: { employee_id: string; monto: number; salario_declarado: number; employees: { nombre: string; apellido: string | null } | null }[];
}

const FIELD = 'h-11 rounded-lg text-base lg:h-10 lg:text-sm';
const SELECT_CLASS = 'h-11 w-full rounded-lg border border-input bg-background px-3 text-base lg:h-10 lg:text-sm';
const money = (n: number) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (v: string) => Number(String(v).replace(/[^0-9.]/g, '')) || 0;
const normalize = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const readAsDataUrl = (file: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(file);
});

/** Las fotos del teléfono se reducen antes de leerlas y guardarlas; los PDF se envían tal cual. */
async function prepareFile(file: File): Promise<File> {
  if (file.type === 'application/pdf') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 3_000_000 && /jpeg|png|webp/.test(file.type)) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'comprobante.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

interface Props {
  open: boolean; onClose: () => void; onSaved: () => void;
  employees: PaymentEmployee[]; payment?: EmployerPayment | null; existing: EmployerPayment[];
}

export function EmployerPaymentForm({ open, onClose, onSaved, employees, payment, existing }: Props) {
  const editing = !!payment;
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [file, setFile] = useState<File | null>(null);
  const [docUrl, setDocUrl] = useState<string | null>(null);
  const [docPdf, setDocPdf] = useState(false);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [institucion, setInstitucion] = useState<Institucion | ''>('');
  const [periodoCubierto, setPeriodoCubierto] = useState('');
  const [folio, setFolio] = useState('');
  const [fechaPago, setFechaPago] = useState('');
  const [total, setTotal] = useState('');
  const [conceptos, setConceptos] = useState<{ concepto: string; monto: string }[]>([]);
  const [mesRecibo, setMesRecibo] = useState('');
  const [todos, setTodos] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  // Estado inicial al abrir: vacío para un pago nuevo, o los datos guardados al corregir.
  useEffect(() => {
    if (!open) return;
    setFile(null); setReading(false); setSaving(false); setSearch('');
    if (payment) {
      setStep(2);
      setInstitucion(payment.institucion); setPeriodoCubierto(payment.periodo_cubierto || ''); setFolio(payment.folio || '');
      setFechaPago(payment.fecha_pago); setTotal(String(payment.total));
      setConceptos((payment.conceptos || []).map(c => ({ concepto: c.concepto, monto: String(c.monto) })));
      setMesRecibo(payment.periodo_recibo.slice(0, 7));
      setTodos(payment.distribuir_todos);
      setSelected(new Set(payment.employer_payment_allocations.map(a => a.employee_id)));
      setOverrides(Object.fromEntries(payment.employer_payment_allocations.map(a => [a.employee_id, String(a.monto)])));
      setDocUrl(null); setDocPdf(/\.pdf$/i.test(payment.comprobante_path || ''));
      if (payment.comprobante_path) privateFileUrl(payment.comprobante_path, EMPLOYER_PAYMENTS_BUCKET).then(setDocUrl);
    } else {
      setStep(1); setInstitucion(''); setPeriodoCubierto(''); setFolio(''); setFechaPago(''); setTotal(''); setConceptos([]);
      setMesRecibo(currentEmployerPaymentMonth()); setTodos(false); setSelected(new Set()); setOverrides({}); setDocUrl(null); setDocPdf(false);
    }
  }, [open, payment]);

  const currentYear = Number(currentEmployerPaymentMonth().slice(0, 4));
  const selectedYear = Number(mesRecibo.slice(0, 4)) || currentYear;
  const years = Array.from({ length: Math.max(currentYear + 1, selectedYear) - Math.min(currentYear - 30, selectedYear) + 1 }, (_, i) => Math.max(currentYear + 1, selectedYear) - i);

  const onFile = async (picked: File | undefined) => {
    if (!picked) return;
    if (!/^(image\/|application\/pdf)/.test(picked.type)) { toast.error('Sube una foto o un PDF'); return; }
    setReading(true);
    try {
      const prepared = await prepareFile(picked);
      if (prepared.size > 10_000_000) { toast.error('El archivo pesa más de 10 MB'); return; }
      setFile(prepared); setDocPdf(prepared.type === 'application/pdf'); setDocUrl(URL.createObjectURL(prepared));
      const fileBase64 = await readAsDataUrl(prepared);
      const { data, error } = await supabase.functions.invoke('parse-employer-payment', { body: { fileBase64, mimeType: prepared.type } });
      if (error || data?.error) {
        toast.error(data?.error || 'No se pudo leer el comprobante', { description: 'Captura los datos a mano.' });
      } else {
        if (data.institucion) setInstitucion(data.institucion);
        if (data.periodo_cubierto) setPeriodoCubierto(data.periodo_cubierto);
        if (data.folio) setFolio(data.folio);
        if (/^\d{4}-\d{2}-\d{2}$/.test(data.fecha_pago || '')) setFechaPago(data.fecha_pago);
        if (data.total > 0) setTotal(String(data.total));
        if (Array.isArray(data.conceptos)) setConceptos(data.conceptos.map((c: any) => ({ concepto: String(c.concepto || ''), monto: String(c.monto ?? '') })));
        toast.success('Comprobante leído', { description: 'Revisa los datos antes de continuar.' });
      }
      setStep(2);
    } catch {
      toast.error('No se pudo leer el comprobante', { description: 'Captura los datos a mano.' });
      setStep(2);
    } finally { setReading(false); }
  };

  const totalNum = num(total);
  const conceptosSum = Math.round(conceptos.reduce((a, c) => a + num(c.monto), 0) * 100) / 100;
  const conceptosValidos = conceptos.filter(c => c.concepto.trim() && num(c.monto) > 0);
  const conceptosCuadran = conceptosValidos.length === 0 || Math.abs(conceptosSum - totalNum) < 0.005;
  const duplicado = !!folio.trim() && existing.some(p => p.id !== payment?.id && p.institucion === institucion && (p.folio || '').trim().toLowerCase() === folio.trim().toLowerCase());
  const datosOk = !!institucion && /^\d{4}-\d{2}-\d{2}$/.test(fechaPago) && totalNum > 0 && /^\d{4}-\d{2}$/.test(mesRecibo) && conceptosCuadran && !duplicado;

  const chosen = useMemo(() => (todos ? employees : employees.filter(e => selected.has(e.id))), [todos, employees, selected]);
  const amounts = useMemo(() => {
    const fixed: Record<string, number> = {};
    chosen.forEach(e => { if (overrides[e.id] !== undefined) fixed[e.id] = num(overrides[e.id]); });
    return splitWithOverrides(totalNum, chosen.map(e => ({ id: e.id, salarioDeclarado: declaredSalary(e) })), fixed);
  }, [chosen, overrides, totalNum]);
  const diferencia = splitDifference(totalNum, amounts);
  const repartoOk = chosen.length > 0 && Math.abs(diferencia) < 0.005;
  const visibles = useMemo(() => {
    const words = normalize(search).trim().split(/\s+/).filter(Boolean);
    return employees.filter(e => { const hay = normalize(`${e.nombre} ${e.apellido ?? ''} ${e.puesto ?? ''} ${e.sucursal ?? ''}`); return words.every(w => hay.includes(w)); });
  }, [employees, search]);

  const toggle = (id: string) => setSelected(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const save = async () => {
    if (!datosOk || !repartoOk || saving) return;
    setSaving(true);
    let uploadedPath: string | null = null;
    let createdId: string | null = null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (file) {
        uploadedPath = `${crypto.randomUUID()}.${file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'}`;
        const { error } = await supabase.storage.from(EMPLOYER_PAYMENTS_BUCKET).upload(uploadedPath, file, { contentType: file.type });
        if (error) throw error;
      }
      const row = {
        institucion: institucion as Institucion, periodo_cubierto: periodoCubierto.trim() || null, periodo_recibo: `${mesRecibo}-Q2`,
        fecha_pago: fechaPago, folio: folio.trim() || null, total: totalNum,
        conceptos: conceptosValidos.map(c => ({ concepto: c.concepto.trim(), monto: num(c.monto) })),
        distribuir_todos: todos,
        ...(uploadedPath ? { comprobante_path: uploadedPath } : {}),
      };
      let paymentId = payment?.id;
      if (payment) {
        const { error } = await supabase.from('employer_payments').update(row).eq('id', payment.id);
        if (error) throw error;
        const { error: delError } = await supabase.from('employer_payment_allocations').delete().eq('payment_id', payment.id);
        if (delError) throw delError;
      } else {
        const { data, error } = await supabase.from('employer_payments').insert({ ...row, created_by: user?.id ?? null }).select('id').single();
        if (error) throw error;
        paymentId = data.id; createdId = data.id;
      }
      const { error: allocError } = await supabase.from('employer_payment_allocations').insert(
        chosen.map(e => ({ payment_id: paymentId!, employee_id: e.id, salario_declarado: declaredSalary(e), monto: amounts[e.id] ?? 0 })),
      );
      if (allocError) throw allocError;
      if (payment?.comprobante_path && uploadedPath) await supabase.storage.from(EMPLOYER_PAYMENTS_BUCKET).remove([payment.comprobante_path]);
      toast.success(editing ? 'Pago corregido' : 'Pago registrado');
      onSaved(); onClose();
    } catch (e: any) {
      // Un pago nuevo que no terminó de guardarse no debe quedar a medias.
      if (createdId) await supabase.from('employer_payments').delete().eq('id', createdId);
      if (uploadedPath) await supabase.storage.from(EMPLOYER_PAYMENTS_BUCKET).remove([uploadedPath]);
      toast.error('No se pudo guardar el pago', { description: e?.message });
    } finally { setSaving(false); }
  };

  const stepTitle = { 1: 'Comprobante', 2: 'Datos del comprobante', 3: 'Empleados y reparto' }[step];

  return (
    <Dialog open={open} onOpenChange={o => { if (!o && !saving) onClose(); }}>
      <DialogContent className="max-h-[92dvh] max-w-5xl overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>{editing ? 'Corregir pago patronal' : 'Registrar pago patronal'}</DialogTitle>
          <DialogDescription>Paso {step} de 3 · {stepTitle}</DialogDescription>
        </DialogHeader>

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Toma una foto del comprobante de pago o sube la imagen o el PDF. Leeremos los datos para que solo los revises.</p>
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Tomar foto del comprobante" onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
            <input ref={uploadRef} type="file" accept="image/*,application/pdf" className="hidden" aria-label="Subir comprobante" onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
            {reading ? (
              <div role="status" className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin text-primary motion-reduce:animate-none" />Leyendo el comprobante…
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Button type="button" className="h-14 rounded-lg text-base" onClick={() => cameraRef.current?.click()}><Camera className="mr-2 h-5 w-5" />Tomar foto</Button>
                <Button type="button" variant="outline" className="h-14 rounded-lg text-base" onClick={() => uploadRef.current?.click()}><Upload className="mr-2 h-5 w-5" />Subir imagen o PDF</Button>
              </div>
            )}
            <Button type="button" variant="ghost" className="h-11 w-full rounded-lg" disabled={reading} onClick={() => setStep(2)}>Capturar sin comprobante</Button>
          </div>
        )}

        {step === 2 && (
          <div className={docUrl ? 'grid gap-4 lg:grid-cols-2' : ''}>
            {docUrl && <TicketDocumentViewer src={docUrl} pdf={docPdf} />}
            <div className="min-w-0 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="pp-institucion">Institución</Label>
                <select id="pp-institucion" className={SELECT_CLASS} value={institucion} onChange={e => setInstitucion(e.target.value as Institucion)}>
                  <option value="">Elige una…</option>
                  {INSTITUCIONES.map(i => <option key={i.value} value={i.value}>{i.label}</option>)}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="pp-periodo">Periodo que cubre</Label><Input id="pp-periodo" className={FIELD} value={periodoCubierto} onChange={e => setPeriodoCubierto(e.target.value)} placeholder="Ej. Noviembre 2026" maxLength={80} /></div>
                <div className="space-y-2"><Label htmlFor="pp-folio">Folio o línea de captura</Label><Input id="pp-folio" className={FIELD} value={folio} onChange={e => setFolio(e.target.value)} maxLength={120} aria-invalid={duplicado} /></div>
                <div className="space-y-2"><Label htmlFor="pp-fecha">Fecha de pago</Label><Input id="pp-fecha" type="date" className={FIELD} value={fechaPago} onChange={e => setFechaPago(e.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="pp-total">Importe total</Label><Input id="pp-total" inputMode="decimal" className={`${FIELD} tabular-nums`} value={total} onChange={e => setTotal(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="0.00" /></div>
              </div>
              {duplicado && <p role="alert" className="text-sm text-destructive">Ya registraste un pago de esta institución con el mismo folio.</p>}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="pp-mes">Mes del registro</Label>
                    <Select value={mesRecibo.slice(5, 7)} onValueChange={month => setMesRecibo(`${selectedYear}-${month}`)}>
                      <SelectTrigger id="pp-mes" className={FIELD}><SelectValue /></SelectTrigger>
                      <SelectContent>{MESES.map((month, i) => <SelectItem key={month} value={String(i + 1).padStart(2, '0')}>{month}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="pp-anio">Año del registro</Label>
                    <Input id="pp-anio" type="number" min={1} max={9999} className={FIELD} value={mesRecibo.slice(0, 4)} list="pp-anios" onChange={e => setMesRecibo(`${e.target.value}-${mesRecibo.slice(5, 7)}`)} />
                    <datalist id="pp-anios">{years.map(year => <option key={year} value={year} />)}</datalist>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{mesRecibo ? `Recibo de la segunda quincena de ${receiptPeriodLabel(mesRecibo)}.` : ''}</p>
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Conceptos del comprobante <span className="font-normal text-muted-foreground">(opcional)</span></legend>
                {conceptos.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input aria-label={`Concepto ${i + 1}`} className={`${FIELD} min-w-0 flex-1`} value={c.concepto} onChange={e => setConceptos(cs => cs.map((x, j) => j === i ? { ...x, concepto: e.target.value } : x))} placeholder="Concepto" maxLength={80} />
                    <Input aria-label={`Importe del concepto ${i + 1}`} inputMode="decimal" className={`${FIELD} w-28 tabular-nums`} value={c.monto} onChange={e => setConceptos(cs => cs.map((x, j) => j === i ? { ...x, monto: e.target.value.replace(/[^0-9.]/g, '') } : x))} placeholder="0.00" />
                    <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-lg" aria-label={`Quitar concepto ${i + 1}`} onClick={() => setConceptos(cs => cs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                ))}
                <Button type="button" variant="outline" className="h-11 rounded-lg" onClick={() => setConceptos(cs => [...cs, { concepto: '', monto: '' }])}><Plus className="mr-2 h-4 w-4" />Agregar concepto</Button>
                {!conceptosCuadran && (
                  <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
                    <span>Los conceptos suman {money(conceptosSum)} y el total es {money(totalNum)}.</span>
                    <Button type="button" variant="outline" size="sm" className="h-9 rounded-lg text-foreground" onClick={() => setTotal(String(conceptosSum))}>Usar la suma como total</Button>
                  </div>
                )}
              </fieldset>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-muted/40 p-3 text-sm">
              <span>{INSTITUCIONES.find(i => i.value === institucion)?.label} · segunda quincena de {receiptPeriodLabel(mesRecibo)}</span>
              <strong className="tabular-nums">{money(totalNum)}</strong>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border px-3">
              <Checkbox checked={todos} onCheckedChange={v => { setTodos(v === true); setOverrides({}); }} aria-label="Distribuir entre todos los empleados" />
              <span className="text-sm"><span className="font-medium">Distribuir entre todos los empleados</span><span className="block text-xs text-muted-foreground">Reparte entre los {employees.length} empleados activos.</span></span>
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Buscar empleado" className={`${FIELD} pl-9`} value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar empleado, puesto o sucursal" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{chosen.length} seleccionados · el reparto es proporcional al salario declarado ante IMSS</span>
              <div className="flex gap-2">
                {!todos && <Button type="button" variant="outline" size="sm" className="h-9 rounded-lg" onClick={() => setSelected(prev => { const n = new Set(prev); visibles.forEach(e => n.add(e.id)); return n; })}>Seleccionar visibles</Button>}
                {Object.keys(overrides).length > 0 && <Button type="button" variant="outline" size="sm" className="h-9 rounded-lg" onClick={() => setOverrides({})}><RotateCcw className="mr-1.5 h-3.5 w-3.5" />Recalcular reparto</Button>}
              </div>
            </div>
            <ul className="max-h-[42dvh] divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {visibles.map(e => {
                const on = todos || selected.has(e.id);
                return (
                  <li key={e.id} className="flex min-h-14 items-center gap-3 px-3 py-2">
                    <Checkbox checked={on} disabled={todos} onCheckedChange={() => toggle(e.id)} aria-label={`Incluir a ${e.nombre} ${e.apellido ?? ''}`.trim()} className="shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{e.nombre} {e.apellido}</p>
                      <p className="truncate text-xs text-muted-foreground">{e.sucursal} · declarado {money(declaredSalary(e))}</p>
                    </div>
                    {on && <Input aria-label={`Importe de ${e.nombre} ${e.apellido ?? ''}`.trim()} inputMode="decimal" className="h-11 w-28 shrink-0 rounded-lg text-right text-base tabular-nums lg:h-10 lg:text-sm"
                      value={overrides[e.id] ?? (amounts[e.id] ?? 0).toFixed(2)}
                      onChange={ev => setOverrides(o => ({ ...o, [e.id]: ev.target.value.replace(/[^0-9.]/g, '') }))} />}
                  </li>
                );
              })}
              {visibles.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Ningún empleado coincide con la búsqueda.</li>}
            </ul>
            {chosen.length === 0
              ? <p role="alert" className="text-sm text-destructive">Selecciona al menos un empleado.</p>
              : !repartoOk && <p role="alert" className="text-sm text-destructive">El reparto suma {money(totalNum - diferencia)}; {diferencia > 0 ? `faltan ${money(diferencia)}` : `sobran ${money(-diferencia)}`} para igualar el total.</p>}
          </div>
        )}

        {step > 1 && (
          <DialogFooter className={DIALOG_SAVE_BAR}>
            <Button type="button" variant="outline" className="h-11 flex-1 rounded-lg sm:flex-none" disabled={saving} onClick={() => (step === 3 ? setStep(2) : editing ? onClose() : setStep(1))}>{step === 2 && editing ? 'Cancelar' : 'Atrás'}</Button>
            {step === 2
              ? <Button type="button" className="h-11 flex-1 rounded-lg sm:flex-none" disabled={!datosOk} onClick={() => setStep(3)}>Continuar</Button>
              : <Button type="button" className="h-11 flex-1 rounded-lg sm:flex-none" disabled={!repartoOk || saving} onClick={save}>{saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Registrar pago'}</Button>}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
