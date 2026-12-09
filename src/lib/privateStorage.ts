import { supabase } from '@/integrations/supabase/client';
import { privateStoragePath } from './storagePath.js';

export function storagePath(value: string | null | undefined, bucket: string): string | null {
  return privateStoragePath(value, bucket, import.meta.env.VITE_SUPABASE_URL);
}

const SIGNED_SECONDS = 300;
// Reutiliza la URL firmada mientras le queden al menos 90 s de vigencia.
const MIN_REMAINING_MS = 90_000;
const signedCache = new Map<string, { url: string; expires: number }>();
const inFlight = new Map<string, Promise<string | null>>();

export function clearPrivateFileCache() {
  signedCache.clear();
  inFlight.clear();
}

export async function privateFileUrl(value: string | null | undefined, bucket: string) {
  const path = storagePath(value, bucket);
  if (!path) return null;
  const key = `${bucket}\u0000${path}`;
  const cached = signedCache.get(key);
  if (cached && cached.expires - Date.now() > MIN_REMAINING_MS) return cached.url;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const request = (async () => {
    const requestedAt = Date.now();
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, SIGNED_SECONDS);
    const url = error ? null : data?.signedUrl || null;
    if (url) signedCache.set(key, { url, expires: requestedAt + SIGNED_SECONDS * 1000 });
    else signedCache.delete(key);
    return url;
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

export async function openPrivateFile(value: string | null | undefined, bucket: string) {
  const tab = window.open('about:blank', '_blank');
  if (tab) tab.opener = null;
  const url = await privateFileUrl(value, bucket);
  if (!url) { tab?.close(); return; }
  if (tab) tab.location.replace(url);
}