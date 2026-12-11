// Precarga solo el código de una pantalla (no sus datos) al apoyar el dedo
// o pasar el cursor por su entrada del menú.
const loaders: Record<string, () => Promise<unknown>> = {
  '/': () => import('@/pages/Dashboard'),
  '/attendance': () => import('@/pages/AttendanceAdmin'),
  '/payroll': () => import('@/pages/Payroll'),
  '/vacations': () => import('@/pages/Vacations'),
  '/tasks': () => import('@/pages/Tasks'),
  '/calendario': () => import('@/pages/Calendar'),
  '/novedades': () => import('@/pages/Novedades'),
  '/history': () => import('@/pages/History'),
  '/pagos-patronales': () => import('@/pages/EmployerPayments'),
  '/employees': () => import('@/pages/Employees'),
  '/kudos': () => import('@/pages/Kudos'),
  '/supply-orders': () => import('@/pages/SupplyOrders'),
  '/compras': () => import('@/pages/Purchases'),
  '/gastos-sucursal': () => import('@/pages/BranchExpensesAdmin'),
  '/proveedores': () => import('@/pages/Providers'),
  '/cotizaciones': () => import('@/pages/Cotizaciones'),
  '/portal/feedback': () => import('@/pages/portal/PortalFeedback'),
  '/settings': () => import('@/pages/Settings'),
};
const done = new Set<string>();
export function preloadRoute(path: string) {
  if (done.has(path)) return;
  const load = loaders[path];
  if (!load) return;
  done.add(path);
  load().catch(() => done.delete(path));
}
