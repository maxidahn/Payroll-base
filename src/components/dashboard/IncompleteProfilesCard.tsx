import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronRight, FileWarning, Sparkles } from 'lucide-react';
import {
  REQUIRED_ONBOARDING_FIELDS,
  getMissingRequiredOnboardingFields,
} from '@/components/portal/ProfileCompletionWizard';

interface Row {
  id: string;
  nombre: string;
  apellido: string | null;
  puesto: string;
  sucursal: string;
  avatar_url: string | null;
  missing: string[];
  pct: number;
}

const TOTAL = REQUIRED_ONBOARDING_FIELDS.length;

const initials = (n: string, a?: string | null) =>
  `${(n?.[0] || '').toUpperCase()}${(a?.[0] || '').toUpperCase()}` || '·';

const IncompleteProfilesCard = () => {
  const [expanded, setExpanded] = useState(false);

  const { data: rows = [], isPending: loading } = useQuery({
    ...SCREEN_QUERY, queryKey: ['admin', 'dashboard', 'incomplete-profiles'],
    queryFn: async (): Promise<Row[]> => {
      const cols = ['id', 'nombre', 'apellido', 'puesto', 'sucursal', 'avatar_url',
        ...REQUIRED_ONBOARDING_FIELDS.map(f => f.key)].join(',');
      const { data } = await supabase
        .from('employees')
        .select(cols)
        .eq('activo', true);
      const mapped: Row[] = ((data as any[]) || [])
        .map((e) => {
          const missing = getMissingRequiredOnboardingFields(e);
          const pct = Math.round(((TOTAL - missing.length) / TOTAL) * 100);
          return {
            id: e.id,
            nombre: e.nombre,
            apellido: e.apellido,
            puesto: e.puesto,
            sucursal: e.sucursal,
            avatar_url: e.avatar_url,
            missing,
            pct,
          };
        })
        .filter((r) => r.missing.length > 0)
        .filter((r) => {
          const full = `${r.nombre || ''} ${r.apellido || ''}`.trim().toLowerCase();
          if (full === 'prueba prueba') return false;
          return true;
        })
        .sort((a, b) => a.pct - b.pct);
      return mapped;
    },
  });

  if (loading) {
    return (
      <Card className="border-border/60 rounded-xl shadow-elev-sm">
        <CardContent className="p-5">
          <div className="h-6 w-40 bg-muted rounded animate-pulse mb-4" />
          <div className="space-y-3">
            {[1, 2, 3].map(i => <div key={i} className="h-14 bg-muted/50 rounded-xl animate-pulse" />)}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (rows.length === 0) {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="border-primary/60 bg-gradient-to-br from-primary/10 via-background to-background dark:from-primary/10 rounded-xl shadow-elev-sm">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="font-semibold text-foreground">Toda la documentación al día 🎉</p>
              <p className="text-xs text-muted-foreground">Todos los empleados activos tienen sus datos y documentos completos.</p>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  const visible = expanded ? rows : rows.slice(0, 5);

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      <Card className="overflow-hidden border-border/60 bg-gradient-to-br from-warm/10 via-background to-background dark:from-warm/10 rounded-xl shadow-elev-sm">
        <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border/50">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-warm/15 flex items-center justify-center shrink-0">
              <FileWarning className="h-5 w-5 text-warm" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground tracking-tight">Documentación incompleta</h2>
              <p className="text-xs text-muted-foreground">
                {rows.length} empleado{rows.length === 1 ? '' : 's'} con datos pendientes
              </p>
            </div>
          </div>
          <Badge variant="secondary" className="bg-warm/15 text-warm border-0 font-semibold">
            {rows.length}
          </Badge>
        </div>

        <CardContent className="p-2 sm:p-3">
          <ul className="divide-y divide-border/40">
            {visible.map((r) => (
              <li key={r.id}>
                <Link
                  to={`/employees/${r.id}`}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-accent/60 transition-colors group"
                >
                  <Avatar className="h-10 w-10 ring-2 ring-background shadow-elev-sm shrink-0">
                    {r.avatar_url && <AvatarImage src={r.avatar_url} alt={r.nombre} />}
                    <AvatarFallback className="bg-gradient-to-br from-primary/20 to-primary/5 text-primary text-xs font-bold">
                      {initials(r.nombre, r.apellido)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm text-foreground truncate">
                        {r.nombre} {r.apellido || ''}
                      </p>
                      <span className="text-[10px] font-bold text-warm bg-warm/15 px-1.5 py-0.5 rounded-full shrink-0">
                        {r.pct}%
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {r.puesto} · {r.sucursal} · faltan {r.missing.length} dato{r.missing.length === 1 ? '' : 's'}
                    </p>
                    <div className="mt-1.5 h-1 w-full bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-warm to-warm rounded-full transition-all"
                        style={{ width: `${r.pct}%` }}
                      />
                    </div>
                  </div>

                  <ChevronRight className="h-4 w-4 text-muted-foreground/60 group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0" />
                </Link>
              </li>
            ))}
          </ul>

          {rows.length > 5 && (
            <div className="pt-2 px-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setExpanded(!expanded)}
                className="w-full text-xs font-medium text-muted-foreground hover:text-foreground admin-touch"
              >
                {expanded ? 'Mostrar menos' : `Ver ${rows.length - 5} más`}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
};

export default IncompleteProfilesCard;
