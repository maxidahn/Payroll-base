import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { AlertTriangle, MessageSquare } from 'lucide-react';
import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

interface BonusExclusionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bonusType: 'puntualidad' | 'productividad';
  bonusAmount: number;
  onConfirm: (percentage: number, comment: string) => void;
  onCancel: () => void;
  initialPercentage?: number;
  initialComment?: string;
}

const BONUS_LABELS: Record<string, string> = {
  puntualidad: 'Puntualidad',
  productividad: 'Productividad',
};

const BONUS_LEGENDS: Record<string, string> = {
  puntualidad: 'Falta injustificada registrada durante mes en curso',
  productividad: 'Bono descontado por productividad no alcanzada: venta negada, retirarse sin avisar, falta injustificada, productos de baja calidad, etc.',
};

const PERCENTAGE_OPTIONS = [25, 50, 75, 100] as const;

export const BonusExclusionDialog = ({
  open,
  onOpenChange,
  bonusType,
  bonusAmount,
  onConfirm,
  onCancel,
  initialPercentage,
  initialComment,
}: BonusExclusionDialogProps) => {
  const [percentage, setPercentage] = useState(initialPercentage ?? 100);
  const [comment, setComment] = useState(initialComment ?? '');

  useEffect(() => {
    if (open) {
      setPercentage(initialPercentage ?? 100);
      setComment(initialComment ?? '');
    }
  }, [open, initialPercentage, initialComment]);

  const discountAmount = Math.round((bonusAmount * percentage) / 100);
  const remainingAmount = bonusAmount - discountAmount;
  const label = BONUS_LABELS[bonusType];

  const handleConfirm = () => {
    onConfirm(percentage, comment);
  };

  const handleCancel = () => {
    onCancel();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleCancel(); else onOpenChange(v); }}>
      <DialogContent className="sm:max-w-[420px] p-0 gap-0 overflow-hidden rounded-xl shadow-elev-lg">
        {/* Header con acento visual */}
        <div className="bg-destructive/5 border-b border-destructive/10">
          <DialogHeader className="px-5 pt-5 pb-4 sm:px-6 sm:pt-6">
            <DialogTitle className="text-base sm:text-lg flex items-center gap-2.5 text-foreground">
              <div className="flex items-center justify-center h-8 w-8 rounded-full bg-destructive/10 flex-shrink-0">
                <AlertTriangle className="h-4 w-4 text-destructive" />
              </div>
              Descuento – B. {label}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm leading-relaxed mt-1.5 pl-[42px]">
              {BONUS_LEGENDS[bonusType]}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="px-5 py-5 sm:px-6 space-y-5">
          {/* Porcentaje con botones tipo chip */}
          <div className="space-y-3">
            <Label className="text-sm font-semibold text-foreground">
              ¿Cuánto descontar?
            </Label>
            <div className="grid grid-cols-4 gap-2">
              {PERCENTAGE_OPTIONS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setPercentage(pct)}
                  className={cn(
                    "relative flex flex-col items-center justify-center py-3 px-2 rounded-xl border-2 transition-all duration-200 text-center",
                    percentage === pct
                      ? "border-primary bg-primary/10 shadow-sm"
                      : "border-border bg-card hover:border-muted-foreground/30 hover:bg-muted/50"
                  )}
                >
                  <span className={cn(
                    "text-lg font-bold tabular-nums",
                    percentage === pct ? "text-primary" : "text-foreground"
                  )}>
                    {pct}%
                  </span>
                  <span className={cn(
                    "text-[10px] mt-0.5 tabular-nums",
                    percentage === pct ? "text-primary/70" : "text-muted-foreground"
                  )}>
                    -${Math.round((bonusAmount * pct) / 100).toLocaleString('es-MX')}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Resumen del descuento */}
          <div className="rounded-xl bg-muted/50 border border-border overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Bono original</p>
                <p className="text-sm font-semibold text-foreground">${bonusAmount.toLocaleString('es-MX')}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Descuento</p>
                <p className="text-sm font-bold text-destructive">-${discountAmount.toLocaleString('es-MX')}</p>
              </div>
            </div>
            {remainingAmount > 0 && (
              <div className="flex items-center justify-between px-4 py-2.5 bg-primary/5 border-t border-border">
                <span className="text-xs text-muted-foreground">Bono restante a pagar</span>
                <span className="text-sm font-bold text-primary">${remainingAmount.toLocaleString('es-MX')}</span>
              </div>
            )}
          </div>

          {/* Comentario */}
          <div className="space-y-2">
            <Label htmlFor="bonus-comment" className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-muted-foreground" />
              Comentario
              <span className="text-muted-foreground font-normal text-xs">(opcional)</span>
            </Label>
            <Textarea
              id="bonus-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Ej: Llegó tarde 3 veces esta quincena..."
              className="resize-none h-[72px] text-sm bg-card placeholder:text-muted-foreground/50 admin-field"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse sm:flex-row gap-2 px-5 py-4 sm:px-6 border-t border-border bg-muted/30">
          <Button variant="outline" onClick={handleCancel} className="w-full sm:w-auto admin-touch">
            Cancelar
          </Button>
          <Button
            onClick={handleConfirm}
            variant="destructive"
            className="w-full sm:flex-1 admin-touch"
          >
            Aplicar Descuento ({percentage}%)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
