import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2 } from 'lucide-react';

interface SalaryConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  loading?: boolean;
  currentSalary: {
    salario_mensual: number;
    bono_puntualidad: number;
    bono_productividad: number;
    bono_ventas: boolean;
    bono_ventas_porcentaje: number;
  };
  newSalary: {
    salario_mensual: number;
    bono_puntualidad: number;
    bono_productividad: number;
    bono_ventas: boolean;
    bono_ventas_porcentaje: number;
  };
}

export const SalaryConfirmationDialog = ({
  open,
  onOpenChange,
  onConfirm,
  loading = false,
  currentSalary,
  newSalary,
}: SalaryConfirmationDialogProps) => {
  const { user } = useAuth();

  const calculateTotal = (salary: typeof currentSalary) => {
    const total = salary.salario_mensual +
                  salary.bono_puntualidad +
                  salary.bono_productividad;
    return total;
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !loading && onOpenChange(value)}>
      <DialogContent className="sm:max-w-2xl rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle>Confirmar Ajuste Salarial</DialogTitle>
          <DialogDescription>
            Revisa los cambios antes de confirmar
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-6">
            {/* Esquema actual */}
            <div className="space-y-3 p-4 bg-muted/30 rounded-lg">
              <h3 className="font-semibold text-sm">Esquema Actual</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Salario Mensual:</span>
                  <span className="font-medium">${currentSalary.salario_mensual.toLocaleString('es-MX')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bono Puntualidad:</span>
                  <span className="font-medium">${currentSalary.bono_puntualidad.toLocaleString('es-MX')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bono Productividad:</span>
                  <span className="font-medium">${currentSalary.bono_productividad.toLocaleString('es-MX')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bono de Venta:</span>
                  <span className="font-medium">
                    {currentSalary.bono_ventas ? `Sí (${currentSalary.bono_ventas_porcentaje}%)` : 'No'}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t">
                  <span className="font-semibold">Total Base:</span>
                  <span className="font-semibold">${calculateTotal(currentSalary).toLocaleString('es-MX')}</span>
                </div>
              </div>
            </div>

            {/* Nuevo esquema */}
            <div className="space-y-3 p-4 bg-primary/5 rounded-lg border-2 border-primary/20">
              <h3 className="font-semibold text-sm text-primary">Nuevo Esquema</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Salario Mensual:</span>
                  <span className="font-medium">${newSalary.salario_mensual.toLocaleString('es-MX')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bono Puntualidad:</span>
                  <span className="font-medium">${newSalary.bono_puntualidad.toLocaleString('es-MX')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bono Productividad:</span>
                  <span className="font-medium">${newSalary.bono_productividad.toLocaleString('es-MX')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bono de Venta:</span>
                  <span className="font-medium">
                    {newSalary.bono_ventas ? `Sí (${newSalary.bono_ventas_porcentaje}%)` : 'No'}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-primary/20">
                  <span className="font-semibold">Total Base:</span>
                  <span className="font-semibold text-primary">${calculateTotal(newSalary).toLocaleString('es-MX')}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-sm text-muted-foreground">
              Este cambio lo aprobó: <span className="font-medium text-foreground">{user?.email}</span>
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button className="admin-touch rounded-lg" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Declinar
          </Button>
          <Button className="admin-touch rounded-lg" onClick={onConfirm} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Guardando...
              </>
            ) : (
              'Aceptar Cambio'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
