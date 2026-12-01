-- Runs against the isolated staging database. No test rows survive the rollback.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
  test_id text := 'crud-test-' || gen_random_uuid()::text;
  observed_price numeric;
BEGIN
  INSERT INTO public.users(uid, display_name, role)
  VALUES (test_id, 'Test seller', 'seller');

  INSERT INTO public.products(id, seller_id, title_fa, title_en, image_url, category, color, material, price)
  VALUES (test_id, test_id, 'Test product', 'Test product', 'test-image', 'rug', 'test', 'test', 1000);

  SELECT price INTO observed_price FROM public.products WHERE id = test_id;
  IF observed_price IS DISTINCT FROM 1000 THEN RAISE EXCEPTION 'Product insert/read failed'; END IF;

  UPDATE public.products SET price = 2000 WHERE id = test_id;
  SELECT price INTO observed_price FROM public.products WHERE id = test_id;
  IF observed_price IS DISTINCT FROM 2000 THEN RAISE EXCEPTION 'Product update failed'; END IF;

  DELETE FROM public.products WHERE id = test_id;
  IF EXISTS (SELECT 1 FROM public.products WHERE id = test_id) THEN
    RAISE EXCEPTION 'Product delete failed';
  END IF;
  RAISE NOTICE 'Database insert, read, update and delete passed; transaction will be rolled back.';
END $$;
ROLLBACK;
