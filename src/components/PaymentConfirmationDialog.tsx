import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TrendingDown, Minus, Calendar, Gift, Check, Edit2, Sparkles, User, AlertTriangle, DollarSign, Clock, UserX } from 'lucide-react';
import { useState, useEffect } from 'react';
import { parseLocalDate } from '@/lib/localDate';

interface Advance {
  id: string;
  monto: number;
  fecha: string;
  motivo: string | null;
  created_by_email?: string | null;
}

interface Deduction {
  id: string;
  monto: number;
  fecha: string;
  concepto: string;
  created_by_email?: string | null;
}

interface CompensationExtra {
  id: string;
  monto: number;
  fecha: string;
  concepto: string;
  created_by_email?: string | null;
}

interface ExcludedBonusesInfo {
  puntualidad: boolean;
  productividad: boolean;
  montoPuntualidad: number;
  montoProductividad: number;
  pctPuntualidad?: number;
  pctProductividad?: number;
  comentarioPuntualidad?: string;
  comentarioProductividad?: string;
}

interface AttendanceIncident {
  fecha: string;
  tipo: 'ausencia' | 'retardo';
  detalle?: string;
  montoDescontado?: number;
}

interface SalaryBreakdown {
  salarioQuincenal: number;
  bonoPuntualidad: number;
  bonoProductividad: number;
  isQ2: boolean;
  diasTrabajados?: number;
  diasEsperados?: number;
  salarioDiario?: number;
  salarioMensual?: number;
  diasVacaciones?: number;
  comentarios?: string | null;
}

interface PaymentConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (aguinaldoAmount?: number) => void;
  employeeName: string;
  totalAmount: number;
  advances: Advance[];
  deductions: Deduction[];
  compensationExtras?: CompensationExtra[];
  loading?: boolean;
  aguinaldo?: number;
  aguinaldoPagado?: boolean;
  showAguinaldo?: boolean;
  onPayAguinaldoOnly?: (amount: number) => void;
  excludedBonuses?: ExcludedBonusesInfo;
  salaryBreakdown?: SalaryBreakdown;
  attendanceIncidents?: AttendanceIncident[];
}

