export function privateStoragePath(value, bucket, origin) {
  if (!value || !bucket) return null;
  if (!/^https?:\/\//i.test(value)) return value.startsWith('/') || value.includes('..') ? null : value;
  try {
    const url = new URL(value);
    if (url.origin !== new URL(origin).origin) return null;
    for (const mode of ['public', 'sign', 'authenticated']) {
      const prefix = `/storage/v1/object/${mode}/${bucket}/`;
      if (url.pathname.startsWith(prefix)) return decodeURIComponent(url.pathname.slice(prefix.length));
    }
  } catch { return null; }
  return null;
}