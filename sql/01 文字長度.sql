-- ===========
--    User
-- ===========
ALTER TABLE "public"."USER"
ALTER COLUMN "Email" TYPE VARCHAR(100);

ALTER TABLE "public"."USER"
ALTER COLUMN "Region" TYPE VARCHAR(50);

-- ===========
--    PET
-- ===========
ALTER TABLE "public"."PET"
ALTER COLUMN "Name" TYPE VARCHAR(20);

ALTER TABLE "public"."PET"
ALTER COLUMN "Gender" TYPE CHAR(1);

-- ===========
--  DOG & CAT
-- ===========
ALTER TABLE "public"."DOG"
ALTER COLUMN "Breed" TYPE VARCHAR(10);

ALTER TABLE "public"."CAT"
ALTER COLUMN "Breed" TYPE VARCHAR(10);