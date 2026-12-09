import { supabase } from '@/integrations/supabase/client';

let cachedDates: Set<string> | null = null;
let inflight: Promise<Set<string>> | null = null;

export async function getHolidayDates(): Promise<Set<string>> {
  if (cachedDates) return cachedDates;
  if (inflight) return inflight;
  inflight = (async () => {
    const { data } = await supabase.from('holidays').select('fecha');
    const set = new Set<string>((data || []).map((h: any) => h.fecha as string));
    cachedDates = set;
    inflight = null;
    return set;
  })();
  return inflight;
}

export function invalidateHolidaysCache() {
  cachedDates = null;
  inflight = null;
}

export async function isHoliday(fecha: string): Promise<boolean> {
  const set = await getHolidayDates();
  return set.has(fecha);
}
