-- Index 1：依地區搜尋飼主
CREATE INDEX IF NOT EXISTS idx_user_region
ON "public"."USER" ("Region");

-- Index 2：依性別及結紮狀態篩選寵物
CREATE INDEX IF NOT EXISTS idx_pet_gender_desexing
ON "public"."PET" ("Gender", "Desexing");