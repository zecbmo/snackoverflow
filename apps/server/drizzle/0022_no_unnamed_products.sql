-- Barcodes nobody named are no longer saved: remove the ones from before, with their packs,
-- history and barcodes (all cascade from the product).
DELETE FROM "products" WHERE "name" IS NULL;
