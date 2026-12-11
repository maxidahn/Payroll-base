import { supabase } from '@/integrations/supabase/client';
import { groupContributions, type ContributionGroup, type ContributionRow } from '@/lib/employerPaymentSplit';

export type ContributionsMap = Record<string, ContributionGroup[]>;

/**
 * Aportaciones patronales por empleado para un recibo. Solo existen en segundas quincenas.
 * La función de base de datos limita a cada empleado a lo suyo; admin/RRHH ven a todos.
 */
export async function fetchEmployerContributions(periodo: string): Promise<ContributionsMap> {
  if (!periodo?.endsWith('Q2')) return {};
  const { data, error } = await supabase.rpc('get_employer_contributions', { p_periodo: periodo });
  if (error) throw error;
  const byEmployee: Record<string, ContributionRow[]> = {};
  ((data || []) as ContributionRow[]).forEach(r => { (byEmployee[r.employee_id] ||= []).push(r); });
  return Object.fromEntries(Object.entries(byEmployee).map(([id, rows]) => [id, groupContributions(rows)]));
}

export const employerContributionsKey = (periodo: string) => ['employer-contributions', periodo] as const;
