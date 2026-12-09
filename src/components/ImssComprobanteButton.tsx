import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { FileText } from 'lucide-react';
import { toast } from 'sonner';

export function ImssComprobanteButton({ path }: { path?: string | null }) {
  if (!path) return null;
  const abrir = async () => {
    const w = window.open('', '_blank');
    const { data, error } = await supabase.storage.from('incapacidades_imss').createSignedUrl(path, 300);
    if (error || !data?.signedUrl) { w?.close(); toast.error('No se pudo abrir el comprobante'); return; }
    if (w) w.location.href = data.signedUrl; else window.location.href = data.signedUrl;
  };
  return <Button className="admin-touch rounded-lg" type="button" size="sm" variant="outline" onClick={abrir}><FileText className="h-4 w-4 mr-1" />Ver comprobante IMSS</Button>;
}
export default ImssComprobanteButton;
