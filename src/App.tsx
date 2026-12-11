import { ConfirmProvider } from '@/hooks/useConfirm';
import React, { useEffect, lazy, Suspense } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ProtectedRoute, EmployeeProtectedRoute, ComprasProtectedRoute } from "@/components/ProtectedRoute";
import { CotizacionesAccessRoute } from "@/components/CotizacionesAccessRoute";
import ErrorBoundary from "@/components/ErrorBoundary";
import { EstadoSuscripcion } from "@/components/plataforma/EstadoSuscripcion";
import { Layout, PortalLayout, SectionTabs } from "@/components/LazyShells";
import { Loader2 } from "lucide-react";
import { lazyWithRetry } from "@/lib/lazyWithRetry";

// Eager: auth + dashboard (entry routes)
import Auth from "./pages/Auth";
const NotFound = lazyWithRetry(() => import("./pages/NotFound"));
const ResetPassword = lazyWithRetry(() => import("./pages/ResetPassword"));

// Lazy: heavy admin pages
const Dashboard = lazyWithRetry(() => import("./pages/Dashboard"));
const Employees = lazyWithRetry(() => import("./pages/Employees"));
const EmployeeForm = lazyWithRetry(() => import("./pages/EmployeeForm"));
const Payroll = lazyWithRetry(() => import("./pages/Payroll"));
const EmployerPayments = lazyWithRetry(() => import("./pages/EmployerPayments"));
const Novedades = lazyWithRetry(() => import("./pages/Novedades"));
const GeneratePayrolls = lazyWithRetry(() => import("./pages/GeneratePayrolls"));
const Vacations = lazyWithRetry(() => import("./pages/Vacations"));
const History = lazyWithRetry(() => import("./pages/History"));
const Settings = lazyWithRetry(() => import("./pages/Settings"));
const Tasks = lazyWithRetry(() => import("./pages/Tasks"));
const AttendanceAdmin = lazyWithRetry(() => import("./pages/AttendanceAdmin"));
const SupplyOrders = lazyWithRetry(() => import("./pages/SupplyOrders"));
const Purchases = lazyWithRetry(() => import("./pages/Purchases"));
const Cotizaciones = lazyWithRetry(() => import("./pages/Cotizaciones"));
const CotizacionForm = lazyWithRetry(() => import("./pages/CotizacionForm"));
const CotizacionClientes = lazyWithRetry(() => import("./pages/CotizacionClientes"));
const Kudos = lazyWithRetry(() => import("./pages/Kudos"));
const BranchExpensesAdmin = lazyWithRetry(() => import("./pages/BranchExpensesAdmin"));
const PortalBranchExpenses = lazyWithRetry(() => import("./pages/portal/PortalBranchExpenses"));

// Lazy: portal pages
const PortalDashboard = lazyWithRetry(() => import("./pages/portal/PortalDashboard"));
const PortalPayroll = lazyWithRetry(() => import("./pages/portal/PortalPayroll"));
const PortalSolicitudes = lazyWithRetry(() => import("./pages/portal/PortalSolicitudes"));
const PortalProfile = lazyWithRetry(() => import("./pages/portal/PortalProfile"));
const PortalDocuments = lazyWithRetry(() => import("./pages/portal/PortalDocuments"));
const Academia = lazyWithRetry(() => import("./components/academia/Academia"));
const PortalAttendance = lazyWithRetry(() => import("./pages/portal/PortalAttendance"));
const PortalMessages = lazyWithRetry(() => import("./pages/portal/PortalMessages"));
const PortalSupplyOrders = lazyWithRetry(() => import("./pages/portal/PortalSupplyOrders"));
const PortalBuyerSupplies = lazyWithRetry(() => import("./pages/portal/PortalBuyerSupplies"));
const Providers = lazyWithRetry(() => import("./pages/Providers"));
const CalendarPage = lazyWithRetry(() => import("./pages/Calendar"));
const PortalPurchases = lazyWithRetry(() => import("./pages/portal/PortalPurchases"));
const ComprasExterno = lazyWithRetry(() => import("./pages/compras/ComprasExterno"));
const PortalMiSucursal = lazyWithRetry(() => import("./pages/portal/PortalMiSucursal"));
const PortalLeaderChecklist = lazyWithRetry(() => import("./pages/portal/PortalLeaderChecklist"));
const PortalFeedback = lazyWithRetry(() => import("./pages/portal/PortalFeedback"));
const PublicFeedback = lazyWithRetry(() => import("./pages/PublicFeedback"));


