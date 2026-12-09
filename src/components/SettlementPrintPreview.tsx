import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Printer, X } from 'lucide-react';
import { escapeHtml } from '@/lib/escapeHtml';
import { parseLocalDate } from '@/lib/localDate';

interface SettlementData {
  employee: {
    nombre: string;
    apellido: string | null;
    employee_number: number | null;
    salario_mensual: number;
    fecha_ingreso: string;
  };
  tipoLiquidacion: 'renuncia' | 'desvinculacion';
  calculation: {
    salarioDiario: number;
    diasTrabajadosPeriodo: number;
    salarioProporcional: number;
    diasVacacionesPendientes: number;
    vacacionesMonto: number;
    aguinaldoProporcional: number;
    indemnizacion3Meses: number;
    primaAntiguedad: number;
    total: number;
  };
  paidStatus: {
    vacacionesPagadas: number;
    diasVacacionesTomados: number;
    aguinaldoPagado: number;
    quincena1Pagada: boolean;
    quincena2Pagada: boolean;
  };
  yearsOfService: number;
  comentarios: string;
}

interface SettlementPrintPreviewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: SettlementData;
}

const SettlementPrintPreview = ({ open, onOpenChange, data }: SettlementPrintPreviewProps) => {
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    const printContent = printRef.current;
    if (!printContent) return;

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const styles = `
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', Arial, sans-serif; padding: 20px; color: #1a1a1a; }
        .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 15px; margin-bottom: 20px; }
        .header h1 { font-size: 22px; margin-bottom: 5px; }
        .header p { font-size: 12px; color: #666; }
        .section { margin-bottom: 20px; }
        .section-title { font-size: 14px; font-weight: bold; background: #f0f0f0; padding: 8px 12px; margin-bottom: 10px; border-left: 4px solid #333; }
        .row { display: flex; justify-content: space-between; padding: 6px 12px; border-bottom: 1px solid #eee; }
        .row:last-child { border-bottom: none; }
        .row .label { color: #555; }
        .row .value { font-weight: 600; }
        .total-section { background: #1a1a1a; color: white; padding: 15px; margin-top: 20px; }
        .total-section .row { border-bottom: none; }
        .total-section .label { color: #ccc; font-size: 16px; }
        .total-section .value { font-size: 24px; }
        .employee-info { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 10px; background: #f9f9f9; border-radius: 8px; }
        .employee-info .item { padding: 5px 0; }
        .employee-info .item-label { font-size: 11px; color: #888; text-transform: uppercase; }
        .employee-info .item-value { font-size: 14px; font-weight: 500; }
        .badge { display: inline-block; padding: 4px 10px; border-radius: 12px; font-size: 11px; font-weight: 600; }
        .badge-renuncia { background: #e0f2fe; color: #0369a1; }
        .badge-desvinculacion { background: #fee2e2; color: #dc2626; }
        .notes { background: #fffbeb; border: 1px solid #fbbf24; padding: 12px; border-radius: 8px; font-size: 12px; }
        .footer { margin-top: 40px; display: flex; justify-content: space-between; }
        .signature { width: 200px; text-align: center; }
        .signature-line { border-top: 1px solid #333; margin-top: 50px; padding-top: 5px; font-size: 11px; }
        .paid-badge { display: inline-block; padding: 2px 6px; background: #dcfce7; color: #166534; border-radius: 4px; font-size: 10px; margin-left: 8px; }
        @media print { body { padding: 0; } }
      </style>
    `;

    const today = new Date().toLocaleDateString('es-MX', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });

    const formatCurrency = (value: number) => `$${value.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Finiquito - ${escapeHtml(data.employee.nombre)} ${escapeHtml(data.employee.apellido || '')}</title>
          ${styles}
        </head>
        <body>
          <div class="header">
            <h1>FINIQUITO / LIQUIDACIÓN</h1>
            <p>Documento generado el ${today}</p>
          </div>

          <div class="section">
            <div class="section-title">DATOS DEL EMPLEADO</div>
            <div class="employee-info">
              <div class="item">
                <div class="item-label">Nombre completo</div>
                <div class="item-value">${escapeHtml(data.employee.nombre)} ${escapeHtml(data.employee.apellido || '')}</div>
              </div>
              <div class="item">
                <div class="item-label">No. Empleado</div>
                <div class="item-value">#${data.employee.employee_number || 'N/A'}</div>
              </div>
              <div class="item">
                <div class="item-label">Fecha de ingreso</div>
                <div class="item-value">${parseLocalDate(data.employee.fecha_ingreso).toLocaleDateString('es-MX')}</div>
              </div>
              <div class="item">
                <div class="item-label">Antigüedad</div>
                <div class="item-value">${data.yearsOfService} año${data.yearsOfService !== 1 ? 's' : ''}</div>
              </div>
              <div class="item">
                <div class="item-label">Salario mensual</div>
                <div class="item-value">${formatCurrency(data.employee.salario_mensual)}</div>
              </div>
              <div class="item">
                <div class="item-label">Tipo de separación</div>
                <div class="item-value">
                  <span class="badge ${data.tipoLiquidacion === 'renuncia' ? 'badge-renuncia' : 'badge-desvinculacion'}">
                    ${data.tipoLiquidacion === 'renuncia' ? 'Renuncia Voluntaria' : 'Desvinculación'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="section">
            <div class="section-title">DESGLOSE DE CONCEPTOS</div>
            
            <div class="row">
              <span class="label">Salario diario</span>
              <span class="value">${formatCurrency(data.calculation.salarioDiario)}</span>
            </div>
            <div class="row">
              <span class="label">Días trabajados sin pagar</span>
              <span class="value">${data.calculation.diasTrabajadosPeriodo} días</span>
            </div>
            <div class="row" style="background: #f9f9f9;">
              <span class="label"><strong>Salario proporcional</strong></span>
              <span class="value">${formatCurrency(data.calculation.salarioProporcional)}</span>
            </div>
          </div>

          <div class="section">
            <div class="section-title">VACACIONES</div>
            ${data.paidStatus.diasVacacionesTomados > 0 ? `
              <div class="row" style="font-size: 12px; color: #666;">
                <span class="label">Días de vacaciones tomados este año</span>
                <span class="value">${data.paidStatus.diasVacacionesTomados} días</span>
              </div>
            ` : ''}
            <div class="row">
              <span class="label">Días de vacaciones pendientes</span>
              <span class="value">${data.calculation.diasVacacionesPendientes} días</span>
            </div>
            <div class="row" style="background: #f9f9f9;">
              <span class="label"><strong>Pago vacaciones</strong></span>
              <span class="value">${formatCurrency(data.calculation.vacacionesMonto)}</span>
            </div>
          </div>

          <div class="section">
            <div class="section-title">AGUINALDO</div>
            ${data.paidStatus.aguinaldoPagado > 0 ? `
              <div class="row" style="font-size: 12px; color: #666;">
                <span class="label">Aguinaldo ya pagado este año</span>
                <span class="value">${formatCurrency(data.paidStatus.aguinaldoPagado)}</span>
              </div>
            ` : ''}
            <div class="row" style="background: #f9f9f9;">
              <span class="label"><strong>Aguinaldo proporcional pendiente</strong></span>
              <span class="value">${formatCurrency(data.calculation.aguinaldoProporcional)}</span>
            </div>
          </div>

          ${data.tipoLiquidacion === 'desvinculacion' ? `
            <div class="section">
              <div class="section-title">INDEMNIZACIÓN POR DESPIDO</div>
              <div class="row">
                <span class="label">Indemnización constitucional (3 meses - Art. 48 LFT)</span>
                <span class="value">${formatCurrency(data.calculation.indemnizacion3Meses)}</span>
              </div>
              <div class="row">
                <span class="label">Prima de antigüedad (12 días/año - Art. 162 LFT)</span>
                <span class="value">${formatCurrency(data.calculation.primaAntiguedad)}</span>
              </div>
              <div class="row" style="font-size: 11px; color: #666;">
                <span class="label">Tope salarial: 2x salario mínimo ($557.60/día)</span>
                <span class="value"></span>
              </div>
            </div>
          ` : `
            <div class="section">
              <div class="section-title">PRIMA DE ANTIGÜEDAD (Art. 162 LFT)</div>
              ${data.yearsOfService >= 15 ? `
                <div class="row">
                  <span class="label">Prima de antigüedad (12 días/año - 15+ años servicio)</span>
                  <span class="value">${formatCurrency(data.calculation.primaAntiguedad)}</span>
                </div>
                <div class="row" style="font-size: 11px; color: #666;">
                  <span class="label">Tope salarial: 2x salario mínimo ($557.60/día)</span>
                  <span class="value"></span>
                </div>
              ` : `
                <div class="row" style="background: #f5f5f5; padding: 12px;">
                  <span class="label" style="color: #666;">
                    <strong>No aplica</strong> - Según Art. 162 LFT, la prima de antigüedad en renuncia voluntaria 
                    solo corresponde a trabajadores con 15 o más años de servicio. 
                    <br><span style="font-size: 10px;">Antigüedad actual: ${data.yearsOfService} año${data.yearsOfService !== 1 ? 's' : ''}</span>
                  </span>
                  <span class="value">$0.00</span>
                </div>
              `}
            </div>
          `}

          <div class="total-section">
            <div class="row">
              <span class="label">TOTAL A PAGAR</span>
              <span class="value">${formatCurrency(data.calculation.total)}</span>
            </div>
          </div>

          ${data.comentarios ? `
            <div class="section" style="margin-top: 20px;">
              <div class="section-title">OBSERVACIONES</div>
              <div class="notes">${escapeHtml(data.comentarios)}</div>
            </div>
          ` : ''}

          <div class="footer">
            <div class="signature">
              <div class="signature-line">Firma del empleado</div>
            </div>
            <div class="signature">
              <div class="signature-line">Firma de la empresa</div>
            </div>
          </div>

          <p style="margin-top: 30px; font-size: 10px; color: #888; text-align: center;">
            Este documento es un comprobante de la liquidación calculada conforme a la Ley Federal del Trabajo.
          </p>
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    
    setTimeout(() => {
      printWindow.print();
    }, 250);
  };

  const formatCurrency = (value: number) => `$${value.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`;
  const today = new Date().toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl flex flex-col p-0 gap-0 sm:p-0">
        <DialogHeader className="px-4 pt-4 pb-3 border-b flex flex-row items-center justify-between">
          <DialogTitle className="text-base">Vista previa del finiquito</DialogTitle>
          <Button variant="default" size="sm" onClick={handlePrint} className="gap-2">
            <Printer className="h-4 w-4" />
            Imprimir / PDF
          </Button>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-4 bg-muted/30">
          <div ref={printRef} className="bg-white rounded-lg shadow-lg p-6 max-w-[600px] mx-auto text-sm">
            {/* Header */}
            <div className="text-center border-b-2 border-foreground pb-4 mb-4">
              <h1 className="text-xl font-bold">FINIQUITO / LIQUIDACIÓN</h1>
              <p className="text-xs text-muted-foreground">Documento generado el {today}</p>
            </div>

            {/* Employee Info */}
            <div className="mb-4">
              <div className="text-xs font-bold bg-muted px-3 py-2 mb-2 border-l-4 border-foreground">
                DATOS DEL EMPLEADO
              </div>
              <div className="grid grid-cols-2 gap-3 p-3 bg-secondary/30 rounded-lg text-xs">
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase">Nombre</div>
                  <div className="font-medium">{data.employee.nombre} {data.employee.apellido}</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase">No. Empleado</div>
                  <div className="font-medium">#{data.employee.employee_number}</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase">Fecha ingreso</div>
                  <div className="font-medium">{parseLocalDate(data.employee.fecha_ingreso).toLocaleDateString('es-MX')}</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase">Antigüedad</div>
                  <div className="font-medium">{data.yearsOfService} año{data.yearsOfService !== 1 ? 's' : ''}</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase">Salario mensual</div>
                  <div className="font-medium">{formatCurrency(data.employee.salario_mensual)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase">Tipo</div>
                  <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                    data.tipoLiquidacion === 'renuncia' 
                      ? 'bg-blue-100 text-blue-700' 
                      : 'bg-red-100 text-red-700'
                  }`}>
                    {data.tipoLiquidacion === 'renuncia' ? 'Renuncia' : 'Desvinculación'}
                  </span>
                </div>
              </div>
            </div>

            {/* Salary */}
            <div className="mb-3">
              <div className="text-xs font-bold bg-muted px-3 py-2 mb-2 border-l-4 border-foreground">
                SALARIO PROPORCIONAL
              </div>
              <div className="space-y-1 px-3">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Salario diario</span>
                  <span>{formatCurrency(data.calculation.salarioDiario)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Días sin pagar</span>
                  <span>{data.calculation.diasTrabajadosPeriodo} días</span>
                </div>
                <div className="flex justify-between text-xs font-semibold bg-secondary/50 -mx-3 px-3 py-1">
                  <span>Subtotal</span>
                  <span>{formatCurrency(data.calculation.salarioProporcional)}</span>
                </div>
              </div>
            </div>

            {/* Vacations */}
            <div className="mb-3">
              <div className="text-xs font-bold bg-muted px-3 py-2 mb-2 border-l-4 border-purple-500">
                VACACIONES
              </div>
              <div className="space-y-1 px-3">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Días pendientes</span>
                  <span>{data.calculation.diasVacacionesPendientes} días</span>
                </div>
                <div className="flex justify-between text-xs font-semibold bg-purple-50 -mx-3 px-3 py-1">
                  <span>Pago vacaciones</span>
                  <span>{formatCurrency(data.calculation.vacacionesMonto)}</span>
                </div>
              </div>
            </div>

            {/* Aguinaldo */}
            <div className="mb-3">
              <div className="text-xs font-bold bg-muted px-3 py-2 mb-2 border-l-4 border-amber-500">
                AGUINALDO
              </div>
              <div className="space-y-1 px-3">
                <div className="flex justify-between text-xs font-semibold bg-amber-50 -mx-3 px-3 py-1">
                  <span>Aguinaldo proporcional</span>
                  <span>{formatCurrency(data.calculation.aguinaldoProporcional)}</span>
                </div>
              </div>
            </div>

            {/* Indemnification */}
            {(data.tipoLiquidacion === 'desvinculacion' || data.calculation.primaAntiguedad > 0) && (
              <div className="mb-3">
                <div className="text-xs font-bold bg-muted px-3 py-2 mb-2 border-l-4 border-red-500">
                  {data.tipoLiquidacion === 'desvinculacion' ? 'INDEMNIZACIÓN' : 'PRIMA DE ANTIGÜEDAD'}
                </div>
                <div className="space-y-1 px-3">
                  {data.tipoLiquidacion === 'desvinculacion' && (
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">3 meses (Art. 48 LFT)</span>
                      <span>{formatCurrency(data.calculation.indemnizacion3Meses)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Prima antigüedad (Art. 162 LFT)</span>
                    <span>{formatCurrency(data.calculation.primaAntiguedad)}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Total */}
            <div className="bg-foreground text-background rounded-lg p-4 mt-4">
              <div className="flex justify-between items-center">
                <span className="font-medium">TOTAL A PAGAR</span>
                <span className="text-2xl font-bold">{formatCurrency(data.calculation.total)}</span>
              </div>
            </div>

            {/* Comments */}
            {data.comentarios && (
              <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <div className="text-[10px] font-semibold text-amber-700 mb-1">OBSERVACIONES</div>
                <p className="text-xs">{data.comentarios}</p>
              </div>
            )}

            {/* Signatures */}
            <div className="flex justify-between mt-10 pt-4">
              <div className="text-center w-40">
                <div className="border-t border-foreground mt-12 pt-1 text-[10px]">Firma del empleado</div>
              </div>
              <div className="text-center w-40">
                <div className="border-t border-foreground mt-12 pt-1 text-[10px]">Firma de la empresa</div>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SettlementPrintPreview;
