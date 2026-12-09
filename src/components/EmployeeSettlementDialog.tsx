import { readVacationHistory } from '@/lib/vacationHistory';
import { vacationBalance } from '@/lib/vacationBalance';
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { EmployeeSearchSelect } from '@/components/EmployeeSearchSelect';
import { Card, CardContent } from '@/components/ui/card';
import { CalendarIcon, Calculator, CheckCircle, Printer, FileText, AlertCircle, Plus, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { printLiquidacionPDF } from '@/lib/generateLiquidacionPDF';
import { logoClaroUrl } from '@/lib/empresa';
import { diasTrabajadosEnAnio } from '@/lib/localDate';

interface Employee {
  id: string;
  nombre: string;
  apellido: string | null;
  employee_number: number | null;
  salario_mensual: number;
  salario_diario: number | null;
  bono_puntualidad: number | null;
  bono_productividad: number | null;
  fecha_ingreso: string;
  activo: boolean;
  auth_user_id: string | null;
}

interface AdeudoItem {
  concepto: string;
  monto: number;
}

interface LiquidacionCalculation {
  salarioDiario: number;
  diasProporcionales: number;
  salarioProporcional: number;
  bonosMensuales: number;
  bonosProporcionales: number;
  diasVacaciones: number;
  vacacionesMonto: number;
  primaVacacional: number;
  aguinaldoProporcional: number;
  indemnizacion3Meses: number;
  primaAntiguedad: number;
  adeudos: number;
  adeudosDetalle: AdeudoItem[];
  total: number;
}

interface EmployeeSettlementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

const formatCurrency = (value: number) =>
  `$${value.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const EmployeeSettlementDialog = ({ open, onOpenChange, onSuccess }: EmployeeSettlementDialogProps) => {
  const { user, isAdmin } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [fechaLiquidacion, setFechaLiquidacion] = useState<Date>(new Date());
  const [calculating, setCalculating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showCalculation, setShowCalculation] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [yearsOfService, setYearsOfService] = useState(0);

  const [calc, setCalc] = useState<LiquidacionCalculation>({
    salarioDiario: 0,
    diasProporcionales: 0,
    salarioProporcional: 0,
    bonosMensuales: 0,
    bonosProporcionales: 0,
    diasVacaciones: 0,
    vacacionesMonto: 0,
    primaVacacional: 0,
    aguinaldoProporcional: 0,
    indemnizacion3Meses: 0,
    primaAntiguedad: 0,
    adeudos: 0,
    adeudosDetalle: [],
    total: 0,
  });

  useEffect(() => {
    if (open) {
      loadActiveEmployees();
      resetForm();
    }
  }, [open]);

  const resetForm = () => {
    setSelectedEmployeeId('');
    setFechaLiquidacion(new Date());
    setShowCalculation(false);
    setConfirmed(false);
    setYearsOfService(0);
    setCalc({
      salarioDiario: 0,
      diasProporcionales: 0,
      salarioProporcional: 0,
      bonosMensuales: 0,
      bonosProporcionales: 0,
      diasVacaciones: 0,
      vacacionesMonto: 0,
    primaVacacional: 0,
      aguinaldoProporcional: 0,
      indemnizacion3Meses: 0,
      primaAntiguedad: 0,
      adeudos: 0,
      adeudosDetalle: [],
      total: 0,
    });
  };

  const loadActiveEmployees = async () => {
    const { data, error } = await supabase
      .from('employees')
      .select('id, nombre, apellido, employee_number, salario_mensual, salario_diario, bono_puntualidad, bono_productividad, fecha_ingreso, activo, auth_user_id')
      .eq('activo', true)
      .order('nombre');

    if (error) {
      console.error('Error loading employees:', error);
      return;
    }
    setEmployees(data || []);
  };

  const calculateLiquidacion = async () => {
    const employee = employees.find(e => e.id === selectedEmployeeId);
    if (!employee) {
      toast.error('Selecciona un empleado');
      return;
    }

    setCalculating(true);
    try {
      const lastWorkDay = fechaLiquidacion;
      const currentYear = lastWorkDay.getFullYear();
      const currentMonth = lastWorkDay.getMonth() + 1;

      const salarioDiario = employee.salario_diario || Math.round(employee.salario_mensual / 30);
      const bonosMensuales = (employee.bono_puntualidad || 0) + (employee.bono_productividad || 0);

      // Check paid fortnights this month
      const monthStr = String(currentMonth).padStart(2, '0');
      const q1Periodo = `${currentYear}-${monthStr}-Q1`;
      const q2Periodo = `${currentYear}-${monthStr}-Q2`;

      const { data: payrollQ1 } = await supabase
        .from('payroll')
        .select('pagado')
        .eq('employee_id', selectedEmployeeId)
        .eq('periodo', q1Periodo)
        .maybeSingle();

      const { data: payrollQ2 } = await supabase
        .from('payroll')
        .select('pagado')
        .eq('employee_id', selectedEmployeeId)
        .eq('periodo', q2Periodo)
        .maybeSingle();

      const quincena1Pagada = payrollQ1?.pagado || false;
      const quincena2Pagada = payrollQ2?.pagado || false;

      // Days worked unpaid
      const dayOfMonth = lastWorkDay.getDate();
      let diasProporcionales = 0;
      if (dayOfMonth <= 15) {
        if (!quincena1Pagada) diasProporcionales = dayOfMonth;
      } else {
        if (!quincena1Pagada) diasProporcionales += 15;
        if (!quincena2Pagada) diasProporcionales += (dayOfMonth - 15);
      }

      const salarioProporcional = Math.round(salarioDiario * diasProporcionales);

      // Proportional bonuses for unpaid days
      const bonoDiario = Math.round(bonosMensuales / 30);
      const bonosProporcionales = Math.round(bonoDiario * diasProporcionales);

      const { data: vacationsData, error: vacationError } = await readVacationHistory(supabase, selectedEmployeeId);
      if (vacationError) throw vacationError;
      const balance = vacationBalance(employee.fecha_ingreso, vacationsData || [], format(lastWorkDay, 'yyyy-MM-dd'), false);
      const years = balance.years;
      setYearsOfService(years);
      const diasVacaciones = balance.settlementDays;
      const vacacionesMonto = Math.round(diasVacaciones * salarioDiario);

      // Prima vacacional: 25% sobre vacaciones proporcionales + primas adeudadas (bonos no aplicados)
      const primaVacacionalProporcional = Math.round(vacacionesMonto * 0.25);
      const { data: primasAdeudadas } = await supabase
        .from('bonuses')
        .select('monto')
        .eq('employee_id', selectedEmployeeId)
        .eq('aplicado', false)
        .like('concepto', '[VACACIONES]%');
      const primaVacacionalAdeudada = (primasAdeudadas || []).reduce(
        (sum, b) => sum + Number(b.monto), 0
      );
      const primaVacacional = Math.round(primaVacacionalProporcional + primaVacacionalAdeudada);

      const daysWorkedThisYear = diasTrabajadosEnAnio(employee.fecha_ingreso, lastWorkDay);

      const { data: payrollAguinaldo } = await supabase
        .from('payroll')
        .select('aguinaldo')
        .eq('employee_id', selectedEmployeeId)
        .eq('aguinaldo_pagado', true)
        .like('periodo', `${currentYear}-%`);

      const aguinaldoPagado = payrollAguinaldo?.reduce((sum, p) => sum + (p.aguinaldo || 0), 0) || 0;
      const aguinaldoTotal = Math.round((15 * salarioDiario * daysWorkedThisYear) / 365);
      const aguinaldoProporcional = Math.max(0, aguinaldoTotal - aguinaldoPagado);

      // Indemnización por despido (Art. 48 LFT) - siempre aplica en desvinculación
      const indemnizacion3Meses = Math.round(employee.salario_mensual * 3);

      // Prima de antigüedad (Art. 162 LFT) - siempre aplica en desvinculación
      const SALARIO_MINIMO_2025 = 278.80;
      const topeSalarioAntiguedad = SALARIO_MINIMO_2025 * 2;
      const salarioBaseAntiguedad = Math.min(salarioDiario, topeSalarioAntiguedad);
      const primaAntiguedad = Math.round(12 * salarioBaseAntiguedad * years);

      // Fetch pending advances (adeudos)
      const { data: pendingAdvances } = await supabase
        .from('advances')
        .select('monto, motivo')
        .eq('employee_id', selectedEmployeeId)
        .eq('aplicado_en_quincena', false);

      const { data: pendingDeductions } = await supabase
        .from('deductions')
        .select('monto, concepto')
        .eq('employee_id', selectedEmployeeId)
        .eq('aplicado', false);

      const adeudosDetalle: AdeudoItem[] = [];
      (pendingAdvances || []).forEach(a => {
        adeudosDetalle.push({ concepto: `Adelanto: ${a.motivo || 'Sin motivo'}`, monto: Number(a.monto) });
      });
      (pendingDeductions || []).forEach(d => {
        adeudosDetalle.push({ concepto: `Descuento: ${d.concepto}`, monto: Number(d.monto) });
      });
      const adeudosAutoTotal = adeudosDetalle.reduce((sum, a) => sum + Number(a.monto), 0);

      const total = salarioProporcional + bonosProporcionales + vacacionesMonto + primaVacacional + aguinaldoProporcional + indemnizacion3Meses + primaAntiguedad - adeudosAutoTotal;

      setCalc({
        salarioDiario,
        diasProporcionales,
        salarioProporcional,
        bonosMensuales,
        bonosProporcionales,
        diasVacaciones,
        vacacionesMonto,
        primaVacacional,
        aguinaldoProporcional,
        indemnizacion3Meses,
        primaAntiguedad,
        adeudos: adeudosAutoTotal,
        adeudosDetalle,
        total: Math.round(total),
      });

      setShowCalculation(true);
      toast.success('Cálculo de liquidación completado');
    } catch (error) {
      console.error('Error calculating liquidacion:', error);
      toast.error('Error al calcular la liquidación');
    } finally {
      setCalculating(false);
    }
  };

  const handleConfirm = async () => {
    const employee = employees.find(e => e.id === selectedEmployeeId);
    if (!employee) return;

    setLoading(true);
    try {
      const estado = isAdmin ? 'aprobado' : 'pendiente';

      const { error: insertError } = await supabase
        .from('liquidaciones')
        .insert({
          employee_id: selectedEmployeeId,
          tipo: 'desvinculacion',
          estado,
          fecha_liquidacion: format(fechaLiquidacion, 'yyyy-MM-dd'),
          salario_diario: calc.salarioDiario,
          dias_trabajados_periodo: calc.diasProporcionales,
          salario_proporcional: calc.salarioProporcional,
          dias_vacaciones_pendientes: calc.diasVacaciones,
          vacaciones_monto: calc.vacacionesMonto,
          prima_vacacional: calc.primaVacacional,
          aguinaldo_proporcional: calc.aguinaldoProporcional,
          indemnizacion_3_meses: calc.indemnizacion3Meses,
          prima_antiguedad: calc.primaAntiguedad,
          total_liquidacion: calc.total,
          comentarios: `Liquidación por desvinculación. Bonos proporcionales: ${formatCurrency(calc.bonosProporcionales)}${calc.adeudos > 0 ? `. Adeudos descontados: ${formatCurrency(calc.adeudos)} (${calc.adeudosDetalle.map(a => a.concepto).join(', ')})` : ''}`,
          created_by: user?.id,
          aprobado_at: isAdmin ? new Date().toISOString() : null,
          aprobado_por: isAdmin ? user?.id : null,
        });

      if (insertError) throw insertError;

      if (isAdmin) {
        const comentarioLiq = `[LIQUIDACIÓN ${new Date().toLocaleDateString('es-MX')}] Desvinculación. Total: ${formatCurrency(calc.total)}.`;

        await supabase
          .from('employees')
          .update({ activo: false, comentarios: comentarioLiq })
          .eq('id', selectedEmployeeId);

        // Block portal access if employee has an account
        const emp = employees.find(e => e.id === selectedEmployeeId);
        if (emp?.auth_user_id) {
          await supabase.functions.invoke('toggle-employee-access', {
            body: { employeeId: selectedEmployeeId, block: true },
          });
        }
      }

      setConfirmed(true);
      toast.success(
        isAdmin
          ? 'Liquidación procesada. Empleado marcado como inactivo.'
          : 'Liquidación enviada para aprobación.'
      );
      onSuccess();
    } catch (error: any) {
      console.error('Error processing liquidacion:', error);
      toast.error(error.message || 'Error al procesar la liquidación');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    const employee = employees.find(e => e.id === selectedEmployeeId);
    if (!employee) return;

    printLiquidacionPDF({
      employee: {
        nombre: employee.nombre,
        apellido: employee.apellido,
        fecha_ingreso: employee.fecha_ingreso,
        salario_mensual: employee.salario_mensual,
      },
      fechaLiquidacion,
      yearsOfService,
      percepciones: calc,
      comentarios: '',
      adeudos: calc.adeudos,
      adeudosDetalle: calc.adeudosDetalle,
    }, logoClaroUrl());
  };

  const selectedEmployee = employees.find(e => e.id === selectedEmployeeId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg p-0 sm:p-0 rounded-xl shadow-elev-lg">
        <DialogHeader className="p-4 sm:p-6 pb-0">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <FileText className="h-5 w-5 text-destructive" />
            Liquidar Empleado (Desvinculación)
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh] sm:max-h-[65vh] px-4 sm:px-6">
          <div className="space-y-4 pb-4">
            {/* Employee selection */}
            <div className="space-y-2">
              <Label className="text-xs sm:text-sm">Empleado</Label>
              <EmployeeSearchSelect
                employees={employees.map(e => ({
                  id: e.id,
                  nombre: e.nombre,
                  apellido: e.apellido || '',
                  employee_number: e.employee_number || 0,
                  puesto: '',
                }))}
                value={selectedEmployeeId}
                onValueChange={(id) => {
                  setSelectedEmployeeId(id);
                  setShowCalculation(false);
                  setConfirmed(false);
                }}
                disabled={confirmed}
              />
            </div>

            {/* Date picker */}
            <div className="space-y-2">
              <Label className="text-xs sm:text-sm">Fecha de liquidación (último día de trabajo)</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={"admin-touch " + (cn('w-full justify-start text-left font-normal', !fechaLiquidacion && 'text-muted-foreground'))}
                    disabled={confirmed}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {fechaLiquidacion ? format(fechaLiquidacion, 'dd MMMM yyyy', { locale: es }) : 'Seleccionar fecha'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 rounded-xl shadow-elev-lg" align="start">
                  <CalendarComponent
                    mode="single"
                    selected={fechaLiquidacion}
                    onSelect={(date) => {
                      if (date) {
                        const adjusted = new Date(date);
                        adjusted.setHours(12, 0, 0, 0);
                        setFechaLiquidacion(adjusted);
                        setShowCalculation(false);
                      }
                    }}
                    locale={es}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* Calculate button */}
            {!showCalculation && (
              <Button
                onClick={calculateLiquidacion}
                disabled={!selectedEmployeeId || calculating}
                className="w-full gap-2 admin-touch"
                variant="destructive"
              >
                <Calculator className="h-4 w-4" />
                {calculating ? 'Calculando...' : 'Calcular Liquidación'}
              </Button>
            )}

            {/* Calculation results */}
            {showCalculation && (
              <Card className="rounded-xl shadow-elev-sm">
                <CardContent className="p-3 sm:p-4 space-y-3">
                  <h3 className="font-semibold text-sm flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-destructive" />
                    Desglose de la Liquidación
                  </h3>

                  {selectedEmployee && (
                    <div className="text-xs text-muted-foreground border-b pb-2">
                      <p><strong>{selectedEmployee.nombre} {selectedEmployee.apellido || ''}</strong></p>
                      <p>Salario mensual: {formatCurrency(selectedEmployee.salario_mensual)} | Diario: {formatCurrency(calc.salarioDiario)} | Antigüedad: {yearsOfService} año{yearsOfService !== 1 ? 's' : ''}</p>
                    </div>
                  )}

                  <div className="space-y-1 text-sm">
                    <div className="text-xs font-medium text-muted-foreground mt-2 mb-1">Percepciones</div>
                    <div className="flex justify-between">
                      <span>Salario proporcional ({calc.diasProporcionales} días)</span>
                      <span className="font-medium">{formatCurrency(calc.salarioProporcional)}</span>
                    </div>
                    {calc.bonosMensuales > 0 && (
                      <div className="flex justify-between items-center">
                        <span>Proporcional bonos</span>
                        {!confirmed ? (
                          <div className="flex items-center gap-1">
                            <span className="text-muted-foreground text-xs">$</span>
                            <input
                              type="number"
                              min="0"
                              value={calc.bonosProporcionales === 0 ? '' : calc.bonosProporcionales}
                              onChange={(e) => {
                                const v = e.target.value;
                                const newBonos = v === '' ? 0 : Math.max(0, Math.round(Number(v) || 0));
                                setCalc(prev => ({
                                  ...prev,
                                  bonosProporcionales: newBonos,
                                  total: Math.round(prev.salarioProporcional + newBonos + prev.vacacionesMonto + prev.primaVacacional + prev.aguinaldoProporcional + prev.indemnizacion3Meses + prev.primaAntiguedad - prev.adeudos),
                                }));
                              }}
                              className="w-24 text-right font-medium bg-muted/50 border border-input rounded px-2 py-0.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                            />
                          </div>
                        ) : (
                          <span className="font-medium">{formatCurrency(calc.bonosProporcionales)}</span>
                        )}
                      </div>
                    )}
                    {calc.diasVacaciones > 0 && (
                      <div className="flex justify-between">
                        <span>Vacaciones [{calc.diasVacaciones} días]</span>
                        <span className="font-medium">{formatCurrency(calc.vacacionesMonto)}</span>
                      </div>
                    )}
                    {calc.primaVacacional > 0 && (
                      <div className="flex justify-between">
                        <span>Prima vacacional (25% + adeudos)</span>
                        <span className="font-medium">{formatCurrency(calc.primaVacacional)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Aguinaldo proporcional</span>
                      <span className="font-medium">{formatCurrency(calc.aguinaldoProporcional)}</span>
                    </div>

                    <div className="text-xs font-medium text-destructive mt-3 mb-1">Indemnización (Art. 48 y 162 LFT)</div>
                    <div className="flex justify-between">
                      <span>Indemnización constitucional (3 meses)</span>
                      <span className="font-medium">{formatCurrency(calc.indemnizacion3Meses)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Prima de antigüedad (12 días/año)</span>
                      <span className="font-medium">{formatCurrency(calc.primaAntiguedad)}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Tope salarial: 2x salario mínimo ($557.60/día)
                    </div>

                    {/* Adeudos section - always show so manual ones can be added */}
                    <div className="text-xs font-medium text-destructive mt-3 mb-1">Deducciones / Adeudos</div>
                    {calc.adeudosDetalle.map((a, i) => (
                      <div key={i} className="flex justify-between items-center text-xs text-muted-foreground gap-1">
                        <span className="truncate flex-1">{a.concepto}</span>
                        {!confirmed && a.concepto.startsWith('Manual:') ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCalc(prev => {
                                const newDetalle = prev.adeudosDetalle.filter((_, idx) => idx !== i);
                                const newTotal = newDetalle.reduce((s, x) => s + Number(x.monto), 0);
                                return {
                                  ...prev,
                                  adeudosDetalle: newDetalle,
                                  adeudos: newTotal,
                                  total: Math.round(prev.salarioProporcional + prev.bonosProporcionales + prev.vacacionesMonto + prev.aguinaldoProporcional + prev.indemnizacion3Meses + prev.primaAntiguedad - newTotal),
                                };
                              });
                            }}
                            className="text-destructive hover:text-destructive/80 p-0.5"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        ) : null}
                        <span className="whitespace-nowrap">-{formatCurrency(a.monto)}</span>
                      </div>
                    ))}
                    {!confirmed && (
                      <div className="flex items-center gap-1 mt-1">
                        <Input
                          placeholder="Concepto"
                          id="liquidacion-manual-adeudo-concepto"
                          className="h-7 text-xs flex-1"
                        />
                        <Input
                          placeholder="Monto"
                          type="number"
                          min="1"
                          id="liquidacion-manual-adeudo-monto"
                          className="h-7 text-xs w-20"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 shrink-0"
                          onClick={() => {
                            const cInput = document.getElementById('liquidacion-manual-adeudo-concepto') as HTMLInputElement;
                            const mInput = document.getElementById('liquidacion-manual-adeudo-monto') as HTMLInputElement;
                            const concepto = cInput?.value?.trim();
                            const monto = Math.round(Number(mInput?.value) || 0);
                            if (!concepto || monto <= 0) {
                              toast.error('Ingresa concepto y monto válido');
                              return;
                            }
                            setCalc(prev => {
                              const newDetalle = [...prev.adeudosDetalle, { concepto: `Manual: ${concepto}`, monto }];
                              const newTotal = newDetalle.reduce((s, x) => s + Number(x.monto), 0);
                              return {
                                ...prev,
                                adeudosDetalle: newDetalle,
                                adeudos: newTotal,
                                total: Math.round(prev.salarioProporcional + prev.bonosProporcionales + prev.vacacionesMonto + prev.aguinaldoProporcional + prev.indemnizacion3Meses + prev.primaAntiguedad - newTotal),
                              };
                            });
                            cInput.value = '';
                            mInput.value = '';
                          }}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                    {calc.adeudos > 0 && (
                      <div className="flex justify-between items-center font-medium text-destructive">
                        <span>Total adeudos</span>
                        <span>-{formatCurrency(calc.adeudos)}</span>
                      </div>
                    )}

                    <div className="flex justify-between pt-2 border-t font-bold text-base">
                      <span>NETO A PAGAR</span>
                      <span className={calc.total < 0 ? "text-destructive" : "text-primary"}>
                        {calc.total < 0 ? `-${formatCurrency(Math.abs(calc.total))}` : formatCurrency(calc.total)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Warning for HR users */}
            {showCalculation && !confirmed && !isAdmin && (
              <div className="flex items-start gap-3 p-3 bg-warm/10 border border-warm/30 rounded-xl">
                <AlertCircle className="h-5 w-5 text-warm flex-shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-warm">Requiere aprobación</p>
                  <p className="text-warm text-xs">Un administrador debe aprobar esta liquidación.</p>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>

        <DialogFooter className="p-4 sm:p-6 pt-2 gap-2 flex-col sm:flex-row">
          {showCalculation && !confirmed && (
            <Button
              onClick={handleConfirm}
              disabled={loading}
              className="w-full sm:w-auto gap-2 admin-touch"
              variant="destructive"
            >
              <CheckCircle className="h-4 w-4" />
              {loading ? 'Procesando...' : 'Confirmar Liquidación'}
            </Button>
          )}
          {confirmed && (
            <Button
              onClick={handlePrint}
              className="w-full sm:w-auto gap-2 admin-touch"
              variant="outline"
            >
              <Printer className="h-4 w-4" />
              Imprimir PDF
            </Button>
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="w-full sm:w-auto admin-touch">
            {confirmed ? 'Cerrar' : 'Cancelar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EmployeeSettlementDialog;
