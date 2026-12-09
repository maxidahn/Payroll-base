import { Suspense, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';

// Los marcos de cada portal se cargan aparte para que el inicio de sesión
// no descargue código del admin, ni del portal de empleados.
const LayoutImpl = lazyWithRetry(() => import('@/components/Layout'));
const PortalLayoutImpl = lazyWithRetry(() => import('@/components/PortalLayout'));
const SectionTabsImpl = lazyWithRetry(() => import('@/components/admin/SectionTabs'));

const ShellFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
  </div>
);

export const Layout = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={<ShellFallback />}><LayoutImpl>{children}</LayoutImpl></Suspense>
);
export const PortalLayout = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={<ShellFallback />}><PortalLayoutImpl>{children}</PortalLayoutImpl></Suspense>
);
export const SectionTabs = (props: { section: 'personal' | 'nomina' }) => (
  <Suspense fallback={null}><SectionTabsImpl {...props} /></Suspense>
);
