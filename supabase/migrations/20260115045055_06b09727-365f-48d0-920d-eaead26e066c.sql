-- Agregar campo advance_id a deductions para vincular devoluciones de adelantos
ALTER TABLE public.deductions 
ADD COLUMN advance_id uuid REFERENCES public.advances(id) ON DELETE SET NULL;

-- Crear índice para mejorar consultas
CREATE INDEX idx_deductions_advance_id ON public.deductions(advance_id);

-- Comentario para documentar el campo
COMMENT ON COLUMN public.deductions.advance_id IS 'Referencia al adelanto que se está devolviendo. Cuando este campo tiene valor, el adelanto vinculado no debe aplicarse en nómina.';