import { Link, useLocation } from 'react-router-dom';
import { useKudosEnabled } from '@/hooks/useKudosEnabled';
import { Wallet, DollarSign, History, Users, Plane, Sparkles, Landmark } from 'lucide-react';

type Tab = { path: string; label: string; icon: typeof Wallet };

interface SectionTabsProps {
  section: 'nomina' | 'personal';
}

/**
 * Barra de pestañas de sección (hub) para el admin.
 * Agrupa pantallas relacionadas sin cambiar sus rutas.
 */
const SectionTabs = ({ section }: SectionTabsProps) => {
  const location = useLocation();
  const { enabled: kudosEnabled } = useKudosEnabled();

  const tabs: Tab[] =
    section === 'nomina'
      ? [
          { path: '/payroll', label: 'Quincena a pagar', icon: Wallet },
          { path: '/novedades', label: 'Novedades', icon: DollarSign },
          { path: '/history', label: 'Historial', icon: History },
          { path: '/pagos-patronales', label: 'Pagos patronales', icon: Landmark },
        ]
      : [
          { path: '/employees', label: 'Empleados', icon: Users },
          { path: '/vacations', label: 'Vacaciones', icon: Plane },
          ...(kudosEnabled ? [{ path: '/kudos', label: 'Reconocimientos', icon: Sparkles }] : []),
        ];

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <nav
      aria-label={section === 'nomina' ? 'Secciones de nómina' : 'Secciones de personal'}
      className="mb-5 max-w-full overflow-x-auto"
    >
      <div className="inline-flex min-w-full gap-1 rounded-xl border border-border bg-muted/40 p-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = isActive(tab.path);
          return (
            <Link
              key={tab.path}
              to={tab.path}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 h-11 text-[13px] font-medium transition-colors ${
                active
                  ? 'bg-background text-foreground shadow-elev-sm'
                  : 'text-muted-foreground hover:text-foreground hover:bg-background/60'
              }`}
            >
              <Icon className="h-4 w-4 flex-shrink-0" />
              <span className="truncate">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default SectionTabs;
