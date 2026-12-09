-- Add created_by field to advances table
ALTER TABLE public.advances ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id);

-- Add created_by field to deductions table  
ALTER TABLE public.deductions ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id);

-- Add created_by field to bonuses table
ALTER TABLE public.bonuses ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id);

-- Create function to get user email (if not exists)
CREATE OR REPLACE FUNCTION public.get_user_email(_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT email FROM auth.users WHERE id = _user_id;
$$;