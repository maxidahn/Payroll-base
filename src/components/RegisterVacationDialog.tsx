import { readVacationHistory } from '@/lib/vacationHistory';
import { vacationBalance } from '@/lib/vacationBalance';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface Employee {
  id: string;
  nombre: string;
  apellido: string;
  fecha_ingreso: string;
  salario_mensual: number;
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSuccess?: () => void;
  /** If provided, locks the dialog to this employee */
  fixedEmployeeId?: string;
}

const getMexicanHolidays = (year: number): Date[] => [
  new Date(year, 0, 1), new Date(year, 1, 5), new Date(year, 2, 21),
  new Date(year, 4, 1), new Date(year, 8, 16), new Date(year, 10, 20), new Date(year, 11, 25),
];

const calculateBusinessDays = (start: string, end: string): number => {
  const startDate = new Date(start + 'T12:00:00');
  const endDate = new Date(end + 'T12:00:00');
  if (startDate > endDate) return 0;
  const holidays = getMexicanHolidays(startDate.getFullYear());
  if (endDate.getFullYear() !== startDate.getFullYear()) holidays.push(...getMexicanHolidays(endDate.getFullYear()));
  let days = 0;
  const cur = new Date(startDate);
  while (cur <= endDate) {
    const d = cur.getDay();
    if (d !== 0 && d !== 6) {
      const isH = holidays.some(h => h.getDate() === cur.getDate() && h.getMonth() === cur.getMonth() && h.getFullYear() === cur.getFullYear());
      if (!isH) days++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return days;
};

export function RegisterVacationDialog({ open, onOpenChange, onSuccess, fixedEmployeeId }: Props) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState<{ antiguedad: number; correspondientes: number; tomados: number; disponibles: number } | null>(null);
  const [form, setForm] = useState({ employee_id: '', fecha_inicio: '', fecha_fin: '', comentarios: '' });

  useEffect(() => {
    if (!open) return;
    setForm({ employee_id: fixedEmployeeId || '', fecha_inicio: '', fecha_fin: '', comentarios: '' });
    (async () => {
      if (fixedEmployeeId) {
        const { data } = await supabase.from('employees').select('id, nombre, apellido, fecha_ingreso, salario_mensual').eq('id', fixedEmployeeId).single();
        if (data) setEmployees([data]);
      } else {
        const { data } = await supabase.from('employees').select('id, nombre, apellido, fecha_ingreso, salario_mensual').eq('activo', true).order('nombre');
        setEmployees(data || []);
      }
    })();
  }, [open, fixedEmployeeId]);

  useEffect(() => {
    if (!form.employee_id) { setSummary(null); return; }
    const emp = employees.find(e => e.id === form.employee_id);
    if (!emp) return;
    (async () => {
      const { data: vacs, error } = await readVacationHistory(supabase, emp.id);
      if (error) { setSummary(null); toast.error('No se pudo consultar el saldo de vacaciones'); return; }
      const balance = vacationBalance(emp.fecha_ingreso, vacs || []);
      setSummary({ antiguedad: balance.years, correspondientes: balance.entitled, tomados: balance.used, disponibles: balance.available });
    })();
  }, [form.employee_id, employees]);

  const dias = form.fecha_inicio && form.fecha_fin ? calculateBusinessDays(form.fecha_inicio, form.fecha_fin) : 0;
  const esAdelanto = summary ? (summary.antiguedad < 1 || dias > summary.disponibles) : false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.employee_id || !form.fecha_inicio || !form.fecha_fin) {
      toast.error('Completa todos los campos requeridos');
      return;
    }
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      let isAdmin = false;
      if (user) {
        const { data: roles } = await supabase.from('user_roles').select('role').eq('user_id', user.id);
        isAdmin = (roles || []).some(r => r.role === 'admin');
      }
      const estado = isAdmin ? 'aprobado' : 'pendiente';
      const { error } = await supabase.from('vacations').insert({
        employee_id: form.employee_id,
        fecha_inicio: form.fecha_inicio,
        fecha_fin: form.fecha_fin,
        dias,
        pagadas: false,
        comentarios: form.comentarios,
        estado,
        aprobado_por: isAdmin && user ? user.id : null,
        aprobado_at: isAdmin ? new Date().toISOString() : null,
      });
      if (error) throw error;

      if (isAdmin && user) {
        const emp = employees.find(e => e.id === form.employee_id);
        if (emp) {
          const prima = Math.round((emp.salario_mensual / 30) * dias * 0.25);
          if (prima > 0) {
            await supabase.from('bonuses').insert({
              employee_id: form.employee_id,
              monto: prima,
              concepto: `[VACACIONES] Prima vacacional (${dias} días)${esAdelanto ? ' — adelanto' : ''}`,
              fecha: form.fecha_inicio,
              aplicado: false,
              created_by: user.id,
            });
            await supabase.functions.invoke('update-payroll-after-change', {
              body: { changeType: 'bonus', employeeId: form.employee_id, changeDate: form.fecha_inicio },
            });
          }
        }
        toast.success(`Vacaciones registradas y aprobadas — prima vacacional agregada.${esAdelanto ? ' Se descontarán del próximo periodo.' : ''}`);
      } else {
        toast.success('Vacaciones registradas. Pendiente de aprobación.');
      }
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      console.error(err);
      toast.error('Error al registrar las vacaciones');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle>Registrar Vacaciones</DialogTitle>
          <DialogDescription>
            Solo se cuentan días hábiles (excluye fines de semana y feriados oficiales de México). Saldos por aniversario: concesión en 6 meses y plazo ordinario de reclamación de 18 meses.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!fixedEmployeeId && (
            <div className="space-y-2">
              <Label>Empleado</Label>
              <Select value={form.employee_id} onValueChange={v => setForm(f => ({ ...f, employee_id: v }))}>
                <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Seleccionar empleado" /></SelectTrigger>
                <SelectContent className="rounded-xl shadow-elev-lg">
                  {employees.map(emp => (
                    <SelectItem key={emp.id} value={emp.id}>{emp.nombre} {emp.apellido}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {form.employee_id && summary && (
            <Card className="bg-muted/30 border-muted rounded-xl shadow-elev-sm">
              <CardContent className="p-4 space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Antigüedad:</span><span className="font-medium">{summary.antiguedad} año(s)</span></div>
                {summary.antiguedad < 1 && (
                  <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded text-blue-800 dark:text-blue-200 text-xs">
                    ℹ️ Aún no cumple 1 año. Los días se descontarán del próximo periodo vacacional.
                  </div>
                )}
                <div className="flex justify-between"><span className="text-muted-foreground">Días correspondientes:</span><span className="font-medium">{summary.correspondientes}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Días tomados:</span><span className="font-medium">{summary.tomados}</span></div>
                <div className="flex justify-between text-primary font-semibold"><span>Días disponibles:</span><span>{summary.disponibles}</span></div>
                {dias > 0 && dias > summary.disponibles && summary.antiguedad >= 1 && (
                  <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded text-blue-800 dark:text-blue-200 text-xs">
                    ℹ️ Excede el balance actual ({dias - summary.disponibles} días extra). Se descontarán del próximo periodo.
                  </div>
                )}
                {dias > 0 && <Badge variant="outline" className="mt-2">Seleccionando {dias} días</Badge>}
              </CardContent>
            </Card>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Fecha Inicio</Label>
              <Input className="admin-field rounded-lg" type="date" value={form.fecha_inicio} onChange={e => setForm(f => ({ ...f, fecha_inicio: e.target.value }))} required />
            </div>
            <div className="space-y-2">
              <Label>Fecha Fin</Label>
              <Input className="admin-field rounded-lg" type="date" value={form.fecha_fin} onChange={e => setForm(f => ({ ...f, fecha_fin: e.target.value }))} required />
            </div>
          </div>
          {dias > 0 && <Badge variant="secondary" className="text-sm">{dias} días hábiles seleccionados</Badge>}
          <Button type="submit" className="w-full admin-touch" disabled={submitting}>
            {submitting ? 'Registrando...' : 'Registrar Vacaciones'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default RegisterVacationDialog;
