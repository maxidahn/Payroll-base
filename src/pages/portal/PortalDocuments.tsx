import { openPrivateFile } from '@/lib/privateStorage';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FileText, Download, FileCheck, AlertCircle, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

const PortalDocuments = () => {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<any[]>([]);
  const [contratoPath, setContratoPath] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const fetchAll = async () => {
    setLoading(true);
    const [docsRes, empRes] = await Promise.all([
      supabase
        .from('company_documents')
        .select('id, title, type, file_url, created_at')
        .order('type', { ascending: true })
        .order('created_at', { ascending: false }),
      user?.id
        ? supabase
            .from('employees')
            .select('contrato_firmado_url')
            .eq('auth_user_id', user.id)
            .maybeSingle()
        : Promise.resolve({ data: null } as any),
    ]);
    setDocuments(docsRes.data || []);
    setContratoPath(((empRes as any).data?.contrato_firmado_url) || null);
    setLoading(false);
  };

  const handleViewContrato = async () => {
    if (!contratoPath) return;
    try {
      const { data, error } = await supabase.storage
        .from('contratos_firmados')
        .createSignedUrl(contratoPath, 60);
      if (error) throw error;
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      console.error(err);
      toast.error('No se pudo abrir el contrato');
    }
  };

  const manuales = documents.filter(d => d.type === 'manual_convivencia');
  const reglas = documents.filter(d => d.type === 'reglas_sucursal');

  const DocumentList = ({ title, docs }: { title: string; docs: any[] }) => (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {docs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay documentos disponibles</p>
        ) : (
          <div className="space-y-2">
            {docs.map(d => (
              <div key={d.id} className="flex items-center justify-between p-3 rounded-lg border border-border">
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-primary" />
                  <span className="text-sm font-medium text-foreground">{d.title}</span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => openPrivateFile(d.file_url, 'company_documents')}>
                    <Download className="h-4 w-4 mr-1" />
                    Ver
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold text-foreground">Documentos</h1>
        <p className="text-xs sm:text-sm text-muted-foreground">Tu contrato, manuales y reglas de la empresa</p>
      </div>

      {/* Contrato firmado */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mi contrato firmado</CardTitle>
        </CardHeader>
        <CardContent>
          {contratoPath ? (
            <div className="flex items-center justify-between p-3 rounded-lg border border-border">
              <div className="flex items-center gap-3">
                <FileCheck className="h-5 w-5 text-green-600" />
                <div>
                  <p className="text-sm font-medium text-foreground">Contrato escaneado y firmado</p>
                  <p className="text-xs text-muted-foreground">Cargado por administración</p>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={handleViewContrato}>
                <ExternalLink className="h-4 w-4 mr-1" />
                Ver
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-3 p-3 rounded-lg border border-dashed border-border">
              <AlertCircle className="h-5 w-5 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Tu contrato aún no ha sido cargado por administración.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <DocumentList title="Manuales de Convivencia" docs={manuales} />
      <DocumentList title="Reglas de Sucursal" docs={reglas} />
    </div>
  );
};

export default PortalDocuments;
