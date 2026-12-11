import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { EmptyState } from '@/components/admin/EmptyState';
import BranchExpenses from '@/components/gastos/BranchExpenses';

/** Gastos de todas las sucursales: solo administradores. */
export default function BranchExpensesAdmin() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <EmptyState icon={ShieldAlert} title="Solo administradores" text="Los gastos de sucursal los consulta un administrador." />;
  return <BranchExpenses />;
}
