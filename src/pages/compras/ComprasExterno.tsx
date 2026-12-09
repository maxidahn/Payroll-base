import { nombreEmpresa } from '@/lib/empresa';
import { useState } from 'react';
import { LogOut, Receipt, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import PortalPurchases from '@/pages/portal/PortalPurchases';
import PortalBuyerSupplies from '@/pages/portal/PortalBuyerSupplies';

/** Área aislada del rol Compras: solo tickets propios y lista de compras, sin datos de personal. */
const ComprasExterno = () => {
  const { signOut, user } = useAuth();
  const [tab, setTab] = useState<'tickets' | 'lista'>('tickets');
  return (
    <div className="min-h-screen bg-background" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground">{nombreEmpresa()} · Compras</p>
            <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => signOut()}><LogOut className="mr-1 h-4 w-4" />Salir</Button>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-2 px-4 pb-2">
          <Button size="sm" variant={tab === 'tickets' ? 'default' : 'outline'} onClick={() => setTab('tickets')}><Receipt className="mr-1 h-4 w-4" />Tickets</Button>
          <Button size="sm" variant={tab === 'lista' ? 'default' : 'outline'} onClick={() => setTab('lista')}><ShoppingCart className="mr-1 h-4 w-4" />Lista de compras</Button>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-4" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {tab === 'tickets' ? <PortalPurchases comprasMode /> : <PortalBuyerSupplies />}
      </main>
    </div>
  );
};
export default ComprasExterno;
