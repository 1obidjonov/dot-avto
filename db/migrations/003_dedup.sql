-- Склейка дублей: перцептивные хэши фото и машина (vehicles) как кластер объявлений из разных каналов.
ALTER TABLE listings ADD COLUMN IF NOT EXISTS photo_hashes bigint[];
CREATE INDEX IF NOT EXISTS listings_vehicle_idx ON listings (vehicle_id);
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';  -- active | sold
