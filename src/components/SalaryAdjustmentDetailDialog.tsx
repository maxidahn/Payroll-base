import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { parseLocalDate } from '@/lib/localDate';

interface SalaryAdjustmentDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adjustment: {
    fecha: string;
    created_at?: string | null;
    salario_anterior: number;
    salario_nuevo: number;
    bono_puntualidad_anterior: number;
    bono_productividad_anterior: number;
    bono_ventas_anterior: boolean;
    bono_ventas_porcentaje_anterior: number;
    bono_puntualidad_nuevo: number;
    bono_productividad_nuevo: number;
    bono_ventas_nuevo: boolean;
    bono_ventas_porcentaje_nuevo: number;
    motivo: string | null;
    aprobado_por: string | null;
    employees: {
      nombre: string;
      apellido: string;
    };
  };
}

export const SalaryAdjustmentDetailDialog = ({
  open,
  onOpenChange,
  adjustment,
}: SalaryAdjustmentDetailDialogProps) => {
  const totalAnterior = adjustment.salario_anterior +
                        adjustment.bono_puntualidad_anterior +
                        adjustment.bono_productividad_anterior;

  const totalNuevo = adjustment.salario_nuevo +
                     adjustment.bono_puntualidad_nuevo +
                     adjustment.bono_productividad_nuevo;

  const diferencia = totalNuevo - totalAnterior;
  const porcentajeCambio = ((diferencia / totalAnterior) * 100).toFixed(2);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle>
            Detalle del Ajuste Salarial - {adjustment.employees.nombre} {adjustment.employees.apellido}
          </DialogTitle>
          <DialogDescription>
            Fecha de inicio: {parseLocalDate(adjustment.fecha).toLocaleDateString('es-MX', {
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Resumen del cambio */}
          <div className="p-4 bg-muted/30 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Cambio Total</p>
                <p className="text-2xl font-bold">
                  ${diferencia.toLocaleString('es-MX')}
                </p>
              </div>
              <Badge variant={diferencia >= 0 ? "default" : "destructive"} className="text-lg px-4 py-2">
                {diferencia >= 0 ? '+' : ''}{porcentajeCambio}%
              </Badge>
            </div>
          </div>

          {/* Comparación detallada */}
          <div className="grid md:grid-cols-2 gap-6">
            {/* Esquema Anterior */}
            <div className="space-y-4 p-4 bg-muted/20 rounded-lg border">
              <h3 className="font-semibold text-lg">Esquema Anterior</h3>

              <div className="space-y-3">
                <div className="flex justify-between items-center pb-2 border-b">
                  <span className="text-sm text-muted-foreground">Salario Base</span>
                  <span className="font-semibold">${adjustment.salario_anterior.toLocaleString('es-MX')}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Bono Puntualidad</span>
                  <span className="font-medium">${adjustment.bono_puntualidad_anterior.toLocaleString('es-MX')}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Bono Productividad</span>
                  <span className="font-medium">${adjustment.bono_productividad_anterior.toLocaleString('es-MX')}</span>
                </div>

                <div className="flex justify-between items-center pb-2 border-b">
                  <span className="text-sm text-muted-foreground">Bono de Venta</span>
                  <span className="font-medium">
                    {adjustment.bono_ventas_anterior
                      ? `Sí (${adjustment.bono_ventas_porcentaje_anterior}%)`
                      : 'No'}
                  </span>
                </div>

                <div className="flex justify-between items-center pt-2">
                  <span className="font-semibold">Total Base</span>
                  <span className="font-bold text-lg">${totalAnterior.toLocaleString('es-MX')}</span>
                </div>
              </div>
            </div>

            {/* Esquema Nuevo */}
            <div className="space-y-4 p-4 bg-primary/5 rounded-lg border-2 border-primary/30">
              <h3 className="font-semibold text-lg text-primary">Esquema Nuevo</h3>

              <div className="space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-primary/20">
                  <span className="text-sm text-muted-foreground">Salario Base</span>
                  <span className="font-semibold">${adjustment.salario_nuevo.toLocaleString('es-MX')}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Bono Puntualidad</span>
                  <span className="font-medium">${adjustment.bono_puntualidad_nuevo.toLocaleString('es-MX')}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Bono Productividad</span>
                  <span className="font-medium">${adjustment.bono_productividad_nuevo.toLocaleString('es-MX')}</span>
                </div>

                <div className="flex justify-between items-center pb-2 border-b border-primary/20">
                  <span className="text-sm text-muted-foreground">Bono de Venta</span>
                  <span className="font-medium">
                    {adjustment.bono_ventas_nuevo
                      ? `Sí (${adjustment.bono_ventas_porcentaje_nuevo}%)`
                      : 'No'}
                  </span>
                </div>

                <div className="flex justify-between items-center pt-2">
                  <span className="font-semibold text-primary">Total Base</span>
                  <span className="font-bold text-lg text-primary">${totalNuevo.toLocaleString('es-MX')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Motivo */}
          {adjustment.motivo && (
            <div className="p-4 bg-muted/20 rounded-lg">
              <h4 className="font-semibold mb-2">Motivo del Ajuste</h4>
              <p className="text-sm text-muted-foreground">{adjustment.motivo}</p>
            </div>
          )}

          {/* Información de registro */}
          <div className="p-4 bg-muted/20 rounded-lg space-y-2">
            <h4 className="font-semibold mb-3">Información de Registro</h4>
            <div className="grid md:grid-cols-2 gap-4">
              {adjustment.aprobado_por && (
                <div>
                  <p className="text-sm text-muted-foreground">Registrado por</p>
                  <p className="font-medium">{adjustment.aprobado_por}</p>
                </div>
              )}
              {adjustment.created_at && (
                <div>
                  <p className="text-sm text-muted-foreground">Fecha de registro</p>
                  <p className="font-medium">
                    {new Date(adjustment.created_at).toLocaleDateString('es-MX', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </p>
                </div>
              )}
            </div>
            <div className="pt-2 border-t mt-3">
              <p className="text-sm text-muted-foreground">Fecha de inicio del ajuste</p>
              <p className="font-medium text-primary">
                {parseLocalDate(adjustment.fecha).toLocaleDateString('es-MX', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric'
                })}
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
