import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { AlertCircle, Loader2, Save, CalendarIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { parseLocalDate } from '@/lib/localDate';

interface SalaryAdjustment {
  id: string;
  fecha: string;
  salario_anterior: number;
  salario_nuevo: number;
  motivo: string | null;
  employee_id: string;
  bono_puntualidad_anterior: number;
  bono_productividad_anterior: number;
  bono_ventas_anterior: boolean;
  bono_ventas_porcentaje_anterior: number;
  bono_puntualidad_nuevo: number;
  bono_productividad_nuevo: number;
  bono_ventas_nuevo: boolean;
  bono_ventas_porcentaje_nuevo: number;
  employees: {
    nombre: string;
    apellido: string;
  };
}

interface SalaryAdjustmentEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adjustment: SalaryAdjustment;
  onSuccess: () => void;
}

export const SalaryAdjustmentEditDialog = ({
  open,
  onOpenChange,
  adjustment,
  onSuccess,
}: SalaryAdjustmentEditDialogProps) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [salarioMinimo, setSalarioMinimo] = useState(7468);

  // Form state
  const [fechaInicio, setFechaInicio] = useState<Date>(new Date());
  const [newSalarioMensual, setNewSalarioMensual] = useState('');
  const [newBonoPuntualidad, setNewBonoPuntualidad] = useState('');
  const [newBonoProductividad, setNewBonoProductividad] = useState('');
  const [newBonoVentas, setNewBonoVentas] = useState(false);
  const [newBonoVentasPorcentaje, setNewBonoVentasPorcentaje] = useState('');
  const [motivo, setMotivo] = useState('');

  useEffect(() => {
    if (open && adjustment) {
      loadSalarioMinimo();
      // Pre-fill with current values
      setFechaInicio(new Date(adjustment.fecha + 'T12:00:00'));
      setNewSalarioMensual(adjustment.salario_nuevo.toString());
      setNewBonoPuntualidad(adjustment.bono_puntualidad_nuevo?.toString() || '0');
      setNewBonoProductividad(adjustment.bono_productividad_nuevo?.toString() || '0');
      setNewBonoVentas(adjustment.bono_ventas_nuevo || false);
      setNewBonoVentasPorcentaje(adjustment.bono_ventas_porcentaje_nuevo?.toString() || '0');
      setMotivo(adjustment.motivo || '');
    }
  }, [open, adjustment]);

  const loadSalarioMinimo = async () => {
    try {
      const { data, error } = await supabase
        .from('configuraciones')
        .select('valor')
        .eq('clave', 'salario_minimo')
        .maybeSingle();

      if (!error && data) {
        setSalarioMinimo(parseFloat(data.valor));
      }
    } catch (error) {
      console.error('Error loading salario minimo:', error);
    }
  };

  const handleSave = async () => {
    if (!user || !adjustment) return;

    const salarioMensualNum = parseFloat(newSalarioMensual);

    // Validations
    if (salarioMensualNum < salarioMinimo) {
      toast.error(`El salario no puede ser menor al salario mínimo legal ($${salarioMinimo.toLocaleString('es-MX')})`);
      return;
    }

    if (salarioMensualNum < adjustment.salario_anterior && !motivo.trim()) {
      toast.error('Debes proporcionar un motivo para la reducción salarial');
      return;
    }

    setLoading(true);
    try {
      // Extraer fecha sin conversión de timezone
      const year = fechaInicio.getFullYear();
      const month = String(fechaInicio.getMonth() + 1).padStart(2, '0');
      const day = String(fechaInicio.getDate()).padStart(2, '0');
      const newFecha = `${year}-${month}-${day}`;

      // 1. Update salary_history record
      const { error: historyError } = await supabase
        .from('salary_history')
        .update({
          fecha: newFecha,
          salario_nuevo: salarioMensualNum,
          bono_puntualidad_nuevo: parseFloat(newBonoPuntualidad) || 0,
          bono_productividad_nuevo: parseFloat(newBonoProductividad) || 0,
          bono_ventas_nuevo: newBonoVentas,
          bono_ventas_porcentaje_nuevo: parseFloat(newBonoVentasPorcentaje) || 0,
          motivo: motivo || null,
        })
        .eq('id', adjustment.id);

      if (historyError) throw historyError;

      // 2. Update employee with new values
      const { error: empError } = await supabase
        .from('employees')
        .update({
          salario_mensual: salarioMensualNum,
          bono_puntualidad: parseFloat(newBonoPuntualidad) || 0,
          bono_productividad: parseFloat(newBonoProductividad) || 0,
          bono_ventas: newBonoVentas,
          bono_ventas_porcentaje: parseFloat(newBonoVentasPorcentaje) || 0,
        })
        .eq('id', adjustment.employee_id);

      if (empError) throw empError;

      // 3. Update future payrolls with new date
      await supabase.functions.invoke('update-payroll-after-change', {
        body: {
          changeType: 'salary_adjustment',
          employeeId: adjustment.employee_id,
          changeDate: newFecha,
          salaryHistoryId: adjustment.id,
        }
      });

      toast.success('Ajuste salarial actualizado correctamente');
      onOpenChange(false);
      onSuccess();
    } catch (error) {
      console.error('Error updating salary adjustment:', error);
      toast.error('Error al actualizar el ajuste salarial');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChange = (value: boolean) => {
    if (!loading) {
      onOpenChange(value);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle>Editar Ajuste Salarial</DialogTitle>
          <DialogDescription>
            {adjustment.employees.nombre} {adjustment.employees.apellido} - {parseLocalDate(adjustment.fecha).toLocaleDateString('es-MX')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Original values (read-only) */}
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-sm font-medium text-muted-foreground mb-2">Valores Anteriores (antes del ajuste)</p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>Salario: ${adjustment.salario_anterior.toLocaleString('es-MX')}</div>
              <div>B. Puntualidad: ${adjustment.bono_puntualidad_anterior?.toLocaleString('es-MX') || 0}</div>
              <div>B. Productividad: ${adjustment.bono_productividad_anterior?.toLocaleString('es-MX') || 0}</div>
              <div>B. Ventas: {adjustment.bono_ventas_anterior ? `${adjustment.bono_ventas_porcentaje_anterior}%` : 'No'}</div>
            </div>
          </div>

          {/* Fecha de aplicación */}
          <div className="space-y-2">
            <Label>Fecha desde cuándo aplica *</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={"admin-touch " + (cn(
                    'w-full justify-start text-left font-normal',
                    !fechaInicio && 'text-muted-foreground'
                  ))}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {fechaInicio ? format(fechaInicio, 'PPP') : 'Selecciona una fecha'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 rounded-xl shadow-elev-lg" align="start">
                <Calendar
                  mode="single"
                  selected={fechaInicio}
                  onSelect={(date) => date && setFechaInicio(date)}
                  initialFocus
                  className="pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
            {fechaInicio && (
              <p className="text-sm text-muted-foreground">
                Se aplicará en la <span className="font-medium text-foreground">
                  {fechaInicio.getDate() <= 15 ? '1ra quincena' : '2da quincena'}
                </span> de {format(fechaInicio, 'MMMM yyyy', { locale: es })}
              </p>
            )}
          </div>

          {/* Editable new values */}
          <div className="space-y-2">
            <Label>Nuevo Salario Mensual *</Label>
            <Input className="admin-field rounded-lg"
              type="number"
              value={newSalarioMensual}
              onChange={(e) => setNewSalarioMensual(e.target.value)}
              placeholder="0.00"
              step="0.01"
            />
            {parseFloat(newSalarioMensual) < salarioMinimo && newSalarioMensual && (
              <Alert variant="destructive" className="mt-2">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  El salario no puede ser menor al mínimo legal (${salarioMinimo.toLocaleString('es-MX')})
                </AlertDescription>
              </Alert>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Bono Puntualidad</Label>
              <Input className="admin-field rounded-lg"
                type="number"
                value={newBonoPuntualidad}
                onChange={(e) => setNewBonoPuntualidad(e.target.value)}
                placeholder="0.00"
                step="0.01"
              />
            </div>
            <div className="space-y-2">
              <Label>Bono Productividad</Label>
              <Input className="admin-field rounded-lg"
                type="number"
                value={newBonoProductividad}
                onChange={(e) => setNewBonoProductividad(e.target.value)}
                placeholder="0.00"
                step="0.01"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>¿Tiene Bono de Venta?</Label>
            <Select
              value={newBonoVentas ? 'si' : 'no'}
              onValueChange={(value) => setNewBonoVentas(value === 'si')}
            >
              <SelectTrigger className="admin-field rounded-lg">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-elev-lg">
                <SelectItem value="no">No</SelectItem>
                <SelectItem value="si">Sí</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {newBonoVentas && (
            <div className="space-y-2">
              <Label>Porcentaje de Bono de Venta (%)</Label>
              <Input className="admin-field rounded-lg"
                type="number"
                value={newBonoVentasPorcentaje}
                onChange={(e) => setNewBonoVentasPorcentaje(e.target.value)}
                placeholder="0.00"
                step="0.01"
              />
            </div>
          )}

          <div className="space-y-2">
            <Label>Motivo del Ajuste</Label>
            <Textarea className="admin-field rounded-lg"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Describe el motivo del cambio..."
              rows={3}
            />
            {parseFloat(newSalarioMensual) < adjustment.salario_anterior && newSalarioMensual && !motivo.trim() && (
              <Alert variant="destructive" className="mt-2">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  Es obligatorio especificar el motivo para una reducción salarial
                </AlertDescription>
              </Alert>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button className="admin-touch rounded-lg" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancelar
          </Button>
          <Button className="admin-touch rounded-lg" onClick={handleSave} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Guardar Cambios
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
