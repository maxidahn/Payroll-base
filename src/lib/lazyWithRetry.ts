import { lazy, type ComponentType } from 'react';

const RELOAD_KEY = 'chunk-reload-ts';

/**
 * React.lazy con recuperación automática cuando el navegador tiene cacheado
 * un index.html viejo y el chunk pedido ya no existe tras un nuevo deploy.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      const mod = await factory();
      sessionStorage.removeItem(RELOAD_KEY);
      return mod;
    } catch (error) {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
      // Evita bucles: solo recarga si no lo intentamos en los últimos 10s
      if (Date.now() - last > 10000) {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
        window.location.reload();
        // Promesa que nunca resuelve mientras la página se recarga
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}
