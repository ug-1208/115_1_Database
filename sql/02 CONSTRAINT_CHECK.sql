-- ==============
--      USER
-- ==============
ALTER TABLE public."USER"
ADD CONSTRAINT "Check_User_Region_Not_Blank"
CHECK (
    pg_catalog.btrim("Region") <> '' -- 禁止地區為空字串與空白字元
);

-- ==============
--      PET
-- ==============
ALTER TABLE public."PET"
ADD CONSTRAINT "Check_Pet_Name_Not_Blank"
CHECK (
    pg_catalog.btrim("Name") <> '' -- 禁止名字為空字串與空白字元
);

ALTER TABLE "public"."PET"
ADD CONSTRAINT "Check_Age"
CHECK ("Age" >= 0); -- 限制年齡>0 or 為null(table已設定)

ALTER TABLE "public"."PET"
ADD CONSTRAINT "Check_Gender"
CHECK ("Gender" IN ('M', 'F')); -- 限制性別為M or F

-- ==============
--   DOG & CAT
-- ==============
ALTER TABLE public."DOG"
ADD CONSTRAINT "Check_Dog_Breed_Not_Blank"
CHECK (
    pg_catalog.btrim("Breed") <> '' --禁止狗狗的品種為空字串與空白字元
);

ALTER TABLE public."CAT"
ADD CONSTRAINT "Check_Cat_Breed_Not_Blank"
CHECK (
    pg_catalog.btrim("Breed") <> '' --禁止貓貓的品種為空字串與空白字元
);

-- ==============
--     MATCH
-- ==============
-- 同一隻寵物在相同時間，不能對同一隻目標寵物建立重複的配對紀錄
ALTER TABLE "public"."MATCH"
ADD CONSTRAINT "Unique_Match"
UNIQUE ("Sender_pet_id", "Receiver_pet_id", "Match_time");

ALTER TABLE "public"."MATCH"
ADD CONSTRAINT "No_Self_Match"
CHECK ("Sender_pet_id" <> "Receiver_pet_id"); -- 不自己配對自己

ALTER TABLE "public"."MATCH"
ADD CONSTRAINT "Check_Status"
CHECK ("Status" IN ('pending', 'accepted', 'rejected')); -- 配對的三種狀態

-- ==============
--     MESSAGE
-- ==============
ALTER TABLE "public"."MESSAGE"
ADD CONSTRAINT "Message_Sender_Participant"
FOREIGN KEY ("Chat_id", "Sender_id")
REFERENCES "public"."PARTICIPATE" ("Chat_id", "Pet_id"); -- 確認sender是聊天室其中一人

-- ==============================
--         text長度上限 
-- ==============================
ALTER TABLE "public"."PET"
ADD CONSTRAINT "Check_Pet_Profile_Length"
CHECK ("Profile" IS NULL OR pg_catalog.char_length("Profile") <= 150); -- 自我介紹最多150字

ALTER TABLE "public"."MESSAGE"
ADD CONSTRAINT "Check_Message_Content_Length"
CHECK (pg_catalog.char_length("Content") <= 1000); -- 單則訊息最多1000字
