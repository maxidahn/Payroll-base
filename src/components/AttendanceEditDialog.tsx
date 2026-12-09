import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { LogIn, LogOut } from 'lucide-react';
import { recalcPayrollForAttendance } from '@/lib/recalcPayrollForAttendance';

interface AttendanceEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeName: string;
  employeeId: string;
  entrada: any | null;
  salida: any | null;
  selectedDate: Date;
  onSaved: () => void;
}

const DAY_KEYS: Record<number, string> = {
  1: 'lunes', 2: 'martes', 3: 'miercoles', 4: 'jueves',
  5: 'viernes', 6: 'sabado', 0: 'domingo',
};

export function AttendanceEditDialog({
  open, onOpenChange, employeeName, employeeId,
  entrada, salida, selectedDate, onSaved,
}: AttendanceEditDialogProps) {
  const [entradaTime, setEntradaTime] = useState('');
  const [salidaTime, setSalidaTime] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setEntradaTime(entrada ? format(new Date(entrada.recorded_at), 'HH:mm') : '');
      setSalidaTime(salida ? format(new Date(salida.recorded_at), 'HH:mm') : '');
    }
  }, [open, entrada, salida]);

  const handleSave = async () => {
    if (!entradaTime && !salidaTime && !entrada && !salida) {
      toast.error('Ingresa al menos una hora');
      return;
    }

    setSubmitting(true);

    try {
      const { data: emp } = await supabase
        .from('employees')
        .select('hora_entrada, hora_salida, horarios_por_dia, sucursal')
        .eq('id', employeeId)
        .single();

      // Fetch tolerance setting (minutes)
      const { data: tolConfig } = await supabase
        .from('configuraciones')
        .select('valor')
        .eq('clave', 'tolerancia_entrada_minutos')
        .maybeSingle();
      const toleranciaMinutos = tolConfig?.valor ? parseInt(tolConfig.valor, 10) || 15 : 15;

      const minutesFromHHMM = (s: string) => {
        const [h, m] = s.split(':').map(Number);
        return h * 60 + m;
      };
      const isLateWithTolerance = (actual: string, scheduled: string | null) => {
        if (!scheduled) return false;
        return minutesFromHHMM(actual) > minutesFromHHMM(scheduled) + toleranciaMinutos;
      };
      const isEarlyWithTolerance = (actual: string, scheduled: string | null) => {
        if (!scheduled) return false;
        return minutesFromHHMM(actual) < minutesFromHHMM(scheduled) - toleranciaMinutos;
      };

      const dayKey = DAY_KEYS[selectedDate.getDay()];
      const horariosDia = emp?.horarios_por_dia as Record<string, { activo: boolean; entrada: string; salida: string }> | null;
      let scheduleEntrada = emp?.hora_entrada || null;
      let scheduleSalida = emp?.hora_salida || null;

      if (horariosDia && horariosDia[dayKey]?.activo) {
        scheduleEntrada = horariosDia[dayKey].entrada;
        scheduleSalida = horariosDia[dayKey].salida;
      }

      const dateStr = format(selectedDate, 'yyyy-MM-dd');

      // Resolve sucursal_id for new records
      let sucursalId: string | null = null;
      if ((!entrada && entradaTime) || (!salida && salidaTime)) {
        // Try to get from existing record first
        const existingRecord = entrada || salida;
        if (existingRecord?.sucursal_id) {
          sucursalId = existingRecord.sucursal_id;
        } else if (emp?.sucursal) {
          const { data: suc } = await supabase
            .from('sucursales')
            .select('id')
            .eq('nombre', emp.sucursal)
            .limit(1)
            .single();
          sucursalId = suc?.id || null;
        }
        if (!sucursalId) {
          const { data: fallback } = await supabase
            .from('sucursales')
            .select('id')
            .eq('activo', true)
            .limit(1)
            .single();
          sucursalId = fallback?.id || null;
        }
      }

      // Handle entrada
      if (entrada) {
        if (entradaTime) {
          const recordedAt = `${dateStr}T${entradaTime}:00-06:00`;
          const isLate = isLateWithTolerance(entradaTime, scheduleEntrada);
          await supabase
            .from('attendance_records')
            .update({ recorded_at: recordedAt, is_late: isLate })
            .eq('id', entrada.id);
        } else {
          await supabase
            .from('attendance_records')
            .delete()
            .eq('id', entrada.id);
        }
      } else if (entradaTime && sucursalId) {
        // Create new entrada record
        const recordedAt = `${dateStr}T${entradaTime}:00-06:00`;
        const isLate = isLateWithTolerance(entradaTime, scheduleEntrada);
        await supabase.from('attendance_records').insert({
          employee_id: employeeId,
          sucursal_id: sucursalId,
          type: 'entrada',
          recorded_at: recordedAt,
          verified: false,
          is_late: isLate,
          is_early_departure: false,
        });
      }

      // Handle salida
      if (salida) {
        if (salidaTime) {
          const recordedAt = `${dateStr}T${salidaTime}:00-06:00`;
          const isEarly = isEarlyWithTolerance(salidaTime, scheduleSalida);
          await supabase
            .from('attendance_records')
            .update({ recorded_at: recordedAt, is_early_departure: isEarly })
            .eq('id', salida.id);
        } else {
          await supabase
            .from('attendance_records')
            .delete()
            .eq('id', salida.id);
        }
      } else if (salidaTime && sucursalId) {
        // Create new salida record
        const recordedAt = `${dateStr}T${salidaTime}:00-06:00`;
        const isEarly = isEarlyWithTolerance(salidaTime, scheduleSalida);
        await supabase.from('attendance_records').insert({
          employee_id: employeeId,
          sucursal_id: sucursalId,
          type: 'salida',
          recorded_at: recordedAt,
          verified: false,
          is_late: false,
          is_early_departure: isEarly,
        });
      }

      // Check remaining incidents this month for bonus restoration
      const monthStart = `${dateStr.substring(0, 7)}-01`;
      const year = selectedDate.getFullYear();
      const month = selectedDate.getMonth();
      const lastDay = new Date(year, month + 1, 0).getDate();
      const monthEnd = `${dateStr.substring(0, 7)}-${String(lastDay).padStart(2, '0')}`;

      const { data: monthRecords } = await supabase
        .from('attendance_records')
        .select('id, is_late, is_early_departure, type')
        .eq('employee_id', employeeId)
        .gte('recorded_at', `${monthStart}T00:00:00-06:00`)
        .lte('recorded_at', `${monthEnd}T23:59:59-06:00`);

      const hasRemainingIncidents = (monthRecords || []).some((r) => {
        if (entrada && r.id === entrada.id) {
          return scheduleEntrada ? entradaTime > scheduleEntrada : false;
        }
        if (salida && r.id === salida.id) {
          return scheduleSalida ? salidaTime < scheduleSalida : false;
        }
        return r.is_late || r.is_early_departure || r.type === 'ausencia';
      });

      if (!hasRemainingIncidents) {
        const { data: payrolls } = await supabase
          .from('payroll')
          .select('id, bono_puntualidad_descuento_pct, bono_puntualidad_excluido')
          .eq('employee_id', employeeId)
          .eq('pagado', false)
          .gte('fecha_inicio', monthStart)
          .lte('fecha_fin', monthEnd);

        for (const p of payrolls || []) {
          if (p.bono_puntualidad_descuento_pct < 100 || p.bono_puntualidad_excluido) {
            await supabase
              .from('payroll')
              .update({
                bono_puntualidad_descuento_pct: 100,
                bono_puntualidad_excluido: false,
                bono_puntualidad_comentario: null,
                bono_puntualidad_override_manual: true,
              })
              .eq('id', p.id);

            try {
              await supabase.functions.invoke('update-payroll-after-change', {
                body: { changeType: 'bonus', employeeId, changeDate: dateStr },
              });
            } catch (e) {
              console.error('Error recalculating payroll:', e);
            }
          }
        }
      }

      // Revalidar siempre la nómina en curso con el cambio de asistencia
      await recalcPayrollForAttendance(employeeId, dateStr);

      toast.success(`Horario de ${employeeName} actualizado`);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      console.error(err);
      toast.error('Error al actualizar el registro');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle>Editar asistencia</DialogTitle>
          <DialogDescription>
            {employeeName} — {format(selectedDate, "d 'de' MMMM yyyy", { locale: es })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div>
            <Label className="text-sm flex items-center gap-1.5">
              <LogIn className="h-3.5 w-3.5 text-primary" /> Hora de entrada
            </Label>
            <Input
              type="time"
              value={entradaTime}
              onChange={(e) => setEntradaTime(e.target.value)}
              className="mt-1.5 admin-field"
              placeholder="--:--"
            />
            {!entrada && !entradaTime && (
              <p className="text-xs text-muted-foreground mt-1">Sin registro — ingresa una hora para crear</p>
            )}
          </div>

          <div>
            <Label className="text-sm flex items-center gap-1.5">
              <LogOut className="h-3.5 w-3.5 text-muted-foreground" /> Hora de salida
            </Label>
            <Input
              type="time"
              value={salidaTime}
              onChange={(e) => setSalidaTime(e.target.value)}
              className="mt-1.5 admin-field"
              placeholder="--:--"
            />
            {!salida && !salidaTime && (
              <p className="text-xs text-muted-foreground mt-1">Sin registro — ingresa una hora para crear</p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button className="admin-touch rounded-lg" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button className="admin-touch rounded-lg" onClick={handleSave} disabled={submitting}>
            {submitting ? 'Guardando...' : 'Guardar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}