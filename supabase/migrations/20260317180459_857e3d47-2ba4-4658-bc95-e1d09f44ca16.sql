-- Add advance_id to bonuses table to link compensations to advances
ALTER TABLE public.bonuses 
ADD COLUMN advance_id uuid REFERENCES public.advances(id) ON DELETE SET NULL;

-- Add index for efficient lookups
CREATE INDEX idx_bonuses_advance_id ON public.bonuses(advance_id);

-- Add delivery_method to advances to track how the money was given
ALTER TABLE public.advances
ADD COLUMN metodo_entrega text DEFAULT 'efectivo';

COMMENT ON COLUMN public.advances.metodo_entrega IS 'How the advance was delivered: efectivo, nomina';
COMMENT ON COLUMN public.bonuses.advance_id IS 'Links a compensation/bonus to an advance payout';