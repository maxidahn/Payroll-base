import { Plane } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Link } from 'react-router-dom';

interface Props {
  entitled: number;
  used: number;
  available: number;
}

const VacationRing = ({ entitled, used, available }: Props) => {
  const size = 132;
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = entitled > 0 ? Math.min(1, used / entitled) : 0;
  const dashOffset = circumference * (1 - pct);

  return (
    <Card className="border-border/60 overflow-hidden">
      <CardContent className="p-5">
        <div className="flex items-center gap-5">
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} className="-rotate-90">
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="hsl(var(--muted))"
                strokeWidth={stroke}
              />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="hsl(var(--primary))"
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.4, 0, 0.2, 1)' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-foreground leading-none">{available}</span>
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">disponibles</span>
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <Plane className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">Mis vacaciones</h3>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Asignados</span>
                <span className="font-semibold text-foreground">{entitled} días</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Usados</span>
                <span className="font-semibold text-foreground">{used} días</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1.5 border-t border-border">
                <span className="text-primary font-medium">Por tomar</span>
                <span className="font-bold text-primary">{available} días</span>
              </div>
            </div>
            <Link
              to="/portal/solicitudes"
              className="inline-flex items-center mt-3 text-xs font-medium text-primary hover:underline"
            >
              Solicitar vacaciones →
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default VacationRing;
