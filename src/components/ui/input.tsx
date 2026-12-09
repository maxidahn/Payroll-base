import * as React from "react";

import { cn } from "@/lib/utils";

// Valores "vacíos" típicos de campos numéricos/moneda que deben reemplazarse al escribir
const ZERO_LIKE = /^\s*\$?\s*0([.,]0+)?\s*%?\s*$/;

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, onFocus, ...props }, ref) => {
    const isNumeric =
      type === "number" ||
      props.inputMode === "decimal" ||
      props.inputMode === "numeric";

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      // Si el campo trae un 0 por defecto, se selecciona para sobrescribirlo al teclear
      if (isNumeric && ZERO_LIKE.test(e.target.value)) {
        requestAnimationFrame(() => {
          try {
            e.target.select();
          } catch {
            /* noop */
          }
        });
      }
      onFocus?.(e);
    };

    return (
      <input
        type={type}
        onFocus={handleFocus}
        className={cn(
          "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);

Input.displayName = "Input";

export { Input };
