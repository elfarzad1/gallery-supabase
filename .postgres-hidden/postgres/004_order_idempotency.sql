ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS request_key_hash text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS request_fingerprint text;
CREATE UNIQUE INDEX IF NOT EXISTS orders_request_key_hash_unique ON public.orders (request_key_hash) WHERE request_key_hash IS NOT NULL;