export const PaymentConfirmationDialog = ({
  open,
  onOpenChange,
  onConfirm,
  employeeName,
  totalAmount,
  advances,
  deductions,
  compensationExtras = [],
  loading = false,
  aguinaldo = 0,
  aguinaldoPagado = false,
  showAguinaldo = false,
  onPayAguinaldoOnly,
  excludedBonuses,
  salaryBreakdown,
  attendanceIncidents = [],
}: PaymentConfirmationDialogProps) => {
  const totalAdvances = advances.reduce((sum, a) => sum + Number(a.monto), 0);
  const totalDeductions = deductions.reduce((sum, d) => sum + Number(d.monto), 0);
  const totalCompensations = compensationExtras.reduce((sum, c) => sum + Number(c.monto), 0);

  const formatCompensationLabel = (concepto: string) => {
    return concepto.replace(/^\[(COMPENSACIÓN|VACACIONES)\]\s*/i, '').trim() || 'Compensación Extra';
  };

  const [editingAguinaldo, setEditingAguinaldo] = useState(false);
  const [aguinaldoAmount, setAguinaldoAmount] = useState(aguinaldo);

  useEffect(() => {
    setAguinaldoAmount(aguinaldo);
    setEditingAguinaldo(false);
  }, [aguinaldo, open]);

  const formatDate = (dateString: string) => {
    const date = parseLocalDate(dateString);
    return date.toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const handleConfirm = () => {
    onConfirm(showAguinaldo ? aguinaldoAmount : undefined);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex flex-col sm:max-w-2xl p-0 gap-0 sm:p-0 rounded-xl shadow-elev-lg">
        {/* Header fijo */}
        <DialogHeader className="px-4 pt-4 pb-3 sm:px-6 sm:pt-6 border-b border-border flex-shrink-0">
          <DialogTitle className="text-lg sm:text-xl">Confirmar Pago</DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Revisa los detalles antes de marcar como pagado
          </DialogDescription>
        </DialogHeader>

        {/* Contenido scrollable */}
        <ScrollArea className="flex-1 overflow-auto">
          <div className="px-4 py-3 sm:px-6 sm:py-4 space-y-4">
            {/* Resumen principal */}
            <div className="flex flex-col gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">Empleado</p>
                  <p className="text-sm sm:text-base font-semibold truncate">{employeeName}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-xs text-muted-foreground">Total</p>
                  <p className="text-lg sm:text-xl font-bold text-primary">
                    ${totalAmount.toLocaleString('es-MX')}
                  </p>
                </div>
              </div>
            </div>

            {/* Desglose de salario — narrativa: empezamos con la quincena completa, luego restamos/sumamos */}
            {salaryBreakdown && (() => {
              const dias = salaryBreakdown.diasTrabajados ?? 0;
              const esperados = salaryBreakdown.diasEsperados ?? 15;
              // Inferir salario diario si no viene explícito
              const salarioDiario = salaryBreakdown.salarioDiario
                ?? (dias > 0 ? Math.round(salaryBreakdown.salarioQuincenal / dias) : 0);
              // Quincena íntegra (siempre 15 días como punto de partida narrativo).
              // PRIORIDAD: salario_mensual / 2 (regla de negocio); fallback a salarioDiario * 15.
              const QUINCENA_ESTANDAR = 15;
              const quincenaCompleta = salaryBreakdown.salarioMensual && salaryBreakdown.salarioMensual > 0
                ? Math.round(salaryBreakdown.salarioMensual / 2)
                : Math.round(salarioDiario * QUINCENA_ESTANDAR);
              // Días no cubiertos por contrato (ingreso o baja a media quincena)
              const diasNoCubiertosPorContrato = Math.max(0, QUINCENA_ESTANDAR - esperados);
              const montoNoCubiertoContrato = Math.round(salarioDiario * diasNoCubiertosPorContrato);
              // Inasistencias dentro del periodo esperado
              const diasAusencias = Math.max(0, esperados - dias);
              const montoAusencias = Math.round(salarioDiario * diasAusencias);
              const hayAjustes = diasNoCubiertosPorContrato > 0 || diasAusencias > 0;

              return (
                <div className="space-y-1.5">
                  {/* Quincena base completa (siempre la quincena íntegra para la narrativa) */}
                  <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-muted/30">
                    <div className="flex items-center gap-1.5">
                      <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">
                        Quincena base ({QUINCENA_ESTANDAR} días)
                      </span>
                    </div>
                    <span className="font-semibold text-xs">
                      ${quincenaCompleta.toLocaleString('es-MX')}
                    </span>
                  </div>

                  {/* Días no cubiertos por contrato (ingreso/baja a media quincena) */}
                  {diasNoCubiertosPorContrato > 0 && (
                    <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 text-blue-600" />
                        <span className="text-xs text-blue-700 dark:text-blue-300">
                          Días no cubiertos por contrato ({diasNoCubiertosPorContrato})
                        </span>
                      </div>
                      <span className="font-semibold text-xs text-blue-700 dark:text-blue-300">
                        -${montoNoCubiertoContrato.toLocaleString('es-MX')}
                      </span>
                    </div>
                  )}

                  {/* Inasistencias dentro del periodo esperado */}
                  {diasAusencias > 0 && (
                    <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-warm/10 border border-warm/30">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 text-warm" />
                        <span className="text-xs text-warm">
                          Inasistencias ({diasAusencias} {diasAusencias === 1 ? 'día' : 'días'})
                        </span>
                      </div>
                      <span className="font-semibold text-xs text-warm">
                        -${montoAusencias.toLocaleString('es-MX')}
                      </span>
                    </div>
                  )}

                  {/* Subtotal salario neto antes de bonos */}
                  {hayAjustes && (
                    <div className="flex items-center justify-between px-2 py-1 border-t border-dashed border-border/60 mt-1">
                      <span className="text-[11px] text-muted-foreground italic">Subtotal salario</span>
                      <span className="text-[11px] font-medium">
                        ${salaryBreakdown.salarioQuincenal.toLocaleString('es-MX')}
                      </span>
                    </div>
                  )}

                  {/* Días de vacaciones — informativo, ya cuentan como trabajados */}
                  {(salaryBreakdown.diasVacaciones ?? 0) > 0 && (
                    <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-purple-700 dark:text-purple-300">
                          🌴 Días de vacaciones ({salaryBreakdown.diasVacaciones}) — pagados como trabajados
                        </span>
                      </div>
                      <span className="text-[10px] text-purple-700 dark:text-purple-300 italic">
                        sin descuento
                      </span>
                    </div>
                  )}

                  {salaryBreakdown.comentarios && (
                    <div className="px-2 py-1.5 rounded-lg bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800">
                      <p className="text-[10px] text-blue-700 dark:text-blue-300 italic">
                        📝 {salaryBreakdown.comentarios}
                      </p>
                    </div>
                  )}

                  {salaryBreakdown.isQ2 && salaryBreakdown.bonoPuntualidad > 0 && (
                    <div className={`flex items-center justify-between px-2 py-1.5 rounded-lg ${excludedBonuses && !excludedBonuses.puntualidad ? 'bg-warm/10' : 'bg-primary/10'}`}>
                      <span className={`text-xs ${excludedBonuses && !excludedBonuses.puntualidad ? 'text-warm line-through' : 'text-primary'}`}>
                        B. Puntualidad
                      </span>
                      <span className={`font-semibold text-xs ${excludedBonuses && !excludedBonuses.puntualidad ? 'text-warm' : 'text-primary'}`}>
                        {excludedBonuses && !excludedBonuses.puntualidad
                          ? `-$${excludedBonuses.montoPuntualidad.toLocaleString('es-MX')}`
                          : `+$${salaryBreakdown.bonoPuntualidad.toLocaleString('es-MX')}`
                        }
                      </span>
                    </div>
                  )}
                  {salaryBreakdown.isQ2 && salaryBreakdown.bonoProductividad > 0 && (
                    <div className={`flex items-center justify-between px-2 py-1.5 rounded-lg ${excludedBonuses && !excludedBonuses.productividad ? 'bg-warm/10' : 'bg-primary/10'}`}>
                      <span className={`text-xs ${excludedBonuses && !excludedBonuses.productividad ? 'text-warm line-through' : 'text-primary'}`}>
                        B. Productividad
                      </span>
                      <span className={`font-semibold text-xs ${excludedBonuses && !excludedBonuses.productividad ? 'text-warm' : 'text-primary'}`}>
                        {excludedBonuses && !excludedBonuses.productividad
                          ? `-$${excludedBonuses.montoProductividad.toLocaleString('es-MX')}`
                          : `+$${salaryBreakdown.bonoProductividad.toLocaleString('es-MX')}`
                        }
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Incidencias de asistencia */}
            {attendanceIncidents.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <UserX className="h-4 w-4 text-destructive flex-shrink-0" />
                    <h3 className="font-semibold text-sm">Incidencias de Asistencia</h3>
                  </div>
                  <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30 text-xs">
                    {attendanceIncidents.length} incidencia{attendanceIncidents.length > 1 ? 's' : ''}
                  </Badge>
                </div>
                <div className="space-y-1.5">
                  {attendanceIncidents.map((incident, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-lg bg-destructive/10 border border-destructive/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            {incident.tipo === 'retardo' ? (
                              <Clock className="h-3 w-3 text-warm flex-shrink-0" />
                            ) : (
                              <UserX className="h-3 w-3 text-destructive flex-shrink-0" />
                            )}
                            <p className="text-xs font-medium text-destructive">
                              {incident.tipo === 'retardo' ? 'Retardo' : 'Inasistencia'} — {incident.fecha}
                            </p>
                          </div>
                          {incident.detalle && (
                            <p className="text-[10px] text-destructive mt-0.5 ml-[18px]">
                              {incident.detalle}
                            </p>
                          )}
                        </div>
                        {incident.montoDescontado != null && incident.montoDescontado > 0 && incident.tipo === 'ausencia' && (
                          <span className="text-[10px] font-medium text-muted-foreground italic flex-shrink-0">
                            ya descontado arriba
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bonos descontados por incidencia */}
            {excludedBonuses && (!excludedBonuses.puntualidad || !excludedBonuses.productividad) && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-warm flex-shrink-0" />
                  <h3 className="font-semibold text-sm">Bonos descontados</h3>
                </div>
                <div className="space-y-1.5">
                  {!excludedBonuses.puntualidad && excludedBonuses.montoPuntualidad > 0 && (
                    <div className="p-2 rounded-lg bg-warm/10 border border-warm/30">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-warm">
                            Bono de Puntualidad {excludedBonuses.pctPuntualidad && excludedBonuses.pctPuntualidad < 100 ? `(${excludedBonuses.pctPuntualidad}%)` : ''}
                          </p>
                          <p className="text-[10px] text-warm mt-0.5">
                            Falta injustificada registrada durante mes en curso
                          </p>
                          {excludedBonuses.comentarioPuntualidad && (
                            <p className="text-[10px] text-warm mt-1 italic">
                              "{excludedBonuses.comentarioPuntualidad}"
                            </p>
                          )}
                        </div>
                        <span className="text-sm font-bold text-warm bg-warm/10 px-2 py-0.5 rounded flex-shrink-0">
                          -${excludedBonuses.montoPuntualidad.toLocaleString('es-MX')}
                        </span>
                      </div>
                    </div>
                  )}
                  {!excludedBonuses.productividad && excludedBonuses.montoProductividad > 0 && (
                    <div className="p-2 rounded-lg bg-warm/10 border border-warm/30">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-warm">
                            Bono de Productividad {excludedBonuses.pctProductividad && excludedBonuses.pctProductividad < 100 ? `(${excludedBonuses.pctProductividad}%)` : ''}
                          </p>
                          <p className="text-[10px] text-warm mt-0.5">
                            Bono descontado por productividad no alcanzada: venta negada, retirarse sin avisar, falta injustificada, productos de baja calidad, etc.
                          </p>
                          {excludedBonuses.comentarioProductividad && (
                            <p className="text-[10px] text-warm mt-1 italic">
                              "{excludedBonuses.comentarioProductividad}"
                            </p>
                          )}
                        </div>
                        <span className="text-sm font-bold text-warm bg-warm/10 px-2 py-0.5 rounded flex-shrink-0">
                          -${excludedBonuses.montoProductividad.toLocaleString('es-MX')}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Sección de Aguinaldo */}
            {showAguinaldo && aguinaldo > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Gift className="h-4 w-4 text-warm flex-shrink-0" />
                    <h3 className="font-semibold text-sm">Aguinaldo</h3>
                  </div>
                  {aguinaldoPagado ? (
                    <Badge className="bg-primary text-xs">
                      <Check className="mr-1 h-3 w-3" />
                      Pagado
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="bg-warm/10 text-warm border-warm/30 text-xs">
                      Pendiente
                    </Badge>
                  )}
                </div>

                {!aguinaldoPagado && (
                  <div className="p-3 rounded-lg bg-warm/10 border border-warm/30">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <p className="text-xs text-warm">
                        Monto calculado:
                      </p>
                      {!editingAguinaldo ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingAguinaldo(true)}
                          className="text-warm hover:text-warm h-7 px-2 text-xs"
                        >
                          <Edit2 className="h-3 w-3 mr-1" />
                          Editar
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingAguinaldo(false)}
                          className="text-warm hover:text-warm h-7 px-2 text-xs"
                        >
                          <Check className="h-3 w-3 mr-1" />
                          OK
                        </Button>
                      )}
                    </div>

                    {editingAguinaldo ? (
                      <div className="space-y-1">
                        <Label htmlFor="aguinaldo-amount" className="text-warm text-xs">
                          Monto del aguinaldo
                        </Label>
                        <Input
                          id="aguinaldo-amount"
                          type="number"
                          value={aguinaldoAmount === 0 ? '' : aguinaldoAmount}
                          onChange={(e) => { const v = e.target.value; setAguinaldoAmount(v === '' ? 0 : Number(v) || 0); }}
                          onBlur={() => { if (!aguinaldoAmount || aguinaldoAmount < 0) setAguinaldoAmount(0); }}
                          className="bg-white dark:bg-background h-8 text-sm"
                        />
                      </div>
                    ) : (
                      <p className="text-xl font-bold text-warm">
                        ${aguinaldoAmount.toLocaleString('es-MX')}
                      </p>
                    )}

                    <p className="text-[10px] sm:text-xs text-warm mt-2">
                      El aguinaldo se incluirá en el total a pagar.
                    </p>

                    {onPayAguinaldoOnly && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onPayAguinaldoOnly(aguinaldoAmount)}
                        disabled={loading}
                        className="mt-2 border-warm/30 text-warm hover:bg-warm/10 h-8 text-xs w-full"
                      >
                        <Gift className="mr-1.5 h-3.5 w-3.5" />
                        Pagar Solo Aguinaldo
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}


            {/* Sección de Compensaciones Extras */}
            {compensationExtras.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-purple-600 flex-shrink-0" />
                    <h3 className="font-semibold text-sm">Compensaciones</h3>
                  </div>
                  <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-xs">
                    ${totalCompensations.toLocaleString('es-MX')}
                  </Badge>
                </div>
                <div className="space-y-1.5">
                  {compensationExtras.map((comp) => (
                    <div
                      key={comp.id}
                      className="p-2 rounded-lg bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-purple-900 dark:text-purple-100 break-words">
                            {formatCompensationLabel(comp.concepto)}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[10px] text-purple-600 dark:text-purple-400">
                            <span className="flex items-center gap-0.5">
                              <Calendar className="h-2.5 w-2.5" />
                              {formatDate(comp.fecha)}
                            </span>
                            {comp.created_by_email && (
                              <span className="flex items-center gap-0.5 truncate max-w-[100px]">
                                <User className="h-2.5 w-2.5 flex-shrink-0" />
                                <span className="truncate">{comp.created_by_email}</span>
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-sm font-bold text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-900/50 px-2 py-0.5 rounded flex-shrink-0">
                          +${Number(comp.monto).toLocaleString('es-MX')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Adelantos Aplicados */}
            {advances.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Minus className="h-4 w-4 text-warm flex-shrink-0" />
                    <h3 className="font-semibold text-sm">Adelantos</h3>
                  </div>
                  <Badge variant="outline" className="bg-warm/10 text-warm border-warm/30 text-xs">
                    ${totalAdvances.toLocaleString('es-MX')}
                  </Badge>
                </div>
                <div className="space-y-1.5">
                  {advances.map((advance) => (
                    <div
                      key={advance.id}
                      className="p-2 rounded-lg bg-warm/10 border border-warm/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-warm break-words">
                            {advance.motivo || 'Sin motivo especificado'}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[10px] text-warm">
                            <span className="flex items-center gap-0.5">
                              <Calendar className="h-2.5 w-2.5" />
                              {formatDate(advance.fecha)}
                            </span>
                            {advance.created_by_email && (
                              <span className="flex items-center gap-0.5 truncate max-w-[100px]">
                                <User className="h-2.5 w-2.5 flex-shrink-0" />
                                <span className="truncate">{advance.created_by_email}</span>
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-sm font-bold text-warm bg-warm/10 px-2 py-0.5 rounded flex-shrink-0">
                          -${Number(advance.monto).toLocaleString('es-MX')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Descuentos Aplicados */}
            {deductions.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <TrendingDown className="h-4 w-4 text-destructive flex-shrink-0" />
                    <h3 className="font-semibold text-sm">Descuentos</h3>
                  </div>
                  <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30 text-xs">
                    ${totalDeductions.toLocaleString('es-MX')}
                  </Badge>
                </div>
                <div className="space-y-1.5">
                  {deductions.map((deduction) => (
                    <div
                      key={deduction.id}
                      className="p-2 rounded-lg bg-destructive/10 border border-destructive/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-destructive break-words">
                            {deduction.concepto}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[10px] text-destructive">
                            <span className="flex items-center gap-0.5">
                              <Calendar className="h-2.5 w-2.5" />
                              {formatDate(deduction.fecha)}
                            </span>
                            {deduction.created_by_email && (
                              <span className="flex items-center gap-0.5 truncate max-w-[100px]">
                                <User className="h-2.5 w-2.5 flex-shrink-0" />
                                <span className="truncate">{deduction.created_by_email}</span>
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-sm font-bold text-destructive bg-destructive/10 px-2 py-0.5 rounded flex-shrink-0">
                          -${Number(deduction.monto).toLocaleString('es-MX')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Sin novedades */}
            {advances.length === 0 && deductions.length === 0 && compensationExtras.length === 0 && (!showAguinaldo || aguinaldo === 0) && (
              <div className="text-center py-4 text-muted-foreground">
                <p className="text-xs">No hay novedades aplicadas en este período</p>
              </div>
            )}

            <Separator />

            <div className="bg-muted/30 rounded-lg p-3">
              <p className="text-xs text-muted-foreground">
                Al confirmar, se marcará este pago como completado con fecha de hoy.
              </p>
            </div>
          </div>
        </ScrollArea>

        {/* Footer fijo con botones */}
        <div className="flex flex-col-reverse sm:flex-row gap-2 p-4 sm:p-6 border-t border-border bg-background flex-shrink-0">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
            className="w-full sm:w-auto h-10 admin-touch"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={loading}
            className="w-full sm:flex-1 h-10 admin-touch"
          >
            {loading ? 'Procesando...' : 'Confirmar Pago'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
