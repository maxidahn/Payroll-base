import { PrivateImage } from '@/components/PrivateImage';
import { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Megaphone, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from '@/components/ui/carousel';

interface Announcement {
  id: string;
  title?: string | null;
  content?: string | null;
  image_url?: string | null;
}

const AnnouncementCard = ({ ann }: { ann: Announcement }) => (
  <Card className="border-primary/20 bg-gradient-to-r from-primary/5 to-primary/[0.02] overflow-hidden h-full">
    <CardContent className="p-5">
      <div className="flex gap-4 items-start">
        <div className="p-2.5 bg-primary/10 rounded-xl shrink-0">
          <Megaphone className="h-5 w-5 text-primary" />
        </div>
        <div className="flex-1 space-y-2 min-w-0">
          {ann.title && <h3 className="font-semibold text-foreground text-[15px]">{ann.title}</h3>}
          {ann.content && (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">{ann.content}</p>
          )}
          {ann.image_url && (
            <PrivateImage bucket="announcement_images" src={ann.image_url} alt="Anuncio" className="rounded-xl max-h-52 object-cover mt-3 shadow-sm" />
          )}
        </div>
      </div>
    </CardContent>
  </Card>
);

const AnnouncementCarousel = ({ announcements }: { announcements: Announcement[] }) => {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (!api) return;
    setCurrent(api.selectedScrollSnap());
    api.on('select', () => setCurrent(api.selectedScrollSnap()));
  }, [api]);

  // Auto-rotate every 6s
  useEffect(() => {
    if (!api || announcements.length <= 1) return;
    const interval = setInterval(() => {
      if (api.canScrollNext()) api.scrollNext();
      else api.scrollTo(0);
    }, 6000);
    return () => clearInterval(interval);
  }, [api, announcements.length]);

  if (announcements.length === 0) return null;
  if (announcements.length === 1) return <AnnouncementCard ann={announcements[0]} />;

  return (
    <div className="relative">
      <Carousel setApi={setApi} opts={{ loop: true }}>
        <CarouselContent>
          {announcements.map((ann) => (
            <CarouselItem key={ann.id}>
              <AnnouncementCard ann={ann} />
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious className="hidden sm:flex -left-3" />
        <CarouselNext className="hidden sm:flex -right-3" />
      </Carousel>
      <div className="flex items-center justify-center gap-1.5 mt-3">
        {announcements.map((_, i) => (
          <button
            key={i}
            onClick={() => api?.scrollTo(i)}
            aria-label={`Ir al anuncio ${i + 1}`}
            className={`h-1.5 rounded-full transition-all ${
              i === current ? 'bg-primary w-6' : 'bg-muted-foreground/30 w-1.5 hover:bg-muted-foreground/50'
            }`}
          />
        ))}
      </div>
    </div>
  );
};

export default AnnouncementCarousel;
