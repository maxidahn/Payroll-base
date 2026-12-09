import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

const EVENT = 'kudos-enabled-changed';

export const dispatchKudosEnabledChanged = (value: boolean) => {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: value }));
};

let cached: boolean | null = null;
let inflight: Promise<boolean> | null = null;

const fetchEnabled = async (): Promise<boolean> => {
  if (cached !== null) return cached;
  if (inflight) return inflight;
  inflight = (async () => {
    const { data } = await supabase
      .from('configuraciones')
      .select('valor')
      .eq('clave', 'kudos_enabled')
      .maybeSingle();
    const v = data?.valor === 'true';
    cached = v;
    inflight = null;
    return v;
  })();
  return inflight;
};

export const invalidateKudosEnabled = () => {
  cached = null;
};

export function useKudosEnabled() {
  const [enabled, setEnabled] = useState<boolean | null>(cached);
  const [loaded, setLoaded] = useState<boolean>(cached !== null);

  useEffect(() => {
    let active = true;
    fetchEnabled().then((v) => {
      if (active) {
        setEnabled(v);
        setLoaded(true);
      }
    });

    const onChange = (e: Event) => {
      const value = (e as CustomEvent).detail as boolean;
      cached = value;
      setEnabled(value);
    };
    const onFocus = () => {
      invalidateKudosEnabled();
      fetchEnabled().then((v) => {
        if (active) setEnabled(v);
      });
    };

    window.addEventListener(EVENT, onChange);
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  return { enabled: !!enabled, loaded };
}
