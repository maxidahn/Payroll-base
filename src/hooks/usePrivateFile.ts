import { useEffect, useState } from 'react';
import { clearPrivateFileCache, privateFileUrl } from '@/lib/privateStorage';
import { supabase } from '@/integrations/supabase/client';

export function usePrivateFile(value: string | null | undefined, bucket: string) {
  const [file, setFile] = useState<{ value: string; bucket: string; url: string } | null>(null);
  useEffect(() => {
    let active = true;
    setFile(null);
    const refresh = async () => {
      if (!active) return;
      const url = await privateFileUrl(value, bucket);
      if (active) setFile(url && value ? { value, bucket, url } : null);
    };
    void refresh();
    const interval = window.setInterval(refresh, 240000);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') { active = false; setFile(null); clearPrivateFileCache(); }
    });
    return () => { active = false; clearInterval(interval); data.subscription.unsubscribe(); };
  }, [value, bucket]);
  return file?.value === value && file.bucket === bucket ? file.url : undefined;
}
