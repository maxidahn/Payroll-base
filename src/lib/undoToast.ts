import { toast } from 'sonner';

/**
 * Show an action toast with an Undo button.
 * Calls `onUndo` if user clicks Undo within `duration` ms.
 * Calls `onCommit` after duration if no undo (use this to actually delete from DB).
 *
 * Recommended flow: optimistically remove from UI, then call confirmWithUndo.
 * If user undoes, restore. If they don't, commit hard-delete inside onCommit.
 */
export function confirmWithUndo(opts: {
  message: string;
  description?: string;
  onUndo: () => void | Promise<void>;
  onCommit: () => void | Promise<void>;
  duration?: number;
}) {
  const { message, description, onUndo, onCommit, duration = 6000 } = opts;
  let undone = false;

  const id = toast(message, {
    description,
    duration,
    action: {
      label: 'Deshacer',
      onClick: () => {
        undone = true;
        toast.dismiss(id);
        Promise.resolve(onUndo()).catch((err) => {
          console.error('Undo failed:', err);
          toast.error('No se pudo deshacer');
        });
      },
    },
  });

  setTimeout(() => {
    if (!undone) {
      Promise.resolve(onCommit()).catch((err) => {
        console.error('Commit failed:', err);
        toast.error('Error al confirmar la acción');
      });
    }
  }, duration + 50);
}
