import { AdminVisualContext } from '@/components/admin/PageHeader';
import '@/components/admin/adminVisual.css';
import { useConfirm } from '@/hooks/useConfirm';
import { sortMenu } from '@/lib/menuOrder';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { FranjaSuscripcion } from '@/components/plataforma/EstadoSuscripcion';
import { Button } from '@/components/ui/button';
import {
  LayoutDashboard,
  Users,
  Wallet,
  DollarSign,
  Plane,
  History,
  Settings,
  ChevronLeft,
  Search,
  ClipboardList,
  ScanLine,
  Package,
  ShoppingCart,
  FileText,
  MessageSquare,
  Sparkles,
  Contact,
  CalendarDays,
  Landmark,
} from 'lucide-react';
import { useState, useEffect, useCallback } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AdminMenu, AdminMobileBar, AdminMobileDrawer, AdminTopbar, AdminIconTooltip, adminPathActive, openAdminSearch, type AdminNavGroup } from '@/components/AdminNavigation';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import EmpresaLogo from '@/components/brand/EmpresaLogo';
import PageTransition from '@/components/PageTransition';
import { useKudosEnabled } from '@/hooks/useKudosEnabled';
import CalendarLeaderAlerts from '@/components/portal/CalendarLeaderAlerts';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { Suspense } from 'react';
const CommandPalette = lazyWithRetry(() => import('@/components/CommandPalette'));
import { useQueryClient } from '@tanstack/react-query';
import { usePendingRequestsCount, usePendingTicketsCount, useUnreadFeedbackCount, ADMIN_PENDING_REQUESTS_KEY, ADMIN_UNREAD_FEEDBACK_KEY, ADMIN_PENDING_TICKETS_KEY } from '@/lib/useAdminCounts';

