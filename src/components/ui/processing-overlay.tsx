import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Loader2 } from 'lucide-react';

interface ProcessingOverlayProps {
  open: boolean;
  title?: string;
  description?: string;
}

/**
 * Bloqueante: se muestra mientras una acción larga está en curso.
 * No se puede cerrar hasta que la operación termine.
 */
export const ProcessingOverlay = ({
  open,
  title = 'Procesando...',
  description = 'Esto puede tardar unos segundos. Por favor no cierres esta ventana.',
}: ProcessingOverlayProps) => (
  <Dialog open={open}>
    <DialogContent
      className="max-w-xs sm:max-w-sm text-center [&>button]:hidden"
      onPointerDownOutside={(e) => e.preventDefault()}
      onEscapeKeyDown={(e) => e.preventDefault()}
      onInteractOutside={(e) => e.preventDefault()}
    >
      <div className="flex flex-col items-center gap-4 py-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <div className="space-y-1">
          <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
          <DialogDescription className="text-xs">{description}</DialogDescription>
        </div>
      </div>
    </DialogContent>
  </Dialog>
);

export default ProcessingOverlay;
