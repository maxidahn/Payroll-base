import { Badge } from '@/components/ui/badge';
import { Clock, CheckCircle, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ApprovalStatusBadgeProps {
  estado: 'pendiente' | 'aprobado' | 'rechazado';
  className?: string;
}

export const ApprovalStatusBadge = ({ estado, className }: ApprovalStatusBadgeProps) => {
  const config = {
    pendiente: {
      icon: Clock,
      label: 'Pendiente',
      className: 'bg-warm/10 text-warm border-warm/30',
    },
    aprobado: {
      icon: CheckCircle,
      label: 'Aprobado',
      className: 'bg-primary/10 text-primary border-primary/30',
    },
    rechazado: {
      icon: XCircle,
      label: 'Rechazado',
      className: 'bg-destructive/10 text-destructive border-destructive/30',
    },
  };

  const { icon: Icon, label, className: badgeClassName } = config[estado];

  return (
    <Badge variant="outline" className={cn(badgeClassName, className)}>
      <Icon className="mr-1 h-3 w-3" />
      {label}
    </Badge>
  );
};
