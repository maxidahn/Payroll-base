import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface KudoCategory {
  key: string;
  label: string;
  emoji: string;
}

export interface KudoRow {
  id: string;
  from_employee_id: string;
  to_employee_id: string;
  category: string;
  message: string;
  notify_manager: boolean;
  hidden: boolean;
  hidden_reason: string | null;
  created_at: string;
  from?: { id: string; nombre: string; apellido: string; avatar_url: string | null; sucursal: string | null };
  to?: { id: string; nombre: string; apellido: string; avatar_url: string | null; sucursal: string | null };
}

export const DEFAULT_CATEGORIES: KudoCategory[] = [
  { key: 'teamwork', label: 'Trabajo en equipo', emoji: '🤝' },
  { key: 'service', label: 'Excelencia en el servicio', emoji: '⭐' }, // cambia de nombre con el giro (src/lib/giro.ts),
  { key: 'vibe', label: 'Buena onda', emoji: '💛' },
  { key: 'initiative', label: 'Iniciativa', emoji: '🚀' },
  { key: 'save', label: 'Salvada del día', emoji: '🦸' },
];

export function useKudoCategories() {
  const [categories, setCategories] = useState<KudoCategory[]>(DEFAULT_CATEGORIES);
  useEffect(() => {
    supabase
      .from('configuraciones')
      .select('valor')
      .eq('clave', 'kudos_categories')
      .maybeSingle()
      .then(({ data }) => {
        if (!data?.valor) return;
        try {
          const parsed = JSON.parse(data.valor);
          if (Array.isArray(parsed) && parsed.length) setCategories(parsed);
        } catch { /* ignore */ }
      });
  }, []);
  return categories;
}

export function useKudosFeed(limit = 10, includeHidden = false) {
  const [kudos, setKudos] = useState<KudoRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    let query = supabase
      .from('kudos')
      .select(`
        id, from_employee_id, to_employee_id, category, message, notify_manager, hidden, hidden_reason, created_at,
        from:employees!kudos_from_employee_id_fkey (id, nombre, apellido, avatar_url, sucursal),
        to:employees!kudos_to_employee_id_fkey (id, nombre, apellido, avatar_url, sucursal)
      `)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (!includeHidden) query = query.eq('hidden', false);
    const { data } = await query;
    setKudos((data || []) as any);
    setLoading(false);
  }, [limit, includeHidden]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel('kudos-feed-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'kudos' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  return { kudos, loading, reload: load };
}

export function getCategoryMeta(catKey: string, categories: KudoCategory[]): KudoCategory {
  return categories.find((c) => c.key === catKey) || { key: catKey, label: catKey, emoji: '👏' };
}
