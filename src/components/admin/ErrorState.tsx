import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ErrorState({ message, detail, onRetry }: { message: ReactNode; detail?: ReactNode; onRetry: () => void }) {
  return <div role="alert" className="flex min-w-0 flex-col items-center px-5 py-12 text-center">
    <AlertCircle className="mb-4 h-10 w-10 text-destructive" aria-hidden="true" />
    <h2 className="text-base font-semibold">{message}</h2>
    {detail && <div className="mt-2 max-w-md text-sm text-muted-foreground">{detail}</div>}
    <Button variant="outline" onClick={onRetry} className="mt-4 min-h-11 rounded-lg admin-touch">Reintentar</Button>
  </div>;
}