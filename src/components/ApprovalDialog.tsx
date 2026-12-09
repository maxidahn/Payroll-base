import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { CheckCircle, XCircle, Loader2 } from 'lucide-react';

interface ApprovalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onApprove: () => Promise<void>;
  onReject: (motivo: string) => Promise<void>;
  loading?: boolean;
}

export const ApprovalDialog = ({
  open,
  onOpenChange,
  title,
  description,
  onApprove,
  onReject,
  loading = false,
}: ApprovalDialogProps) => {
  const [mode, setMode] = useState<'confirm' | 'reject'>('confirm');
  const [rejectReason, setRejectReason] = useState('');

  const handleApprove = async () => {
    await onApprove();
    onOpenChange(false);
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) return;
    await onReject(rejectReason);
    setRejectReason('');
    setMode('confirm');
    onOpenChange(false);
  };

  const handleOpenChange = (value: boolean) => {
    if (!loading) {
      if (!value) {
        setMode('confirm');
        setRejectReason('');
      }
      onOpenChange(value);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md rounded-xl shadow-elev-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {mode === 'confirm' ? (
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              variant="outline"
              onClick={() => setMode('reject')}
              disabled={loading}
              className="w-full sm:w-auto admin-touch"
            >
              <XCircle className="mr-2 h-4 w-4" />
              Rechazar
            </Button>
            <Button onClick={handleApprove} disabled={loading} className="w-full sm:w-auto admin-touch">
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle className="mr-2 h-4 w-4" />
              )}
              Aprobar
            </Button>
          </DialogFooter>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Motivo del rechazo *</Label>
              <Textarea className="admin-field rounded-lg"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explica el motivo del rechazo..."
                rows={3}
              />
            </div>
            <DialogFooter className="flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                onClick={() => setMode('confirm')}
                disabled={loading}
                className="w-full sm:w-auto admin-touch"
              >
                Volver
              </Button>
              <Button
                variant="destructive"
                onClick={handleReject}
                disabled={loading || !rejectReason.trim()}
                className="w-full sm:w-auto admin-touch"
              >
                {loading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <XCircle className="mr-2 h-4 w-4" />
                )}
                Confirmar Rechazo
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
