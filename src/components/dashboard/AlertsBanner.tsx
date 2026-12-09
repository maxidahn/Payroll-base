import { ShieldAlert, MapPin, Clock, AlertTriangle, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useState } from 'react';

interface SuspiciousAttempt {
  id: string;
  nombre: string;
  sucursal: string;
  distance: number;
  maxDistance: number;
  type: string;
  created_at: string;
  latitude: number;
  longitude: number;
}

interface LateEmployee {
  nombre: string;
  lateCount: number;
  lateDates: string[];
}

interface AlertsBannerProps {
  suspiciousAttempts: SuspiciousAttempt[];
  lateEmployees: LateEmployee[];
}

const AlertsBanner = ({ suspiciousAttempts, lateEmployees }: AlertsBannerProps) => {
  const hasRecent = suspiciousAttempts.some(a => (Date.now() - new Date(a.created_at).getTime()) < 24 * 60 * 60 * 1000);
  const [expandedSuspicious, setExpandedSuspicious] = useState(hasRecent);
  const [expandedLate, setExpandedLate] = useState(false);

  if (suspiciousAttempts.length === 0 && lateEmployees.length === 0) return null;

  return (
    <div className="space-y-3">
      {/* Suspicious Attempts Alert */}
      {suspiciousAttempts.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl border border-destructive/25 bg-gradient-to-r from-destructive/[0.06] to-destructive/[0.02] overflow-hidden"
        >
          <button
            onClick={() => setExpandedSuspicious(!expandedSuspicious)}
            className="w-full flex items-center gap-3 p-4 text-left hover:bg-destructive/[0.03] transition-colors"
          >
            <div className="h-10 w-10 rounded-xl bg-destructive/10 flex items-center justify-center shrink-0">
              <ShieldAlert className="h-5 w-5 text-destructive" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-destructive">Intentos fuera de rango</h3>
                <Badge variant="destructive" className="text-[10px] h-5 px-1.5">
                  {suspiciousAttempts.length}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">Mes en curso · Haz clic para ver detalles</p>
            </div>
            <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${expandedSuspicious ? 'rotate-90' : ''}`} />
          </button>

          <AnimatePresence>
            {expandedSuspicious && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4 space-y-2 max-h-[300px] overflow-y-auto">
                  {suspiciousAttempts.map((attempt) => (
                    <div
                      key={attempt.id}
                      className="flex items-start justify-between py-2.5 px-3 rounded-xl bg-card border border-destructive/10"
                    >
                      <div className="flex items-start gap-2.5 flex-1 min-w-0">
                        <MapPin className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">{attempt.nombre}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {format(new Date(attempt.created_at), "EEE d MMM, HH:mm", { locale: es })} · {attempt.sucursal}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            <span className="font-semibold text-destructive">{attempt.distance >= 1000 ? `${(attempt.distance / 1000).toFixed(1)}km` : `${attempt.distance}m`}</span> / {attempt.maxDistance >= 1000 ? `${(attempt.maxDistance / 1000).toFixed(1)}km` : `${attempt.maxDistance}m`} permitidos
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0 ml-2">
                        <Badge variant="destructive" className="text-[9px] h-4 px-1.5">
                          {attempt.type === 'entrada' ? 'Entrada' : 'Salida'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Late Arrivals Alert */}
      {lateEmployees.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="rounded-xl border border-warm/25 bg-gradient-to-r from-warm/[0.06] to-warm/[0.02] overflow-hidden"
        >
          <button
            onClick={() => setExpandedLate(!expandedLate)}
            className="w-full flex items-center gap-3 p-4 text-left hover:bg-warm/[0.03] transition-colors"
          >
            <div className="h-10 w-10 rounded-xl bg-warm/10 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5 text-warm" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-warm">Retardos del mes</h3>
                <Badge className="bg-warm text-warm-foreground border-0 text-[10px] h-5 px-1.5">
                  {lateEmployees.reduce((s, e) => s + e.lateCount, 0)}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{lateEmployees.length} empleado{lateEmployees.length > 1 ? 's' : ''}</p>
            </div>
            <Link
              to="/attendance"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-xs h-7 px-3 rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
            >
              Asistencia <ChevronRight className="h-3 w-3" />
            </Link>
            <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${expandedLate ? 'rotate-90' : ''}`} />
          </button>

          <AnimatePresence>
            {expandedLate && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4 space-y-1.5 max-h-[260px] overflow-y-auto">
                  {lateEmployees.map((emp, i) => (
                    <div key={i} className="flex items-center justify-between py-2 px-3 rounded-xl bg-card border border-warm/10">
                      <div className="flex items-center gap-2.5">
                        <Clock className="h-3.5 w-3.5 text-warm shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-foreground">{emp.nombre}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {emp.lateDates.slice(0, 3).join(' · ')}{emp.lateDates.length > 3 ? ` +${emp.lateDates.length - 3}` : ''}
                          </p>
                        </div>
                      </div>
                      <Badge className="bg-warm/10 text-warm border-warm/20 text-[10px] font-bold">
                        {emp.lateCount}×
                      </Badge>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
};

export default AlertsBanner;
