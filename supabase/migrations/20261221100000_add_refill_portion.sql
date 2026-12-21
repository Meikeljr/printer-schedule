ALTER TABLE public.refill_history
    ADD COLUMN IF NOT EXISTS porsi_isi SMALLINT DEFAULT 100;

ALTER TABLE public.refill_history
    ALTER COLUMN porsi_isi SET DEFAULT 100;

UPDATE public.refill_history
SET porsi_isi = 100
WHERE porsi_isi IS NULL;