// Los avisos de radix se montan aparte; su almacén ya guarda los avisos pendientes.
const Toaster = lazyWithRetry(() => import("@/components/ui/toaster").then((m) => ({ default: m.Toaster })));

const RouteFallback = () => (
  <div className="min-h-[40vh] flex items-center justify-center">
    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
  </div>
);

const withSuspense = (node: React.ReactNode) => (
  <Suspense fallback={<RouteFallback />}>{node}</Suspense>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const AppDocumentGuards = () => {
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    const previousLang = html.getAttribute('lang');
    const previousHtmlTranslate = html.getAttribute('translate');
    const previousBodyTranslate = body.getAttribute('translate');
    const bodyHadNoTranslateClass = body.classList.contains('notranslate');

    html.setAttribute('lang', 'es-MX');
    html.setAttribute('translate', 'no');
    body.setAttribute('translate', 'no');
    body.classList.add('notranslate');

    return () => {
      if (previousLang) html.setAttribute('lang', previousLang);
      else html.removeAttribute('lang');

      if (previousHtmlTranslate) html.setAttribute('translate', previousHtmlTranslate);
      else html.removeAttribute('translate');

      if (previousBodyTranslate) body.setAttribute('translate', previousBodyTranslate);
      else body.removeAttribute('translate');

      if (!bodyHadNoTranslateClass) {
        body.classList.remove('notranslate');
      }
    };
  }, []);

  return null;
};

