import { sortMenu } from '@/lib/menuOrder';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import PortalNotificationListener from '@/components/portal/PortalNotificationListener';
import PortalPopupDialog from '@/components/portal/PortalPopupDialog';
import CalendarLeaderAlerts from '@/components/portal/CalendarLeaderAlerts';
import { useUnreadRequests } from '@/hooks/useUnreadRequests';
import { 
  LayoutDashboard, 
  Receipt, 
  User, 
  FileText, 
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ScanLine,
  Bell,
  ClipboardList,
  Package,
  FileSpreadsheet,
  MessageSquare,
  ShoppingCart,
  Loader2,
  Users,
  Contact,
  ListChecks,
  CalendarDays,
  GraduationCap,
  Wallet,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import EmpresaLogo from '@/components/brand/EmpresaLogo';
import { supabase } from '@/integrations/supabase/client';
import { usePortalReceipts } from '@/hooks/usePortalReceipts';
import { Button } from '@/components/ui/button';
import { FranjaSuscripcion } from '@/components/plataforma/EstadoSuscripcion';

const PortalLayout = ({ children }: { children: React.ReactNode }) => {
  const { signOut, isAdmin, isHR } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { unreadCount, markAsRead, incrementUnread } = useUnreadRequests();
  const { employeeId } = useAuth();
  const receipts = usePortalReceipts();
  const showRecibos = receipts.data === true && !receipts.isError;
  const [puedePedirInsumos, setPuedePedirInsumos] = useState(false);
  const [puedeComprarInsumos, setPuedeComprarInsumos] = useState(false);
  const [puedeCotizar, setPuedeCotizar] = useState(false);
  const [puedeCompras, setPuedeCompras] = useState(false);
  const [esLider, setEsLider] = useState(false);
  const [puedeProveedores, setPuedeProveedores] = useState(false);
  void isAdmin; // admin items moved to admin Layout
  const [configLoaded, setConfigLoaded] = useState(false);

  useEffect(() => {
    const loadConfig = async () => {
      const empRes = employeeId
        ? await supabase.from('employees').select('puede_pedir_insumos, puede_comprar_insumos, puede_generar_cotizaciones, puede_cargar_compras, es_lider_sucursal, puede_ver_proveedores').eq('id', employeeId).maybeSingle()
        : { data: null };
      if (empRes && (empRes as any).data) {
        setPuedePedirInsumos(!!(empRes as any).data.puede_pedir_insumos);
        setPuedeComprarInsumos(!!(empRes as any).data.puede_comprar_insumos);
        setPuedeCotizar(!!(empRes as any).data.puede_generar_cotizaciones);
        setPuedeCompras(!!(empRes as any).data.puede_cargar_compras);
        setEsLider(!!(empRes as any).data.es_lider_sucursal);
        setPuedeProveedores(!!(empRes as any).data.puede_ver_proveedores);
      }
      setConfigLoaded(true);
    };
    loadConfig();
  }, [employeeId]);

  // Mark as read when visiting messages page
  useEffect(() => {
    if (location.pathname === '/portal/messages') {
      markAsRead();
    }
  }, [location.pathname, markAsRead]);

  const allNavItems = [
    { path: '/portal', label: 'Inicio', icon: LayoutDashboard },
    { path: '/portal/messages', label: 'Mensajes', icon: Bell },
    { path: '/portal/attendance', label: 'Asistencia', icon: ScanLine },
    { path: '/portal/payroll', label: 'Mis Recibos', icon: Receipt },
    { path: '/portal/solicitudes', label: 'Mis Solicitudes', icon: ClipboardList },
    { path: '/portal/mi-sucursal', label: 'Mi Sucursal', icon: Users },
    { path: '/portal/checklist', label: 'Checklist del Líder', icon: ListChecks },
    { path: '/portal/gastos', label: 'Gastos de Sucursal', icon: Wallet },
    { path: '/portal/supply-orders', label: 'Pedir Insumos', icon: Package },
    { path: '/portal/comprar-insumos', label: 'Comprar Insumos', icon: ShoppingCart },
    { path: '/portal/compras', label: 'Compras', icon: ShoppingCart },
    { path: '/cotizaciones', label: 'Cotizaciones', icon: FileSpreadsheet },
    { path: '/portal/proveedores', label: 'Agenda Proveedores', icon: Contact },
    { path: '/portal/calendario', label: 'Calendario', icon: CalendarDays },
    { path: '/portal/profile', label: 'Mi Perfil', icon: User },
    { path: '/portal/documents', label: 'Documentos', icon: FileText },
    { path: '/portal/academia', label: 'Academia', icon: GraduationCap },
  ];

  const navItems = sortMenu(allNavItems).filter(item => {
    if (item.path === '/portal/payroll' && !showRecibos) return false;
    if (item.path === '/portal/supply-orders' && !puedePedirInsumos) return false;
    if (item.path === '/portal/comprar-insumos' && !puedeComprarInsumos) return false;
    if (item.path === '/portal/compras' && !puedeCompras) return false;
    if (item.path === '/cotizaciones' && !puedeCotizar) return false;
    if (item.path === '/portal/mi-sucursal' && !esLider) return false;
    if (item.path === '/portal/checklist' && !esLider) return false;
    if (item.path === '/portal/gastos' && !esLider) return false;
    if (item.path === '/portal/attendance' && (isAdmin || isHR)) return false;
    if (item.path === '/portal/proveedores' && !puedeProveedores) return false;
    if (item.path === '/portal/calendario' && !esLider && !isAdmin) return false;
    return true;
  });

  const isActive = (path: string) => {
    if (path === '/portal') return location.pathname === '/portal';
    return location.pathname.startsWith(path);
  };

  const badgeCount = (path: string) => {
    if (path === '/portal/messages') return unreadCount;
    return 0;
  };

  const renderBadge = (path: string) => {
    const c = badgeCount(path);
    if (c > 0) {
      return (
        <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground px-1">
          {c > 9 ? '9+' : c}
        </span>
      );
    }
    return null;
  };

  const renderCollapsedBadge = (path: string) => {
    const c = badgeCount(path);
    if (c > 0) {
      return (
        <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive text-[9px] font-bold text-destructive-foreground px-0.5">
          {c > 9 ? '9+' : c}
        </span>
      );
    }
    return null;
  };

  // Items prioritarios para bottom nav móvil (4 + botón "Más" si hay extras)
  const hasOverflow = navItems.length > 5;
  const bottomNavItems = hasOverflow ? navItems.slice(0, 4) : navItems.slice(0, 5);
  const overflowActive = hasOverflow && navItems.slice(4).some((i) => isActive(i.path));


  return (
    <div className="min-h-screen bg-background">
      {/* Mobile header scrolls with the page so it never covers content. */}
      <div
        className="lg:hidden bg-background border-b border-border"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="flex items-center justify-between px-4 h-14">
          <Link to="/portal" className="flex items-center gap-2">
            <EmpresaLogo imgClassName="h-7" textClassName="text-sm" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Portal</span>
          </Link>
          <div className="flex items-center gap-1">
            <Link
              to="/portal/messages"
              className="text-foreground p-2 rounded-lg hover:bg-accent transition-colors relative"
              aria-label="Mensajes"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-destructive ring-2 ring-background" />
              )}
            </Link>
            <button
              className="text-foreground p-2 -mr-2 rounded-lg hover:bg-accent transition-colors"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile drawer — full menu */}
      {mobileMenuOpen && (
        <>
          <div
            className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-foreground/40 animate-in fade-in"
            style={{ top: 'calc(3.5rem + env(safe-area-inset-top, 0px))' }}
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            className="lg:hidden fixed right-0 bottom-0 z-50 w-72 bg-card border-l border-border flex flex-col animate-in slide-in-from-right duration-200"
            style={{ top: 'calc(3.5rem + env(safe-area-inset-top, 0px))' }}
          >
            <nav className="flex-1 flex flex-col p-3 gap-0.5 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 py-3 rounded-xl text-[14px] font-medium transition-all ${
                      active
                        ? 'bg-primary/10 text-primary'
                        : 'text-foreground hover:bg-accent'
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                    <span className="flex-1">{item.label}</span>
                    {renderBadge(item.path)}
                  </Link>
                );
              })}
            </nav>
            <div className="p-3 border-t border-border" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
              <button
                onClick={async () => { setLoggingOut(true); await signOut(); setLoggingOut(false); }}
                disabled={loggingOut}
                className="flex items-center gap-3 px-3 py-3 rounded-xl text-[14px] font-medium text-destructive hover:bg-destructive/10 w-full transition-all disabled:opacity-50"
              >
                {loggingOut ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <LogOut className="h-[18px] w-[18px]" />}
                Cerrar sesión
              </button>
            </div>
          </div>
        </>
      )}

      {/* Desktop sidebar — friendlier than admin */}
      <aside
        className={`hidden lg:fixed lg:inset-y-0 lg:flex lg:flex-col bg-card border-r border-border transition-[width] duration-200 ${
          sidebarCollapsed ? 'lg:w-[64px]' : 'lg:w-64'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          <div className={`flex items-center h-16 border-b border-border ${sidebarCollapsed ? 'justify-center px-2' : 'px-5'}`}>
            <Link to="/portal" className="flex items-center gap-2">
              <EmpresaLogo imgClassName="h-7" textClassName="text-sm" />
            </Link>
          </div>

          {!sidebarCollapsed && (
            <div className="px-5 pt-5 pb-2">
              <p className="text-[11px] text-muted-foreground uppercase tracking-[0.08em] font-semibold">
                Portal Empleado
              </p>
            </div>
          )}

          <nav className={`flex-1 flex flex-col gap-1 ${sidebarCollapsed ? 'px-2 py-3' : 'px-3 py-2'}`}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`relative flex items-center gap-3 rounded-xl text-[13.5px] font-medium transition-all ${
                    sidebarCollapsed ? 'justify-center h-10 w-10 mx-auto' : 'px-3 h-10'
                  } ${
                    active
                      ? 'bg-primary/10 text-primary'
                      : 'text-foreground/70 hover:bg-accent hover:text-foreground'
                  }`}
                >
                  <Icon className="h-[17px] w-[17px] flex-shrink-0" />
                  {!sidebarCollapsed && <span className="flex-1">{item.label}</span>}
                  {sidebarCollapsed ? renderCollapsedBadge(item.path) : renderBadge(item.path)}
                </Link>
              );
            })}
          </nav>

          <div className="p-2 border-t border-border space-y-1">
            <button
              onClick={async () => { setLoggingOut(true); await signOut(); setLoggingOut(false); }}
              disabled={loggingOut}
              title={sidebarCollapsed ? 'Cerrar sesión' : undefined}
              className={`flex items-center gap-3 rounded-xl text-[13.5px] font-medium text-foreground/70 hover:bg-destructive/10 hover:text-destructive w-full transition-colors disabled:opacity-50 ${
                sidebarCollapsed ? 'justify-center h-10' : 'px-3 h-10'
              }`}
            >
              {loggingOut ? <Loader2 className="h-[17px] w-[17px] flex-shrink-0 animate-spin" /> : <LogOut className="h-[17px] w-[17px] flex-shrink-0" />}
              {!sidebarCollapsed && <span>Cerrar sesión</span>}
            </button>
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className={`flex items-center gap-3 rounded-xl text-[13.5px] font-medium text-foreground/60 hover:bg-accent w-full transition-colors ${
                sidebarCollapsed ? 'justify-center h-10' : 'px-3 h-10'
              }`}
            >
              <ChevronLeft className={`h-[17px] w-[17px] flex-shrink-0 transition-transform ${sidebarCollapsed ? 'rotate-180' : ''}`} />
              {!sidebarCollapsed && <span>Colapsar</span>}
            </button>
          </div>
        </div>
      </aside>

      <main
        className={`transition-[padding] duration-200 overflow-x-hidden ${sidebarCollapsed ? 'lg:pl-[64px]' : 'lg:pl-64'}`}
      >
        <FranjaSuscripcion />
        <PortalNotificationListener onNewNotification={incrementUnread} />
        <PortalPopupDialog />
        <CalendarLeaderAlerts />
        <div
          className="p-3 sm:p-5 lg:p-8 max-w-5xl mx-auto"
          style={{ paddingBottom: 'calc(6rem + env(safe-area-inset-bottom, 0px))' }}
        >
          {children}
        </div>
      </main>

      {/* Bottom nav móvil — app native feel */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 glass border-t border-border"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {bottomNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-current={active ? 'page' : undefined}
                className="relative flex flex-col items-center justify-center gap-1 py-1 active:scale-[0.94] transition-transform"
              >
                <span
                  className={`relative flex items-center justify-center h-8 w-12 rounded-full transition-colors ${
                    active ? 'bg-primary/12 text-primary' : 'text-muted-foreground'
                  }`}
                >
                  <Icon className="h-[19px] w-[19px]" />
                  {item.path === '/portal/messages' && unreadCount > 0 && (
                    <span className="absolute top-0.5 right-2 h-2 w-2 rounded-full bg-destructive ring-2 ring-background" />
                  )}
                </span>
                <span
                  className={`text-[10px] leading-none truncate max-w-[68px] px-1 ${
                    active ? 'font-semibold text-primary' : 'font-medium text-muted-foreground'
                  }`}
                >
                  {item.label.split(' ')[0]}
                </span>
              </Link>
            );
          })}

          {hasOverflow && (
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Más opciones"
              className="relative flex flex-col items-center justify-center gap-1 py-1 active:scale-[0.94] transition-transform"
            >
              <span
                className={`flex items-center justify-center h-8 w-12 rounded-full transition-colors ${
                  overflowActive ? 'bg-primary/12 text-primary' : 'text-muted-foreground'
                }`}
              >
                <Menu className="h-[19px] w-[19px]" />
              </span>
              <span
                className={`text-[10px] leading-none ${
                  overflowActive ? 'font-semibold text-primary' : 'font-medium text-muted-foreground'
                }`}
              >
                Más
              </span>
            </button>
          )}
        </div>
      </nav>

    </div>
  );
};

export default PortalLayout;
