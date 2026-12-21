ALTER TABLE public.refill_history
    ADD COLUMN IF NOT EXISTS porsi_isi SMALLINT;