const App = () => (
  <div className="notranslate" translate="no">
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Suspense fallback={null}><Toaster /></Suspense>
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <AppDocumentGuards />
            <ThemeProvider>
              <ErrorBoundary>
                <ConfirmProvider>
                <EstadoSuscripcion>
                <Routes>
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/reset-password" element={withSuspense(<ResetPassword />)} />
                  <Route path="/feedback/:sucursalId" element={withSuspense(<PublicFeedback />)} />

                  {/* Admin/HR routes */}
                  <Route path="/" element={<ProtectedRoute><Layout>{withSuspense(<Dashboard />)}</Layout></ProtectedRoute>} />
                  <Route path="/employees" element={<ProtectedRoute><Layout><SectionTabs section="personal" />{withSuspense(<Employees />)}</Layout></ProtectedRoute>} />
                  <Route path="/employees/new" element={<ProtectedRoute><Layout>{withSuspense(<EmployeeForm />)}</Layout></ProtectedRoute>} />
                  <Route path="/employees/:id" element={<ProtectedRoute><Layout>{withSuspense(<EmployeeForm />)}</Layout></ProtectedRoute>} />
                  <Route path="/payroll" element={<ProtectedRoute><Layout><SectionTabs section="nomina" />{withSuspense(<Payroll />)}</Layout></ProtectedRoute>} />
                  <Route path="/novedades" element={<ProtectedRoute><Layout><SectionTabs section="nomina" />{withSuspense(<Novedades />)}</Layout></ProtectedRoute>} />
                  <Route path="/generate-payrolls" element={<ProtectedRoute><Layout>{withSuspense(<GeneratePayrolls />)}</Layout></ProtectedRoute>} />
                  <Route path="/vacations" element={<ProtectedRoute><Layout><SectionTabs section="personal" />{withSuspense(<Vacations />)}</Layout></ProtectedRoute>} />
                  <Route path="/history" element={<ProtectedRoute><Layout><SectionTabs section="nomina" />{withSuspense(<History />)}</Layout></ProtectedRoute>} />
                  <Route path="/pagos-patronales" element={<ProtectedRoute><Layout><SectionTabs section="nomina" />{withSuspense(<EmployerPayments />)}</Layout></ProtectedRoute>} />
                  <Route path="/tasks" element={<ProtectedRoute><Layout>{withSuspense(<Tasks />)}</Layout></ProtectedRoute>} />
                  <Route path="/settings" element={<ProtectedRoute><Layout>{withSuspense(<Settings />)}</Layout></ProtectedRoute>} />

                  <Route path="/attendance" element={<ProtectedRoute><Layout>{withSuspense(<AttendanceAdmin />)}</Layout></ProtectedRoute>} />
                  <Route path="/supply-orders" element={<ProtectedRoute><Layout>{withSuspense(<SupplyOrders />)}</Layout></ProtectedRoute>} />
                  <Route path="/proveedores" element={<ProtectedRoute><Layout>{withSuspense(<Providers />)}</Layout></ProtectedRoute>} />
                  <Route path="/calendario" element={<ProtectedRoute><Layout>{withSuspense(<CalendarPage />)}</Layout></ProtectedRoute>} />
                  <Route path="/compras-externo" element={<ComprasProtectedRoute>{withSuspense(<ComprasExterno />)}</ComprasProtectedRoute>} />
                  <Route path="/compras" element={<ProtectedRoute><Layout>{withSuspense(<Purchases />)}</Layout></ProtectedRoute>} />
                  <Route path="/kudos" element={<ProtectedRoute><Layout><SectionTabs section="personal" />{withSuspense(<Kudos />)}</Layout></ProtectedRoute>} />

                  <Route path="/cotizaciones" element={<CotizacionesAccessRoute>{withSuspense(<Cotizaciones />)}</CotizacionesAccessRoute>} />
                  <Route path="/cotizaciones/nueva" element={<CotizacionesAccessRoute>{withSuspense(<CotizacionForm />)}</CotizacionesAccessRoute>} />
                  <Route path="/cotizaciones/:id" element={<CotizacionesAccessRoute>{withSuspense(<CotizacionForm />)}</CotizacionesAccessRoute>} />
                  <Route path="/cotizaciones/clientes" element={<CotizacionesAccessRoute>{withSuspense(<CotizacionClientes />)}</CotizacionesAccessRoute>} />

                  {/* Employee portal routes */}
                  <Route path="/portal" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalDashboard />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/messages" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalMessages />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/payroll" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalPayroll />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/solicitudes" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalSolicitudes />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/novedades" element={<Navigate to="/portal/solicitudes" replace />} />
                  <Route path="/portal/profile" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalProfile />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/documents" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalDocuments />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/academia" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<Academia />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/attendance" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalAttendance />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/supply-orders" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalSupplyOrders />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/comprar-insumos" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalBuyerSupplies />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/proveedores" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<Providers />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/calendario" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<CalendarPage />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/compras" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalPurchases />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/mi-sucursal" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalMiSucursal />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/gastos-sucursal" element={<ProtectedRoute><Layout>{withSuspense(<BranchExpensesAdmin />)}</Layout></ProtectedRoute>} />
                  <Route path="/portal/gastos" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalBranchExpenses />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/checklist" element={<EmployeeProtectedRoute><PortalLayout>{withSuspense(<PortalLeaderChecklist />)}</PortalLayout></EmployeeProtectedRoute>} />
                  <Route path="/portal/feedback" element={<ProtectedRoute><Layout>{withSuspense(<PortalFeedback />)}</Layout></ProtectedRoute>} />

                  {/* Modo Empleado: vista previa del portal para admin/HR */}

                  {/* Redirects from old portal routes */}
                  <Route path="/portal/vacations" element={<Navigate to="/portal/solicitudes" replace />} />
                  <Route path="/portal/advances" element={<Navigate to="/portal/solicitudes" replace />} />
                  <Route path="/portal/absences" element={<Navigate to="/portal/solicitudes" replace />} />
                  <Route path="/portal/schedule" element={<Navigate to="/portal/solicitudes" replace />} />
                  <Route path="/portal/branch-transfer" element={<Navigate to="/portal/solicitudes" replace />} />

                  <Route path="*" element={withSuspense(<NotFound />)} />
                </Routes>
                </EstadoSuscripcion>
                </ConfirmProvider>
              </ErrorBoundary>
            </ThemeProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </div>
);


export default App;
