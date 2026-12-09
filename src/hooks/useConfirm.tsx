import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

// El diálogo se descarga la primera vez que se pide una confirmación.
const DeleteConfirmationDialog = lazy(() => import('@/components/DeleteConfirmationDialog').then((m) => ({ default: m.DeleteConfirmationDialog })));

type ConfirmOptions = { title?: string; confirmLabel?: string; requiredWord?: string; destructive?: boolean };
type Confirm = (description: string, options?: ConfirmOptions) => Promise<boolean>;
type Request = ConfirmOptions & { description: string; resolve: (confirmed: boolean) => void; trigger: HTMLElement | null };
const ConfirmContext = createContext<Confirm | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const pending = useRef<Request | null>(null);
  const confirm = useCallback<Confirm>((description, options = {}) => {
    // Repeated clicks cancel the previous request rather than executing twice.
    pending.current?.resolve(false);
    return new Promise(resolve => {
      const next = { ...options, description, resolve, trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null };
      pending.current = next;
      setRequest(next);
    });
  }, []);
  const finish = useCallback((confirmed: boolean) => {
    const current = pending.current;
    pending.current = null;
    setRequest(null);
    current?.resolve(confirmed);
  }, []);
  useEffect(() => () => { pending.current?.resolve(false); }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && (
        <Suspense fallback={null}><DeleteConfirmationDialog
          open
          title={request.title ?? 'Confirmar eliminación'}
          description={request.description}
          confirmLabel={request.confirmLabel}
          requiredWord={request.requiredWord}
          destructive={request.destructive}
          onOpenChange={open => { if (!open) finish(false); }}
          onConfirm={async () => finish(true)}
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (request.trigger?.isConnected) request.trigger.focus();
          }}
        /></Suspense>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm requires ConfirmProvider');
  return confirm;
}