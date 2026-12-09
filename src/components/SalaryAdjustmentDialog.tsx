import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmployeeSearchSelect } from '@/components/EmployeeSearchSelect';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CalendarIcon, Plus, AlertCircle, TrendingUp, User } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Textarea } from '@/components/ui/textarea';
import { SalaryConfirmationDialog } from './SalaryConfirmationDialog';
import { useAuth } from '@/contexts/AuthContext';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { parseLocalDate } from '@/lib/localDate';

interface EmployeeListItem {
  id: string;
  nombre: string;
  apellido: string;
  employee_number: number;
}

interface Employee {
  id: string;
  nombre: string;
  apellido: string;
  employee_number: number;
  fecha_ingreso: string;
  salario_mensual: number;
  salario_diario: number;
  bono_puntualidad: number;
  bono_productividad: number;
  bono_ventas: boolean;
  bono_ventas_porcentaje: number;
}

interface SalaryAdjustmentDialogProps {
  onSuccess: () => void;
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
}

export const SalaryAdjustmentDialog = ({ onSuccess, externalOpen, onExternalOpenChange }: SalaryAdjustmentDialogProps) => {
  const { user } = useAuth();
  const isControlled = externalOpen !== undefined;
  const [internalOpen, setInternalOpen] = useState(false);
  const open = isControlled ? externalOpen : internalOpen;
  const setOpen = isControlled ? (v: boolean) => onExternalOpenChange?.(v) : setInternalOpen;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [lastAdjustment, setLastAdjustment] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [salarioMinimo, setSalarioMinimo] = useState<number>(7468); // Salario mínimo por defecto 2025

  // Nuevos valores
  const [newSalarioMensual, setNewSalarioMensual] = useState<string>('');
  const [newBonoPuntualidad, setNewBonoPuntualidad] = useState<string>('');
  const [newBonoProductividad, setNewBonoProductividad] = useState<string>('');
  const [newBonoVentas, setNewBonoVentas] = useState<boolean>(false);
  const [newBonoVentasPorcentaje, setNewBonoVentasPorcentaje] = useState<string>('');
  const [fechaInicio, setFechaInicio] = useState<Date>(new Date());
  const [motivo, setMotivo] = useState<string>('');

  useEffect(() => {
    if (open) {
      loadEmployees();
      loadSalarioMinimo();
    }
  }, [open]);

  const loadSalarioMinimo = async () => {
    try {
      const { data, error } = await supabase
        .from('configuraciones')
        .select('valor')
        .eq('clave', 'salario_minimo')
        .maybeSingle();

      if (error) throw error;
      if (data) {
        setSalarioMinimo(parseFloat(data.valor));
      }
    } catch (error) {
      console.error('Error loading salario minimo:', error);
    }
  };

  useEffect(() => {
    if (selectedEmployeeId) {
      loadEmployeeDetails();
    }
  }, [selectedEmployeeId]);

  const loadEmployees = async () => {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('id, nombre, apellido, employee_number')
        .eq('activo', true)
        .order('nombre');

      if (error) throw error;
      setEmployees(data || []);
    } catch (error) {
      console.error('Error loading employees:', error);
      toast.error('Error al cargar empleados');
    }
  };

  const loadEmployeeDetails = async () => {
    try {
      const { data: employee, error: empError } = await supabase
        .from('employees')
        .select('*')
        .eq('id', selectedEmployeeId)
        .single();

      if (empError) throw empError;
      setSelectedEmployee(employee);

      // Cargar último ajuste salarial
      const { data: lastAdj, error: adjError } = await supabase
        .from('salary_history')
        .select('fecha')
        .eq('employee_id', selectedEmployeeId)
        .order('fecha', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (adjError) throw adjError;

      if (lastAdj) {
        setLastAdjustment(parseLocalDate(lastAdj.fecha).toLocaleDateString('es-MX'));
      } else {
        setLastAdjustment('');
      }

      // Pre-llenar con valores actuales
      setNewSalarioMensual(employee.salario_mensual.toString());
      setNewBonoPuntualidad(employee.bono_puntualidad?.toString() || '0');
      setNewBonoProductividad(employee.bono_productividad?.toString() || '0');
      setNewBonoVentas(employee.bono_ventas || false);
      setNewBonoVentasPorcentaje(employee.bono_ventas_porcentaje?.toString() || '0');
    } catch (error) {
      console.error('Error loading employee details:', error);
      toast.error('Error al cargar detalles del empleado');
    }
  };

  const handleSave = () => {
    if (!selectedEmployee || !newSalarioMensual) {
      toast.error('Completa todos los campos requeridos');
      return;
    }

    const salarioMensualNum = parseFloat(newSalarioMensual);

    // Validar salario mínimo
    if (salarioMensualNum < salarioMinimo) {
      toast.error(`El salario no puede ser menor al salario mínimo legal ($${salarioMinimo.toLocaleString('es-MX')})`);
      return;
    }

    // Validar reducción salarial sin justificación
    if (salarioMensualNum < selectedEmployee.salario_mensual && !motivo.trim()) {
      toast.error('Debes proporcionar un motivo para la reducción salarial');
      return;
    }

    // Abrir el diálogo de confirmación
    setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    if (!selectedEmployee || !user) return;

    setLoading(true);
    try {
      const salarioMensualNum = parseFloat(newSalarioMensual);

      // Determinar si es admin (aprobación inmediata) o HR (requiere aprobación)
      const { data: rolesData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id);

      const roles = rolesData?.map(r => r.role) || [];
      const isAdminUser = roles.includes('admin');

      // Estado inicial según el rol
      const estado = isAdminUser ? 'aprobado' : 'pendiente';

      // Guardar en salary_history
      const { data: historyData, error: historyError } = await supabase
        .from('salary_history')
        .insert({
          employee_id: selectedEmployee.id,
          fecha: `${fechaInicio.getFullYear()}-${String(fechaInicio.getMonth() + 1).padStart(2, '0')}-${String(fechaInicio.getDate()).padStart(2, '0')}`,
          salario_anterior: selectedEmployee.salario_mensual,
          salario_nuevo: salarioMensualNum,
          motivo: motivo || null,
          aprobado_por: isAdminUser ? user.email : null,
          aprobado_por_id: isAdminUser ? user.id : null,
          aprobado_at: isAdminUser ? new Date().toISOString() : null,
          estado: estado,
          bono_puntualidad_anterior: selectedEmployee.bono_puntualidad || 0,
          bono_productividad_anterior: selectedEmployee.bono_productividad || 0,
          bono_ventas_anterior: selectedEmployee.bono_ventas || false,
          bono_ventas_porcentaje_anterior: selectedEmployee.bono_ventas_porcentaje || 0,
          bono_puntualidad_nuevo: parseFloat(newBonoPuntualidad) || 0,
          bono_productividad_nuevo: parseFloat(newBonoProductividad) || 0,
          bono_ventas_nuevo: newBonoVentas,
          bono_ventas_porcentaje_nuevo: parseFloat(newBonoVentasPorcentaje) || 0,
        })
        .select()
        .single();

      if (historyError) throw historyError;

      // Solo aplicar cambios si es admin (aprobación inmediata)
      if (isAdminUser) {
        // Actualizar employees
        const { error: updateError } = await supabase
          .from('employees')
          .update({
            salario_mensual: salarioMensualNum,
            bono_puntualidad: parseFloat(newBonoPuntualidad) || 0,
            bono_productividad: parseFloat(newBonoProductividad) || 0,
            bono_ventas: newBonoVentas,
            bono_ventas_porcentaje: parseFloat(newBonoVentasPorcentaje) || 0,
          })
          .eq('id', selectedEmployee.id);

        if (updateError) throw updateError;

        // Actualizar nóminas futuras automáticamente
        const { error: payrollUpdateError } = await supabase.functions.invoke('update-payroll-after-change', {
          body: {
            changeType: 'salary_adjustment',
            employeeId: selectedEmployee.id,
            changeDate: `${fechaInicio.getFullYear()}-${String(fechaInicio.getMonth() + 1).padStart(2, '0')}-${String(fechaInicio.getDate()).padStart(2, '0')}`,
            salaryHistoryId: historyData.id,
          }
        });

        if (payrollUpdateError) {
          console.error('Error updating payrolls:', payrollUpdateError);
          toast.warning('Ajuste guardado, pero hubo un error al actualizar nóminas futuras');
        }

        toast.success('Ajuste salarial guardado y nóminas actualizadas');
      } else {
        toast.success('Ajuste salarial registrado. Pendiente de aprobación por administrador.');
      }

      setConfirmOpen(false);
      setOpen(false);
      resetForm();
      onSuccess();
    } catch (error) {
      console.error('Error saving salary adjustment:', error);
      toast.error('Error al guardar el ajuste salarial');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSelectedEmployeeId('');
    setSelectedEmployee(null);
    setLastAdjustment('');
    setNewSalarioMensual('');
    setNewBonoPuntualidad('');
    setNewBonoProductividad('');
    setNewBonoVentas(false);
    setNewBonoVentasPorcentaje('');
    setFechaInicio(new Date());
    setMotivo('');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          <Button className="admin-touch rounded-lg">
            <Plus className="mr-2 h-4 w-4" />
            Agregar Ajuste Salarial
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-2xl p-0 gap-0 overflow-hidden max-h-[92dvh] flex flex-col rounded-xl shadow-elev-lg">
        {/* Header */}
        <div className="bg-primary/5 border-b border-border shrink-0">
          <DialogHeader className="px-5 py-4 sm:px-6 sm:py-5 text-left">
            <DialogTitle className="text-base sm:text-lg flex items-center gap-2.5">
              <span className="flex items-center justify-center h-8 w-8 rounded-full bg-primary/10 shrink-0">
                <TrendingUp className="h-4 w-4 text-primary" />
              </span>
              Nuevo Ajuste Salarial
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm mt-1 sm:pl-[42px]">
              Registra un cambio en el esquema salarial de un empleado
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Body scrollable */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 space-y-6">
          {/* Selector de Empleado */}
          <EmployeeSearchSelect
            employees={employees}
            value={selectedEmployeeId}
            onValueChange={setSelectedEmployeeId}
            label="Nombre de Empleado"
            placeholder="Buscar empleado..."
          />

          {!selectedEmployee && (
            <div className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8 text-center">
              <User className="h-6 w-6 mx-auto text-muted-foreground/60" />
              <p className="text-sm text-muted-foreground mt-2">
                Selecciona un empleado para ver su esquema actual
              </p>
            </div>
          )}

          {/* Datos del empleado seleccionado (solo lectura) */}
          {selectedEmployee && (
            <div className="rounded-xl border border-border bg-muted/40 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border bg-muted/60">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Datos actuales
                </h3>
              </div>
              <div className="p-4 grid grid-cols-2 gap-x-4 gap-y-3.5">
                <div>
                  <Label className="text-muted-foreground text-[11px]">ID Empleado</Label>
                  <p className="text-sm font-medium tabular-nums">#{selectedEmployee.employee_number}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground text-[11px]">Fecha de Ingreso</Label>
                  <p className="text-sm font-medium tabular-nums">
                    {parseLocalDate(selectedEmployee.fecha_ingreso).toLocaleDateString('es-MX')}
                  </p>
                </div>
                <div className="col-span-2">
                  <Label className="text-muted-foreground text-[11px]">Último Ajuste Salarial</Label>
                  <p className="text-sm font-medium">
                    {lastAdjustment || 'Sin ajustes a la fecha'}
                  </p>
                </div>
                <div className="col-span-2 rounded-lg bg-card border border-border px-3 py-2.5">
                  <Label className="text-muted-foreground text-[11px]">Sueldo Mensual Actual</Label>
                  <p className="text-lg font-bold text-foreground tabular-nums">
                    ${selectedEmployee.salario_mensual.toLocaleString('es-MX')}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground text-[11px]">Bono Puntualidad</Label>
                  <p className="text-sm font-medium tabular-nums">
                    ${(selectedEmployee.bono_puntualidad || 0).toLocaleString('es-MX')}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground text-[11px]">Bono Productividad</Label>
                  <p className="text-sm font-medium tabular-nums">
                    ${(selectedEmployee.bono_productividad || 0).toLocaleString('es-MX')}
                  </p>
                </div>
                <div className="col-span-2">
                  <Label className="text-muted-foreground text-[11px]">Bono de Venta</Label>
                  <p className="text-sm font-medium">
                    {selectedEmployee.bono_ventas
                      ? `Sí (${selectedEmployee.bono_ventas_porcentaje}%)`
                      : '$0'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Nuevos valores (editables) */}
          {selectedEmployee && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Nuevo esquema salarial
                </h3>
                <div className="h-px flex-1 bg-border" />
              </div>

              <div className="space-y-2">
                <Label>Nuevo Salario Mensual *</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={newSalarioMensual}
                    onChange={(e) => setNewSalarioMensual(e.target.value)}
                    placeholder="0.00"
                    step="0.01"
                    className="pl-7 text-base font-semibold tabular-nums h-11 admin-field"
                  />
                </div>
                {parseFloat(newSalarioMensual) < salarioMinimo && newSalarioMensual && (
                  <Alert variant="destructive" className="mt-2">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription className="text-xs">
                      El salario no puede ser menor al mínimo legal (${salarioMinimo.toLocaleString('es-MX')})
                    </AlertDescription>
                  </Alert>
                )}
                {parseFloat(newSalarioMensual) < selectedEmployee.salario_mensual && newSalarioMensual && (
                  <Alert variant="destructive" className="mt-2">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription className="text-xs">
                      Reducción salarial detectada. Es obligatorio especificar el motivo.
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Bono Puntualidad</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={newBonoPuntualidad}
                    onChange={(e) => setNewBonoPuntualidad(e.target.value)}
                    placeholder="0.00"
                    step="0.01"
                    className="tabular-nums h-11 admin-field"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Bono Productividad</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={newBonoProductividad}
                    onChange={(e) => setNewBonoProductividad(e.target.value)}
                    placeholder="0.00"
                    step="0.01"
                    className="tabular-nums h-11 admin-field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>¿Tiene Bono de Venta?</Label>
                  <Select
                    value={newBonoVentas ? 'si' : 'no'}
                    onValueChange={(value) => setNewBonoVentas(value === 'si')}
                  >
                    <SelectTrigger className="h-11 admin-touch admin-field">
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
                    <Label>Porcentaje (%)</Label>
                    <Input
                      type="number"
                      inputMode="decimal"
                      value={newBonoVentasPorcentaje}
                      onChange={(e) => setNewBonoVentasPorcentaje(e.target.value)}
                      placeholder="0.00"
                      step="0.01"
                      className="tabular-nums h-11 admin-field"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label>Fecha de Inicio del Nuevo Esquema *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={"admin-touch " + (cn(
                        'w-full justify-start text-left font-normal h-11',
                        !fechaInicio && 'text-muted-foreground'
                      ))}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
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
              </div>

              <div className="space-y-2">
                <Label>Motivo del Ajuste <span className="text-muted-foreground font-normal text-xs">(opcional)</span></Label>
                <Textarea
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Describe el motivo del ajuste salarial..."
                  rows={3}
                  className="resize-none admin-field"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer sticky */}
        {selectedEmployee && (
          <div className="shrink-0 border-t border-border bg-muted/30 px-5 py-4 sm:px-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button variant="outline" onClick={() => setOpen(false)} className="w-full sm:w-auto admin-touch">
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={loading} className="w-full sm:w-auto admin-touch">
              Guardar Ajuste
            </Button>
          </div>
        )}
      </DialogContent>


      {selectedEmployee && (
        <SalaryConfirmationDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          onConfirm={handleConfirm}
          loading={loading}
          currentSalary={{
            salario_mensual: selectedEmployee.salario_mensual,
            bono_puntualidad: selectedEmployee.bono_puntualidad || 0,
            bono_productividad: selectedEmployee.bono_productividad || 0,
            bono_ventas: selectedEmployee.bono_ventas || false,
            bono_ventas_porcentaje: selectedEmployee.bono_ventas_porcentaje || 0,
          }}
          newSalary={{
            salario_mensual: parseFloat(newSalarioMensual) || 0,
            bono_puntualidad: parseFloat(newBonoPuntualidad) || 0,
            bono_productividad: parseFloat(newBonoProductividad) || 0,
            bono_ventas: newBonoVentas,
            bono_ventas_porcentaje: parseFloat(newBonoVentasPorcentaje) || 0,
          }}
        />
      )}
    </Dialog>
  );
};
