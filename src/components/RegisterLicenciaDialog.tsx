import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmployeeSearchSelect } from '@/components/EmployeeSearchSelect';
import { toast } from 'sonner';
import { camposDesdeCertificado, buscarEmpleada, type CertificadoLeido } from '@/lib/imssCertificado';
import { ImssComprobanteButton } from '@/components/ImssComprobanteButton';
import { descuentosMaternidad, fechaFinLicencia, fechaRegreso } from '@/lib/maternidad';

interface Employee { id: string; nombre: string; apellido: string; employee_number?: number | null; puesto?: string; nss?: string | null; }

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSuccess?: () => void;
  fixedEmployeeId?: string;
}

export function RegisterLicenciaDialog({ open, onOpenChange, onSuccess, fixedEmployeeId }: Props) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ employee_id: '', fecha_inicio: '', fecha_fin: '', motivo: '' });
  const [tipo, setTipo] = useState<'general' | 'maternidad'>('general');
  const [mat, setMat] = useState({ dias: '84', pct: '', folio: '', salario: 0 });
  const esMat = tipo === 'maternidad';
  const [comp, setComp] = useState<{ path: string; nombre: string; leido: CertificadoLeido | null } | null>(null);
  const [leyendo, setLeyendo] = useState(false);

  const subirComprobante = async (file: File) => {
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) { toast.error('Sube una foto (JPG/PNG) o un PDF'); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error('El archivo debe pesar menos de 10 MB'); return; }
    setLeyendo(true);
    try {
      const ext = file.type === 'application/pdf' ? 'pdf' : file.type.split('/')[1];
      const path = `${form.employee_id || 'sin-empleada'}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('incapacidades_imss').upload(path, file, { contentType: file.type });
      if (upErr) throw upErr;
      setComp({ path, nombre: file.name, leido: null });
      const fileBase64 = await new Promise<string>((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.onerror = ko; fr.readAsDataURL(file); });
      const { data, error } = await supabase.functions.invoke('parse-imss-certificate', { body: { fileBase64, mimeType: file.type } });
      if (error || data?.error) { toast.error(data?.error || 'No se pudo leer el comprobante; captura los datos a mano'); return; }
      const c = camposDesdeCertificado(data);
      setComp({ path, nombre: file.name, leido: data });
      setMat(m => ({ ...m, folio: c.folio || m.folio, dias: c.dias || m.dias }));
      const emp = !fixedEmployeeId && !form.employee_id ? buscarEmpleada(employees, data) : null;
      setForm(f => ({ ...f, fecha_inicio: c.fecha_inicio || f.fecha_inicio, employee_id: emp?.id || f.employee_id }));
      toast.success('Datos leídos del comprobante, revísalos');
    } catch (e) { console.error(e); toast.error('No se pudo subir el comprobante'); }
    finally { setLeyendo(false); }
  };
  const leidoCampos = comp?.leido ? camposDesdeCertificado(comp.leido) : null;
  const empSel = employees.find(e => e.id === form.employee_id);
  const noCoincide = !!(comp?.leido?.nombre_asegurada && empSel && buscarEmpleada([empSel], comp.leido) === null);

  useEffect(() => {
    if (!open) return;
    setForm({ employee_id: fixedEmployeeId || '', fecha_inicio: '', fecha_fin: '', motivo: '' });
    setTipo('general');
    setMat({ dias: '84', pct: '', folio: '', salario: 0 });
    setComp(null);
    (async () => {
      if (fixedEmployeeId) {
        const { data } = await supabase.from('employees').select('id, nombre, apellido, nss').eq('id', fixedEmployeeId).single();
        if (data) setEmployees([data]);
      } else {
        const { data } = await supabase.from('employees').select('id, nombre, apellido, employee_number, puesto, nss').eq('activo', true).order('nombre');
        setEmployees(data || []);
      }
    })();
  }, [open, fixedEmployeeId]);

  useEffect(() => {
    if (!esMat || !form.employee_id) return;
    supabase.from('employees').select('salario_mensual').eq('id', form.employee_id).single()
      .then(({ data }) => setMat(m => ({ ...m, salario: Number(data?.salario_mensual) || 0 })));
  }, [esMat, form.employee_id]);

  const matDias = parseInt(mat.dias) || 0;
  const matPct = mat.pct === '' ? NaN : Number(mat.pct);
  const matValido = esMat && !!form.employee_id && mat.salario > 0 && !!form.fecha_inicio && matDias > 0 && matPct >= 0 && matPct <= 100;
  const tramos = matValido ? descuentosMaternidad(form.fecha_inicio, matDias, mat.salario, matPct) : [];
  const diarioEmpresa = Math.round((mat.salario / 30) * (matPct || 0) / 100);

  const dias = (() => {
    if (esMat) return matDias;
    if (!form.fecha_inicio || !form.fecha_fin) return 0;
    const a = new Date(form.fecha_inicio + 'T12:00:00');
    const b = new Date(form.fecha_fin + 'T12:00:00');
    const diff = Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
    return diff > 0 ? diff : 0;
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (esMat) return submitMaternidad();
    if (!form.employee_id || !form.fecha_inicio || !form.fecha_fin || !form.motivo.trim()) {
      toast.error('Completa todos los campos');
      return;
    }
    if (form.fecha_fin < form.fecha_inicio) {
      toast.error('La fecha fin debe ser igual o posterior a la fecha inicio');
      return;
    }
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      // 1. Insertar la licencia ya aprobada
      const { error: insErr } = await supabase.from('employee_requests').insert({
        employee_id: form.employee_id,
        type: 'justified_absence',
        status: 'aprobado',
        details: {
          subtipo: 'licencia',
          fecha_inicio: form.fecha_inicio,
          fecha_fin: form.fecha_fin,
          dias,
          motivo: form.motivo.trim(),
          fecha: form.fecha_inicio,
        },
        reviewed_by: user?.id ?? null,
        reviewed_at: new Date().toISOString(),
      });
      if (insErr) throw insErr;

      // 2. Limpiar cualquier ausencia auto-registrada dentro del rango (para que no aparezcan en el PDF)
      await supabase
        .from('attendance_records')
        .delete()
        .eq('employee_id', form.employee_id)
        .eq('type', 'ausencia')
        .gte('recorded_at', `${form.fecha_inicio}T00:00:00`)
        .lte('recorded_at', `${form.fecha_fin}T23:59:59`);

      // 3. Recalcular nómina del periodo afectado
      await supabase.functions.invoke('update-payroll-after-change', {
        body: { changeType: 'absence', employeeId: form.employee_id, changeDate: form.fecha_inicio },
      });

      toast.success(`Licencia registrada (${dias} día${dias !== 1 ? 's' : ''})`);
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      console.error(err);
      toast.error('Error al registrar la licencia');
    } finally {
      setSubmitting(false);
    }
  };

  const submitMaternidad = async () => {
    if (!comp) { toast.error('Primero sube el comprobante del IMSS'); return; }
    if (!form.employee_id || !form.fecha_inicio || !matDias) { toast.error('Completa empleada, fecha de inicio y días'); return; }
    if (!(matPct >= 0 && matPct <= 100)) { toast.error('Indica el % del sueldo que pagará la empresa (0 a 100)'); return; }
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const fin = fechaFinLicencia(form.fecha_inicio, matDias);
      const { error: insErr } = await supabase.from('employee_requests').insert({
        employee_id: form.employee_id, type: 'justified_absence', status: 'aprobado',
        details: {
          subtipo: 'licencia', licencia_tipo: 'maternidad_imss',
          fecha_inicio: form.fecha_inicio, fecha_fin: fin, fecha_regreso: fechaRegreso(form.fecha_inicio, matDias),
          dias: matDias, porcentaje_empresa: matPct, folio_imss: mat.folio.trim() || null, comprobante_path: comp.path, comprobante_leido: (comp.leido ?? null) as never,
          motivo: `Licencia por maternidad IMSS${mat.folio.trim() ? ` (folio ${mat.folio.trim()})` : ''} · La empresa paga ${matPct}%${form.motivo.trim() ? ` · ${form.motivo.trim()}` : ''}`,
          fecha: form.fecha_inicio,
        },
        reviewed_by: user?.id ?? null, reviewed_at: new Date().toISOString(),
      });
      if (insErr) throw insErr;
      await supabase.from('attendance_records').delete().eq('employee_id', form.employee_id).eq('type', 'ausencia')
        .gte('recorded_at', `${form.fecha_inicio}T00:00:00`).lte('recorded_at', `${fin}T23:59:59`);
      if (tramos.length) {
        const { error: dErr } = await supabase.from('deductions').insert(tramos.map(t => ({
          employee_id: form.employee_id, fecha: t.fecha, monto: t.monto, created_by: user?.id ?? null,
          concepto: `[LICENCIA MATERNIDAD] Subsidio IMSS: ${t.dias} día${t.dias !== 1 ? 's' : ''} (la empresa paga ${matPct}%)`,
        })) as never);
        if (dErr) throw dErr;
      }
      for (const t of [{ fecha: form.fecha_inicio }, ...tramos]) {
        await supabase.functions.invoke('update-payroll-after-change', { body: { changeType: 'absence_cleared', employeeId: form.employee_id, changeDate: t.fecha } });
        await supabase.functions.invoke('update-payroll-after-change', { body: { changeType: 'deduction', employeeId: form.employee_id, changeDate: t.fecha } });
      }
      toast.success(`Licencia por maternidad registrada · regresa el ${fechaRegreso(form.fecha_inicio, matDias).split('-').reverse().join('/')}`);
      onOpenChange(false); onSuccess?.();
    } catch (err) {
      console.error(err); toast.error('Error al registrar la licencia por maternidad');
    } finally { setSubmitting(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle>Registrar Licencia</DialogTitle>
          <DialogDescription>
            Durante el periodo de la licencia el empleado no requiere checar asistencia, no se descuenta bono y no se descuentan vacaciones. Las faltas de esos días no aparecerán en el recibo.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!fixedEmployeeId && (
            <EmployeeSearchSelect
              label="Empleado"
              employees={employees}
              value={form.employee_id}
              onValueChange={v => setForm(f => ({ ...f, employee_id: v }))}
              placeholder="Buscar empleado..."
            />
          )}

          <div className="space-y-2">
            <Label>Tipo de licencia</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button className="admin-touch rounded-lg" type="button" variant={esMat ? 'outline' : 'default'} onClick={() => setTipo('general')}>General</Button>
              <Button className="admin-touch rounded-lg" type="button" variant={esMat ? 'default' : 'outline'} onClick={() => setTipo('maternidad')}>Maternidad (IMSS)</Button>
            </div>
          </div>

          {esMat && (
            <div className="space-y-4 rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">El IMSS paga el subsidio por incapacidad (LSS art. 101). Conserva puesto, antigüedad, vacaciones y aguinaldo (LFT art. 170). Al regresar tiene 6 meses de descansos de lactancia.</p>
              <div className="space-y-2">
                <Label>1. Comprobante del IMSS (foto o PDF)</Label>
                <Input className="admin-field rounded-lg" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={leyendo}
                  onChange={e => { const f = e.target.files?.[0]; if (f) subirComprobante(f); e.target.value = ''; }} />
                {leyendo && <p className="text-xs text-muted-foreground">Subiendo y leyendo el comprobante…</p>}
                {comp && !leyendo && <div className="flex items-center gap-2 flex-wrap text-xs"><Badge variant="secondary">{comp.nombre}</Badge><ImssComprobanteButton path={comp.path} /></div>}
                {comp?.leido && <p className="text-xs text-muted-foreground">Datos leídos del comprobante, revísalos.</p>}
                {leidoCampos?.esMaternidad === false && <p className="text-xs text-destructive">El ramo del certificado es «{comp?.leido?.ramo}», no maternidad.</p>}
                {noCoincide && <p className="text-xs text-destructive">La asegurada del certificado ({comp?.leido?.nombre_asegurada}) no coincide con la empleada elegida.</p>}
              </div>
              <fieldset disabled={!comp || leyendo} className="space-y-4 disabled:opacity-50">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Inicio (certificado)</Label>
                  <Input className="admin-field rounded-lg" type="date" value={form.fecha_inicio} onChange={e => setForm(f => ({ ...f, fecha_inicio: e.target.value }))} required /></div>
                <div className="space-y-2"><Label>Días autorizados</Label>
                  <Input className="admin-field rounded-lg" type="number" min={1} value={mat.dias} onChange={e => setMat(m => ({ ...m, dias: e.target.value }))} required /></div>
              </div>
              <div className="space-y-2"><Label>Serie y folio del certificado IMSS</Label>
                <Input className="admin-field rounded-lg" value={mat.folio} onChange={e => setMat(m => ({ ...m, folio: e.target.value }))} placeholder="Ej. MS 667629" /></div>
              <div className="space-y-2"><Label>% del sueldo que pagará la empresa</Label>
                <Input className="admin-field rounded-lg" type="number" min={0} max={100} value={mat.pct} onChange={e => setMat(m => ({ ...m, pct: e.target.value }))} placeholder="0 a 100" required /></div>
              {matValido && (
                <div className="space-y-1 text-sm">
                  <p>Regresa el <strong>{fechaRegreso(form.fecha_inicio, matDias).split('-').reverse().join('/')}</strong> · La empresa paga ${diarioEmpresa.toLocaleString('es-MX')} por día</p>
                  {tramos.map(t => (
                    <p key={t.inicioQ} className="text-muted-foreground">Quincena {t.inicioQ.split('-').reverse().join('/')}: {t.dias} días · se descuenta ${t.monto.toLocaleString('es-MX')}</p>
                  ))}
                  {tramos.length === 0 && <p className="text-muted-foreground">La empresa paga el sueldo completo; no hay descuentos.</p>}
                </div>
              )}
              </fieldset>
            </div>
          )}

          {!esMat && <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Fecha Inicio</Label>
              <Input className="admin-field rounded-lg" type="date" value={form.fecha_inicio} onChange={e => setForm(f => ({ ...f, fecha_inicio: e.target.value }))} required />
            </div>
            <div className="space-y-2">
              <Label>Fecha Fin</Label>
              <Input className="admin-field rounded-lg" type="date" value={form.fecha_fin} onChange={e => setForm(f => ({ ...f, fecha_fin: e.target.value }))} required />
            </div>
          </div>}

          {!esMat && dias > 0 && <Badge variant="secondary" className="text-sm">Licencia de {dias} día{dias !== 1 ? 's' : ''}</Badge>}

          <div className="space-y-2">
            <Label>Comentario / Motivo</Label>
            <Textarea className="admin-field rounded-lg"
              value={form.motivo}
              onChange={e => setForm(f => ({ ...f, motivo: e.target.value }))}
              placeholder={esMat ? 'Nota opcional' : 'Motivo de la licencia'}
              rows={3}
              required={!esMat}
            />
          </div>

          <Button type="submit" className="w-full admin-touch" disabled={submitting || leyendo || (esMat && !comp)}>
            {submitting ? 'Registrando...' : 'Registrar Licencia'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default RegisterLicenciaDialog;
