import type { ImgHTMLAttributes } from 'react';
import { usePrivateFile } from '@/hooks/usePrivateFile';

export function PrivateImage({ src, bucket, ...props }: ImgHTMLAttributes<HTMLImageElement> & { bucket: string }) {
  const url = usePrivateFile(src, bucket);
  return <img loading="lazy" decoding="async" {...props} src={url} />;
}