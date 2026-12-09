import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Sparkles, ArrowRight } from 'lucide-react';
import { useKudosFeed, useKudoCategories, getCategoryMeta } from '@/hooks/useKudos';
import SendKudoDialog from './SendKudoDialog';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';

const KudosFeedCard = () => {
  const { kudos, loading } = useKudosFeed(5);
  const categories = useKudoCategories();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Card className="overflow-hidden border-border/60">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <span className="text-xl">👏</span>
              Reconocimientos del equipo
            </CardTitle>
            <Button size="sm" onClick={() => setOpen(true)} className="gap-1">
              <Sparkles className="h-3.5 w-3.5" />
              Reconocer
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => <div key={i} className="h-12 rounded-md bg-muted/50 animate-pulse" />)}
            </div>
          ) : kudos.length === 0 ? (
            <div className="text-center py-6 space-y-2">
              <p className="text-3xl">🌟</p>
              <p className="text-sm text-muted-foreground">Aún no hay reconocimientos.</p>
              <p className="text-xs text-muted-foreground">¡Sé el primero en reconocer a un compañero!</p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {kudos.map((k) => {
                const meta = getCategoryMeta(k.category, categories);
                let when = '';
                try { when = formatDistanceToNow(new Date(k.created_at), { addSuffix: true, locale: es }); } catch { /* ignore */ }
                return (
                  <li key={k.id} className="rounded-lg border border-border/60 bg-background p-3">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-semibold truncate max-w-[35%]">{k.from?.nombre} {k.from?.apellido?.[0]}.</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                      <span className="font-semibold text-primary truncate max-w-[35%]">{k.to?.nombre} {k.to?.apellido?.[0]}.</span>
                      <span className="ml-auto text-[11px] text-muted-foreground shrink-0">{when}</span>
                    </div>
                    <div className="mt-1.5 flex items-start gap-2">
                      <span className="text-base shrink-0" aria-hidden>{meta.emoji}</span>
                      <p className="text-sm text-foreground/90 leading-snug">{k.message}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      <SendKudoDialog open={open} onOpenChange={setOpen} />
    </>
  );
};

export default KudosFeedCard;
