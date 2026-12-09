import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getConfiguraciones, invalidateConfiguraciones } from '@/lib/appCache';

interface ThemeConfig {
  primaryHue: number;
  primarySaturation: number;
  primaryLightness: number;
  font: string;
}

interface ThemeContextType {
  theme: ThemeConfig;
  setTheme: (config: Partial<ThemeConfig>) => void;
  saveTheme: () => Promise<void>;
  saving: boolean;
  loaded: boolean;
}

const DEFAULT_THEME: ThemeConfig = {
  primaryHue: 158,
  primarySaturation: 64,
  primaryLightness: 42,
  font: 'Plus Jakarta Sans',
};

const FONT_URLS: Record<string, string> = {
  'Plus Jakarta Sans': 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap',
  'Inter': 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap',
  'DM Sans': 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&display=swap',
  'Outfit': 'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&display=swap',
  'Nunito': 'https://fonts.googleapis.com/css2?family=Nunito:wght@300;400;500;600;700;800&display=swap',
  'Rubik': 'https://fonts.googleapis.com/css2?family=Rubik:wght@300;400;500;600;700;800&display=swap',
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function applyThemeToDOM(theme: ThemeConfig) {
  const root = document.documentElement;
  const { primaryHue: h, primarySaturation: s, primaryLightness: l } = theme;

  // Light mode primary
  root.style.setProperty('--primary', `${h} ${s}% ${l}%`);
  // Texto sobre el color principal: claro si el color es oscuro, para mantener contraste ≥ 4.5:1 en ambos temas
  root.style.setProperty('--primary-foreground', l < 55 ? '40 60% 98%' : '24 10% 7%');
  root.style.setProperty('--accent', `${h} ${s}% ${l}%`);
  root.style.setProperty('--ring', `${h} ${s}% ${l}%`);
  root.style.setProperty('--chart-1', `${h} ${s}% ${l}%`);
  root.style.setProperty('--gradient-start', `${h} ${s}% ${l}%`);
  root.style.setProperty('--gradient-end', `${h + 14} ${s + 2}% ${l + 8}%`);

  // Sidebar
  root.style.setProperty('--sidebar-primary', `${h} ${s}% ${l + 10}%`);
  root.style.setProperty('--sidebar-ring', `${h} ${s}% ${l + 10}%`);

  // Font
  document.body.style.fontFamily = `'${theme.font}', system-ui, -apple-system, sans-serif`;

  // Load font if needed
  const fontUrl = FONT_URLS[theme.font];
  if (fontUrl) {
    const existingLink = document.querySelector(`link[data-theme-font]`);
    if (existingLink) existingLink.remove();
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = fontUrl;
    link.setAttribute('data-theme-font', 'true');
    document.head.appendChild(link);
  }
}

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setThemeState] = useState<ThemeConfig>(DEFAULT_THEME);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadTheme();
  }, []);

  useEffect(() => {
    if (loaded) {
      applyThemeToDOM(theme);
    }
  }, [theme, loaded]);

  const loadTheme = async () => {
    try {
      const map = await getConfiguraciones([
        'theme_primary_hue',
        'theme_primary_saturation',
        'theme_primary_lightness',
        'theme_font',
      ]);

      const config: Partial<ThemeConfig> = {};
      if (map.theme_primary_hue) config.primaryHue = Number(map.theme_primary_hue);
      if (map.theme_primary_saturation) config.primarySaturation = Number(map.theme_primary_saturation);
      if (map.theme_primary_lightness) config.primaryLightness = Number(map.theme_primary_lightness);
      if (map.theme_font) config.font = map.theme_font;
      if (Object.keys(config).length > 0) setThemeState(prev => ({ ...prev, ...config }));
    } catch {
      // Silently fall back to defaults (employees may not have RLS access to configuraciones)
    } finally {
      setLoaded(true);
    }
  };


  const setTheme = useCallback((partial: Partial<ThemeConfig>) => {
    setThemeState(prev => ({ ...prev, ...partial }));
  }, []);

  const saveTheme = useCallback(async () => {
    setSaving(true);
    try {
      const entries = [
        { clave: 'theme_primary_hue', valor: String(theme.primaryHue), descripcion: 'Color primario - tono HSL' },
        { clave: 'theme_primary_saturation', valor: String(theme.primarySaturation), descripcion: 'Color primario - saturación HSL' },
        { clave: 'theme_primary_lightness', valor: String(theme.primaryLightness), descripcion: 'Color primario - luminosidad HSL' },
        { clave: 'theme_font', valor: theme.font, descripcion: 'Tipografía del sistema' },
      ];

      for (const entry of entries) {
        const { data: existing } = await supabase
          .from('configuraciones')
          .select('id')
          .eq('clave', entry.clave)
          .maybeSingle();

        if (existing) {
          await supabase.from('configuraciones').update({ valor: entry.valor }).eq('clave', entry.clave);
        } else {
          await supabase.from('configuraciones').insert(entry);
        }
      }
    } finally {
      invalidateConfiguraciones();
      setSaving(false);
    }
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, saveTheme, saving, loaded }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
};
