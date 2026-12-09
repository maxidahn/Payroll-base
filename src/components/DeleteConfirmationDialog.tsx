import { useId, useState } from 'react';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Loader2, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { confirmationWordMatches } from '@/lib/confirmation';

interface DeleteConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => Promise<void>;
  loading?: boolean;
  confirmLabel?: string;
  requiredWord?: string;
  destructive?: boolean;
  onCloseAutoFocus?: (event: Event) => void;
}

export const DeleteConfirmationDialog = ({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  loading = false,
  confirmLabel = 'Eliminar',
  requiredWord,
  destructive = true,
  onCloseAutoFocus,
}: DeleteConfirmationDialogProps) => {
  const [confirmationWord, setConfirmationWord] = useState('');
  const inputId = useId();
  const handleConfirm = async () => {
    if (loading || !confirmationWordMatches(requiredWord, confirmationWord)) return;
    await onConfirm();
  };

  const handleOpenChange = (value: boolean) => {
    if (!loading) {
      setConfirmationWord('');
      onOpenChange(value);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="sm:max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {requiredWord && (
          <div className="space-y-2">
            <Label htmlFor={inputId}>Escribe {requiredWord} para confirmar</Label>
            <Input id={inputId} value={confirmationWord} onChange={e => setConfirmationWord(e.target.value)} autoComplete="off" />
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel asChild>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={loading}
            className="w-full sm:w-auto"
          >
            Cancelar
          </Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild className={buttonVariants({ variant: destructive ? 'destructive' : 'default' })}>
          <Button 
            variant={destructive ? 'destructive' : 'default'}
            onClick={e => { e.preventDefault(); void handleConfirm(); }}
            disabled={loading || !confirmationWordMatches(requiredWord, confirmationWord)}
            className="w-full sm:w-auto"
          >
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : confirmLabel === 'Eliminar' ? (
              <Trash2 className="mr-2 h-4 w-4" />
            ) : null}
            {confirmLabel}
          </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
