// Claves estables de React Query para las pantallas del admin.
export const EMPLOYEES_DIRECTORY_KEY = ['admin', 'employees', 'directory'] as const;

// Al volver a una pantalla se muestra lo guardado al instante y se vuelve a leer en segundo plano,
// para que los cambios hechos en otras pantallas (formularios, aprobaciones) aparezcan siempre.
export const SCREEN_QUERY = { refetchOnMount: 'always' } as const;
