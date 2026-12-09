import { useCallback, useRef } from 'react';

/** Devuelve una función con identidad fija que siempre llama a la última versión de `fn`; permite memoizar filas sin cambiar los manejadores. */
export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...args: A) => ref.current(...args), []);
}
