ALTER TABLE public.job_status
	ADD COLUMN IF NOT EXISTS priority integer;
