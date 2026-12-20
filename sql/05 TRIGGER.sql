-- ==============
--      USER
-- ==============
-- 執行生日驗證函式
CREATE TRIGGER "Check_User_Birth_Day"
BEFORE INSERT OR UPDATE OF "Birth_day"
ON public."USER"
FOR EACH ROW
EXECUTE FUNCTION public."Check_User_Birth_Day"();

-- ==============
--   DOG & CAT
-- ==============
-- 執行物種函式1：DOG
CREATE TRIGGER "Check_Dog_Disjoint"
BEFORE INSERT OR UPDATE OF "Pet_id"
ON "public"."DOG"
FOR EACH ROW
EXECUTE FUNCTION "public"."Check_Pet_Disjoint"();

-- 執行物種函式1：CAT
CREATE TRIGGER "Check_Cat_Disjoint"
BEFORE INSERT OR UPDATE OF "Pet_id"
ON "public"."CAT"
FOR EACH ROW
EXECUTE FUNCTION "public"."Check_Pet_Disjoint"();

-- 執行物種函式2：新增寵物時確認有分類
CREATE CONSTRAINT TRIGGER "Check_Pet_Total_Insert"
AFTER INSERT
ON "public"."PET"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "public"."Check_Pet_Total"();

-- 執行物種函式2：DOG刪除或更新紀錄，確認分類
CREATE CONSTRAINT TRIGGER "Check_Dog_Total"
AFTER DELETE OR UPDATE
ON "public"."DOG"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "public"."Check_Pet_Total"();

-- 執行物種函式2：CAT刪除或更新紀錄，確認分類
CREATE CONSTRAINT TRIGGER "Check_Cat_Total"
AFTER DELETE OR UPDATE
ON "public"."CAT"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "public"."Check_Pet_Total"();

-- ==============
--     MATCH
-- ==============
-- 執行配對函式1
CREATE TRIGGER "Check_Match_Species"
BEFORE INSERT OR UPDATE
ON "public"."MATCH"
FOR EACH ROW
EXECUTE FUNCTION "public"."Check_Match_Species"();

-- 執行配對函式2
CREATE TRIGGER "Check_Match_Status_Transition"
BEFORE UPDATE OF "Status"
ON "public"."MATCH"
FOR EACH ROW
EXECUTE FUNCTION "public"."Check_Match_Status_Transition"();

-- 執行配對函式3
CREATE TRIGGER "Create_Chat_On_Accept"
AFTER UPDATE OF "Status"
ON "public"."MATCH"
FOR EACH ROW
EXECUTE FUNCTION "public"."Create_Chat_On_Accept"();

-- 執行配對函式4
CREATE TRIGGER "Check_Match_Pets_Immutable"
BEFORE UPDATE OF "Sender_pet_id", "Receiver_pet_id"
ON "public"."MATCH"
FOR EACH ROW
EXECUTE FUNCTION "public"."Check_Match_Pets_Immutable"();

-- ==============
--      CHAT
-- ==============
-- 執行聊天室函式
CREATE TRIGGER "Check_Chat_Status"
BEFORE INSERT OR UPDATE OF "Match_id"
ON "public"."CHAT"
FOR EACH ROW
EXECUTE FUNCTION "public"."Check_Chat_Status"(); -- 確認聊天室對應配對成功

-- =====================
--      PARTICIPATE
-- =====================
-- 執行參與函式
CREATE TRIGGER "Create_Participants"
AFTER INSERT
ON "public"."CHAT"
FOR EACH ROW
EXECUTE FUNCTION "public"."Create_Participants"();