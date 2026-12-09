import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, Sun, Wind, Thermometer, MapPin } from 'lucide-react';

interface WeatherData {
  temperature: number;
  weatherCode: number;
  windSpeed: number;
  humidity: number;
  city: string;
  tomorrow: {
    tempMax: number;
    tempMin: number;
    weatherCode: number;
  };
}

const WMO_DESCRIPTIONS: Record<number, string> = {
  0: 'Despejado', 1: 'Mayormente despejado', 2: 'Parcialmente nublado', 3: 'Nublado',
  45: 'Neblina', 48: 'Neblina helada',
  51: 'Llovizna ligera', 53: 'Llovizna', 55: 'Llovizna intensa',
  61: 'Lluvia ligera', 63: 'Lluvia', 65: 'Lluvia intensa',
  71: 'Nevada ligera', 73: 'Nevada', 75: 'Nevada intensa',
  77: 'Granizo', 80: 'Chubascos ligeros', 81: 'Chubascos', 82: 'Chubascos intensos',
  85: 'Nevada ligera', 86: 'Nevada intensa',
  95: 'Tormenta', 96: 'Tormenta con granizo', 99: 'Tormenta con granizo fuerte',
};

const getWeatherIcon = (code: number, size = 'h-8 w-8') => {
  const cls = size;
  if (code === 0) return <Sun className={`${cls} text-amber-400`} />;
  if (code <= 2) return <CloudSun className={`${cls} text-amber-300`} />;
  if (code === 3) return <Cloud className={`${cls} text-muted-foreground`} />;
  if (code <= 48) return <CloudFog className={`${cls} text-muted-foreground`} />;
  if (code <= 55) return <CloudDrizzle className={`${cls} text-blue-300`} />;
  if (code <= 65) return <CloudRain className={`${cls} text-blue-400`} />;
  if (code <= 77) return <CloudSnow className={`${cls} text-blue-200`} />;
  if (code <= 82) return <CloudRain className={`${cls} text-blue-500`} />;
  if (code <= 86) return <CloudSnow className={`${cls} text-blue-300`} />;
  return <CloudLightning className={`${cls} text-yellow-400`} />;
};

const getWeatherGradient = (code: number) => {
  if (code === 0) return 'from-amber-500/15 via-orange-500/10 to-yellow-500/5';
  if (code <= 2) return 'from-sky-400/15 via-amber-400/10 to-blue-400/5';
  if (code <= 3) return 'from-slate-400/15 via-gray-400/10 to-slate-300/5';
  if (code <= 48) return 'from-gray-400/15 via-slate-400/10 to-gray-300/5';
  if (code <= 65) return 'from-blue-500/15 via-sky-400/10 to-blue-300/5';
  if (code <= 77) return 'from-blue-200/15 via-slate-300/10 to-white/5';
  if (code <= 82) return 'from-blue-600/15 via-blue-400/10 to-sky-400/5';
  return 'from-yellow-500/15 via-purple-500/10 to-gray-500/5';
};

const WeatherWidget = ({ onCityDetected }: { onCityDetected?: (city: string) => void }) => {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const CACHE_KEY = 'portal_weather_cache';
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.at < 10 * 60_000) {
        setWeather(cached.data);
        onCityDetected?.(cached.data.city);
        setLoading(false);
        return;
      }
    } catch { /* ignore */ }

    const fetchWeather = async (lat: number, lon: number) => {
      try {
        const [geoData, weatherData] = await Promise.all([
          fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=es`)
            .then((r) => r.json()).catch(() => null),
          fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2`)
            .then((r) => r.json()),
        ]);
        const city = geoData?.address?.city || geoData?.address?.town || geoData?.address?.municipality || geoData?.address?.state || 'Tu ubicación';
        onCityDetected?.(city);


        const data: WeatherData = {
          temperature: Math.round(weatherData.current.temperature_2m),
          weatherCode: weatherData.current.weather_code,
          windSpeed: Math.round(weatherData.current.wind_speed_10m),
          humidity: weatherData.current.relative_humidity_2m,
          city,
          tomorrow: {
            tempMax: Math.round(weatherData.daily.temperature_2m_max[1]),
            tempMin: Math.round(weatherData.daily.temperature_2m_min[1]),
            weatherCode: weatherData.daily.weather_code[1],
          },
        };
        setWeather(data);
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data })); } catch { /* ignore */ }
      } catch {
        setError('No se pudo obtener el clima');
      } finally {
        setLoading(false);
      }
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => fetchWeather(pos.coords.latitude, pos.coords.longitude),
        (err) => {
          console.warn('Geolocation error, using fallback:', err.message);
          // Fallback: CDMX
          fetchWeather(19.4326, -99.1332);
        },
        { timeout: 15000, enableHighAccuracy: false, maximumAge: 300000 }
      );
    } else {
      fetchWeather(19.4326, -99.1332);
    }
  }, []);

  if (loading) {
    return (
      <Card className="overflow-hidden">
        <CardContent className="p-4">
          <div className="flex items-center gap-3 animate-pulse">
            <div className="h-12 w-12 rounded-xl bg-muted" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-24 bg-muted rounded" />
              <div className="h-3 w-16 bg-muted rounded" />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error || !weather) return null;

  const description = WMO_DESCRIPTIONS[weather.weatherCode] || 'Desconocido';
  const tomorrowDesc = WMO_DESCRIPTIONS[weather.tomorrow.weatherCode] || 'Desconocido';

  return (
    <Card className="overflow-hidden border-0 shadow-lg">
      <CardContent className="p-0">
        {/* Current weather */}
        <div className={`bg-gradient-to-br ${getWeatherGradient(weather.weatherCode)} p-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-background/60 backdrop-blur-sm rounded-xl shadow-sm">
                {getWeatherIcon(weather.weatherCode, 'h-7 w-7')}
              </div>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold text-foreground tracking-tight">{weather.temperature}°</span>
                  <span className="text-sm text-muted-foreground font-medium">C</span>
                </div>
                <p className="text-sm text-muted-foreground font-medium">{description}</p>
              </div>
            </div>
            <div className="text-right space-y-1">
              <div className="flex items-center gap-1 text-xs text-muted-foreground justify-end">
                <MapPin className="h-3 w-3" />
                <span className="truncate max-w-[120px]">{weather.city}</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
                <span className="flex items-center gap-0.5">
                  <Wind className="h-3 w-3" />
                  {weather.windSpeed} km/h
                </span>
                <span className="flex items-center gap-0.5">
                  <Droplets className="h-3 w-3" />
                  {weather.humidity}%
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Tomorrow forecast */}
        <div className="px-4 py-3 border-t border-border/50 bg-muted/30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {getWeatherIcon(weather.tomorrow.weatherCode, 'h-4 w-4')}
              <span className="text-xs font-semibold text-foreground">Mañana</span>
              <span className="text-xs text-muted-foreground">{tomorrowDesc}</span>
            </div>
            <div className="flex items-center gap-1 text-xs">
              <Thermometer className="h-3 w-3 text-muted-foreground" />
              <span className="font-semibold text-foreground">{weather.tomorrow.tempMax}°</span>
              <span className="text-muted-foreground">/</span>
              <span className="text-muted-foreground">{weather.tomorrow.tempMin}°</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default WeatherWidget;
