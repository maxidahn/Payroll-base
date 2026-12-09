import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { preloadRoute } from '@/lib/routePreload';
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ChevronRight, ClipboardList, LayoutDashboard, LogOut, MoreHorizontal, Search, Users, Wallet, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export type AdminNavItem = { path: string; label: string; icon: LucideIcon; badge?: number; external?: boolean };
export type AdminNavGroup = { label: string; items: AdminNavItem[] };
export const adminPathActive = (pathname: string, path: string) => path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`);

// Open the existing palette through its existing keyboard listener, without changing its API or queries.
export const openAdminSearch = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));

export function AdminIconTooltip({ label, enabled, children }: { label: string; enabled: boolean; children: React.ReactElement }) {
  if (!enabled) return children;
  return <Tooltip><TooltipTrigger asChild>{children}</TooltipTrigger><TooltipContent side="right" className="motion-reduce:animate-none">{label}</TooltipContent></Tooltip>;
}

export function AdminMenu({ groups, pathname, collapsed = false, mobile = false, onNavigate }: { groups: AdminNavGroup[]; pathname: string; collapsed?: boolean; mobile?: boolean; onNavigate?: () => void }) {
  const reduced = useReducedMotion();
  return <TooltipProvider delayDuration={150}><LayoutGroup id={mobile ? 'admin-drawer' : 'admin-sidebar'}>
    <nav aria-label={mobile ? 'Menú completo' : 'Menú principal'} className={`flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-2 py-3 ${mobile ? 'gap-2' : 'gap-1'}`}>
      {groups.map((group, index) => <div key={group.label || group.items[0]?.path} className="flex flex-col gap-0.5">
        {index > 0 && (collapsed || !group.label || !groups[index - 1]?.label) && <div className={collapsed ? 'mx-auto my-2 h-px w-6 bg-sidebar-border' : 'mx-3 my-2 h-px bg-sidebar-border'} />}
        {!collapsed && group.label && <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase text-sidebar-foreground/45">{group.label}</p>}
        {group.items.map(item => {
          const active = adminPathActive(pathname, item.path);
          const Icon = item.icon;
          return <AdminIconTooltip key={item.path} label={item.label} enabled={collapsed}>
            <Link to={item.path} onPointerEnter={() => preloadRoute(item.path)} onTouchStart={() => preloadRoute(item.path)} onFocus={() => preloadRoute(item.path)} target={item.external ? '_blank' : undefined} rel={item.external ? 'noopener noreferrer' : undefined} onClick={onNavigate} aria-label={collapsed ? item.label : undefined} aria-current={active ? 'page' : undefined}
              className={`relative flex shrink-0 items-center gap-3 rounded-lg transition-colors motion-reduce:transition-none ${mobile ? 'min-h-11 px-4 text-[15px]' : collapsed ? 'mx-auto h-10 w-10 justify-center' : 'h-10 px-3 text-[13.5px]'}  ${active ? 'bg-sidebar-primary/12 font-semibold text-sidebar-primary' : 'font-medium text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground'}`}>
              {active && <motion.span layoutId="active-item" transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 34 }} className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-sidebar-primary" />}
              <span className="relative shrink-0"><Icon className={mobile ? 'h-[19px] w-[19px]' : 'h-[17px] w-[17px]'} />
                {collapsed && !!item.badge && <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-semibold text-destructive-foreground">{item.badge}</span>}
              </span>
              {!collapsed && <><span className="min-w-0 flex-1 truncate">{item.label}</span>{!!item.badge && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-semibold text-destructive-foreground">{item.badge}</span>}</>}
            </Link>
          </AdminIconTooltip>;
        })}
      </div>)}
    </nav>
  </LayoutGroup></TooltipProvider>;
}

export function AdminMobileBar({ pathname, pending, unread, open, onMore }: { pathname: string; pending: number; unread: number; open: boolean; onMore: () => void }) {
  const reduced = useReducedMotion();
  const destinations = [
    { path: '/', label: 'Inicio', icon: LayoutDashboard },
    { path: '/payroll', label: 'Quincena', icon: Wallet },
    { path: '/tasks', label: 'Tareas', icon: ClipboardList },
    { path: '/employees', label: 'Empleados', icon: Users },
  ];
  const moreActive = open || !destinations.some(item => adminPathActive(pathname, item.path));
  return <LayoutGroup id="admin-bottom"><nav aria-label="Navegación móvil" className="glass fixed inset-x-0 bottom-0 z-40 border-t border-border pb-[env(safe-area-inset-bottom,0px)] pl-safe pr-safe lg:hidden">
    <div className="grid h-16 grid-cols-5">
      {destinations.map(item => {
        const active = !open && adminPathActive(pathname, item.path);
        const Icon = item.icon;
        return <Link key={item.path} to={item.path} onPointerEnter={() => preloadRoute(item.path)} onTouchStart={() => preloadRoute(item.path)} onFocus={() => preloadRoute(item.path)} aria-current={active ? 'page' : undefined} className={`relative flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? 'font-semibold text-primary' : 'text-muted-foreground'}`}>
          {active && <motion.span layoutId="bottom-active" transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 34 }} className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-primary" />}
          <span className="relative"><Icon className="h-5 w-5" />{item.path === '/tasks' && pending > 0 && <span className="absolute -right-3 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-semibold text-destructive-foreground">{pending}</span>}</span>
          <span className="text-[11px]">{item.label}</span>
        </Link>;
      })}
      <Button variant="ghost" onClick={onMore} aria-label="Más" aria-haspopup="dialog" aria-expanded={open} className={"admin-touch " + (`relative h-16 min-w-0 flex-col gap-1 rounded-none px-0 ${moreActive ? 'font-semibold text-primary' : 'text-muted-foreground'}`)}>
        {moreActive && <motion.span layoutId="bottom-active" transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 34 }} className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-primary" />}
        <span className="relative"><MoreHorizontal className="h-5 w-5" />{unread > 0 && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-destructive ring-2 ring-background" />}</span>
        <span className="text-[11px]">Más</span>
      </Button>
    </div>
  </nav></LayoutGroup>;
}

export function AdminMobileDrawer({ open, onOpenChange, groups, pathname, onSignOut, loggingOut }: { open: boolean; onOpenChange: (open: boolean) => void; groups: AdminNavGroup[]; pathname: string; onSignOut: () => void; loggingOut: boolean }) {
  const reduced = useReducedMotion();
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta || !open) return;
    const previous = meta.content;
    const sidebar = getComputedStyle(document.documentElement).getPropertyValue('--sidebar-background').trim();
    const color = sidebar ? `hsl(${sidebar.split(' ').join(', ')})` : '#1c1917';
    meta.content = color;
    // Safari iOS 26 ignores theme-color and tints the status bar from the page background or a full-width fixed element at the top.
    const html = document.documentElement.style.backgroundColor;
    const body = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = color;
    document.body.style.backgroundColor = color;
    return () => { meta.content = previous; document.documentElement.style.backgroundColor = html; document.body.style.backgroundColor = body; };
  }, [open]);
  return <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}><DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/40 lg:hidden" />
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[max(env(safe-area-inset-top,0px),4px)] bg-sidebar lg:hidden" />
    <DialogPrimitive.Content asChild aria-describedby={undefined} onCloseAutoFocus={event => { event.preventDefault(); document.querySelector<HTMLButtonElement>('[aria-label="Más"]')?.focus(); }}>
      <motion.div initial={reduced ? false : { x: '-100%' }} animate={{ x: 0 }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 310, damping: 32 }} className="fixed inset-y-0 left-0 z-50 flex w-[86vw] max-w-[19rem] flex-col border-r border-sidebar-border bg-sidebar pt-safe shadow-elev-lg lg:hidden">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border bg-sidebar px-4">
          <DialogPrimitive.Title className="text-sm font-semibold text-sidebar-foreground">Menú</DialogPrimitive.Title>
          <DialogPrimitive.Close asChild><Button variant="ghost" size="icon" aria-label="Cerrar menú" className="h-11 w-11 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"><X className="h-5 w-5" /></Button></DialogPrimitive.Close>
        </div>
        <AdminMenu mobile groups={groups} pathname={pathname} onNavigate={() => onOpenChange(false)} />
        <div className="shrink-0 space-y-1 border-t border-sidebar-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
          <Button variant="ghost" disabled={loggingOut} onClick={onSignOut} className="h-11 w-full justify-start gap-3 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground admin-touch"><LogOut className="h-5 w-5" />Cerrar sesión</Button>
        </div>
      </motion.div>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal></DialogPrimitive.Root>;
}

export function AdminTopbar({ groups, pathname, initial, onSignOut, loggingOut }: { groups: AdminNavGroup[]; pathname: string; initial: string; onSignOut: () => void; loggingOut: boolean }) {
  const group = groups.find(group => group.items.some(item => adminPathActive(pathname, item.path)));
  const item = group?.items.find(item => adminPathActive(pathname, item.path));
  const detail = item && pathname !== item.path ? (item.path === '/employees' ? pathname === '/employees/new' ? 'Nuevo empleado' : 'Ficha' : 'Detalle') : undefined;
  return <header className="bg-background hidden h-[60px] items-center justify-between gap-4 border-b border-border px-6 lg:flex">
    <nav aria-label="Migas de pan" className="min-w-0"><ol className="flex min-w-0 items-center gap-2 text-[13px]">
      {group?.label && <li className="shrink-0 text-muted-foreground">{group.label}</li>}
      {item && <>{group?.label && <li aria-hidden="true"><ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /></li>}<li className="truncate"><Link to={item.path} aria-current={!detail ? 'page' : undefined} className="font-medium hover:text-primary">{item.label}</Link></li></>}
      {detail && <><li aria-hidden="true"><ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /></li><li aria-current="page" className="font-medium">{detail}</li></>}
    </ol></nav>
    <div className="flex shrink-0 items-center gap-4">
      <Button variant="outline" onClick={openAdminSearch} className="h-9 gap-3 bg-background/60 text-[12px] font-normal text-muted-foreground"><Search className="h-4 w-4" /><span>Buscar empleado, pantalla o acción</span><kbd className="ml-3 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px]">Ctrl K</kbd></Button>
      <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="Menú de usuario" className="h-9 w-9 rounded-full bg-primary/10 font-semibold text-primary">{initial}</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="motion-reduce:animate-none rounded-xl shadow-elev-lg"><DropdownMenuItem disabled={loggingOut} onSelect={onSignOut} className="gap-2 admin-touch"><LogOut className="h-4 w-4" />Cerrar sesión</DropdownMenuItem></DropdownMenuContent>
      </DropdownMenu>
    </div>
  </header>;
}