const Layout = ({ children }: { children: React.ReactNode }) => {
  const { signOut, isAdmin, isHR, user } = useAuth();
  const confirm = useConfirm();
  const handleSignOut = async () => {
    if (!await confirm('Tendrás que iniciar sesión nuevamente para entrar al portal.', { title: '¿Cerrar sesión?', confirmLabel: 'Cerrar sesión', destructive: false })) return;
    setLoggingOut(true);
    try { await signOut(); } finally { setLoggingOut(false); }
  };
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('admin-sidebar-collapsed') === 'true'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('admin-sidebar-collapsed', String(sidebarCollapsed)); } catch { /* Storage can be unavailable. */ }
  }, [sidebarCollapsed]);
  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b' && window.matchMedia('(min-width: 1024px)').matches) {
        event.preventDefault();
        setSidebarCollapsed(value => !value);
      }
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, []);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) setMobileMenuOpen(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);
  useEffect(() => {
    document.documentElement.setAttribute('data-admin-visual', 'true');
    return () => document.documentElement.removeAttribute('data-admin-visual');
  }, []);
  // Contadores compartidos (React Query): la misma consulta alimenta el menú
  // y las tarjetas del inicio, sin duplicar peticiones.
  const queryClient = useQueryClient();
  const { data: pendingRequestsCount = 0 } = usePendingRequestsCount(isAdmin || isHR);
  const { data: pendingTicketsCount = 0 } = usePendingTicketsCount(isAdmin || isHR);
  const pendingTasksCount = pendingRequestsCount + pendingTicketsCount;
  useEffect(() => {
    if (isAdmin || isHR) void queryClient.invalidateQueries({ queryKey: ADMIN_PENDING_TICKETS_KEY });
  }, [location.pathname, isAdmin, isHR, queryClient]);
  const { data: unreadFeedback = 0 } = useUnreadFeedbackCount(isAdmin);
  const [canQuote, setCanQuote] = useState(false);
  const [paletteLoaded, setPaletteLoaded] = useState(false);
  useEffect(() => {
    if (paletteLoaded) return;
    const down = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setPaletteLoaded(true); }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, [paletteLoaded]);
  const { enabled: kudosEnabled } = useKudosEnabled();

  useEffect(() => {
    if (isAdmin) { setCanQuote(true); return; }
    if (!user) { setCanQuote(false); return; }
    supabase
      .from('employees')
      .select('puede_generar_cotizaciones')
      .eq('auth_user_id', user.id)
      .maybeSingle()
      .then(({ data }) => setCanQuote(!!(data as any)?.puede_generar_cotizaciones));
  }, [user, isAdmin]);

  const fetchPendingCount = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ADMIN_PENDING_REQUESTS_KEY });
  }, [queryClient]);

  useEffect(() => {
    fetchPendingCount();

    // Realtime subscription for new/updated requests
    const channel = supabase
      .channel('admin-tasks-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'employee_requests' },
        (payload) => {
          fetchPendingCount();
          const type = payload.new?.type;
          const labels: Record<string, string> = {
            vacation: 'vacaciones',
            advance: 'adelanto',
            justified_absence: 'falta justificada',
          };
          toast.info(`Nueva solicitud de ${labels[type] || type}`, {
            action: {
              label: 'Ver',
              onClick: () => window.location.assign('/tasks'),
            },
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'employee_requests' },
        () => fetchPendingCount()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchPendingCount]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isAdmin) return;
    const load = () => queryClient.invalidateQueries({ queryKey: ADMIN_UNREAD_FEEDBACK_KEY });
    const onRefresh = () => load();
    window.addEventListener('feedback-unread-refresh', onRefresh);
    const poll = window.setInterval(load, 60000);
    const channel = supabase
      .channel('admin-feedback-unread')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'feedback_comments' }, load)
      .subscribe();
    return () => { window.removeEventListener('feedback-unread-refresh', onRefresh); window.clearInterval(poll); supabase.removeChannel(channel); };
  }, [isAdmin, location.pathname, queryClient]);


  const navGroups: AdminNavGroup[] = [

    {
      label: 'Hoy',
      items: [
        { path: '/', label: 'Inicio', icon: LayoutDashboard },
        { path: '/attendance', label: 'Asistencia', icon: ScanLine },
        { path: '/payroll', label: 'Quincena a pagar', icon: Wallet },
        { path: '/vacations', label: 'Vacaciones', icon: Plane },
        { path: '/tasks', label: 'Tareas', icon: ClipboardList, badge: pendingTasksCount },
      ],
    },
    {
      label: '',
      items: isAdmin ? [{ path: '/calendario', label: 'Calendario', icon: CalendarDays }] : [],
    },
    {
      label: 'Nómina',
      items: [
        { path: '/novedades', label: 'Novedades', icon: DollarSign },
        { path: '/history', label: 'Historial y recibos', icon: History },
        { path: '/pagos-patronales', label: 'Pagos patronales', icon: Landmark },
      ],
    },
    {
      label: 'Personal',
      items: [
        { path: '/employees', label: 'Empleados', icon: Users },
        ...(kudosEnabled ? [{ path: '/kudos', label: 'Reconocimientos', icon: Sparkles }] : []),
      ],
    },
    {
      label: 'Abasto',
      items: [
        { path: '/supply-orders', label: 'Insumos', icon: Package },
        { path: '/compras', label: 'Compras', icon: ShoppingCart },
        ...(isAdmin ? [{ path: '/gastos-sucursal', label: 'Gastos de sucursal', icon: Wallet }] : []),
        { path: '/proveedores', label: 'Agenda Proveedores', icon: Contact },
      ],
    },
    {
      label: 'Clientes',
      items: [
        ...(canQuote ? [{ path: '/cotizaciones', label: 'Cotizaciones', icon: FileText }] : []),
        ...(isAdmin
          ? [
              { path: '/portal/feedback', label: 'Quejas y sugerencias', icon: MessageSquare, badge: unreadFeedback },
            ]
          : []),
      ],
    },
    {
      label: 'Sistema',
      items: [
        { path: '/settings', label: 'Configuración', icon: Settings },
      ],
    },
  ].filter((g) => g.items.length > 0).map((g) => ({ ...g, items: sortMenu(g.items) }));





  const userInitial = (user?.user_metadata?.nombre || user?.user_metadata?.full_name || user?.email || 'U').trim().slice(0, 1).toUpperCase();

  return (
    <AdminVisualContext.Provider value={true}><div data-admin-shell className="min-h-screen min-w-0 bg-background">
      <header className="bg-background border-b border-border pt-safe pl-safe pr-safe lg:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <Link to="/" aria-label="Inicio" className="flex min-h-11 items-center"><EmpresaLogo imgClassName="h-9 max-w-[58vw]" textClassName="text-base truncate max-w-[50vw]" /></Link>
          <Button variant="ghost" size="icon" aria-label="Abrir búsqueda" onClick={openAdminSearch} className="h-11 w-11"><Search className="h-5 w-5" /></Button>
        </div>
      </header>

      <AdminMobileDrawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} groups={navGroups} pathname={location.pathname} onSignOut={handleSignOut} loggingOut={loggingOut} />

      <aside aria-label="Navegación de administrador" className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 motion-reduce:transition-none lg:flex ${sidebarCollapsed ? 'w-[60px]' : 'w-[232px]'}`}>
        <div className={`flex h-[60px] shrink-0 items-center justify-center border-b border-sidebar-border ${sidebarCollapsed ? 'px-2' : 'px-4'}`}>
          <Link to="/" aria-label="Inicio" className="flex h-full w-full min-w-0 items-center justify-center">
            <EmpresaLogo variant="oscuro" compact={sidebarCollapsed} className="max-h-full max-w-full text-sidebar-foreground" imgClassName={`max-h-full max-w-full ${sidebarCollapsed ? 'h-6' : 'h-11'}`} textClassName="truncate text-sm" />
          </Link>
        </div>
        <AdminMenu groups={navGroups} pathname={location.pathname} collapsed={sidebarCollapsed} />
        <TooltipProvider delayDuration={150}><div className="space-y-1 border-t border-sidebar-border p-2">
          <AdminIconTooltip label={sidebarCollapsed ? 'Expandir menú (Ctrl B)' : 'Colapsar menú (Ctrl B)'} enabled={sidebarCollapsed}>
            <Button variant="ghost" onClick={() => setSidebarCollapsed(value => !value)} aria-label={sidebarCollapsed ? 'Expandir menú' : 'Colapsar menú'} aria-expanded={!sidebarCollapsed} className={"admin-touch " + (`h-10 w-full gap-2.5 text-[13px] text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground ${sidebarCollapsed ? 'justify-center px-0' : 'justify-start px-3'}`)}><ChevronLeft className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${sidebarCollapsed ? 'rotate-180' : ''}`} />{!sidebarCollapsed && <span>Colapsar</span>}</Button>
          </AdminIconTooltip>
        </div></TooltipProvider>
      </aside>

      <CalendarLeaderAlerts />
      <div className={`min-w-0 transition-[padding] duration-200 motion-reduce:transition-none ${sidebarCollapsed ? 'lg:pl-[60px]' : 'lg:pl-[232px]'}`}>
        <FranjaSuscripcion />
        <AdminTopbar groups={navGroups} pathname={location.pathname} initial={userInitial} onSignOut={handleSignOut} loggingOut={loggingOut} />
        <main className="min-w-0 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8"><PageTransition>{children}</PageTransition></div>
        </main>
      </div>

      <AdminMobileBar pathname={location.pathname} pending={pendingTasksCount} unread={unreadFeedback} open={mobileMenuOpen} onMore={() => setMobileMenuOpen(true)} />
      <Suspense fallback={null}>
        {paletteLoaded && <CommandPalette defaultOpen />}
      </Suspense>
    </div></AdminVisualContext.Provider>
  );
};

export default Layout;
