-- ==================================
--      配對函式1：狗配狗 貓配貓
-- ==================================
CREATE OR REPLACE FUNCTION "public"."Check_Match_Species"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    sender_dog BOOLEAN;
    sender_cat BOOLEAN;
    receiver_dog BOOLEAN;
    receiver_cat BOOLEAN;
BEGIN
    -- 檢查Sender是否為狗或貓
    SELECT EXISTS (
        SELECT 1 FROM "public"."DOG"
        WHERE "Pet_id" = NEW."Sender_pet_id"
    ) INTO sender_dog;

    SELECT EXISTS (
        SELECT 1 FROM "public"."CAT"
        WHERE "Pet_id" = NEW."Sender_pet_id"
    ) INTO sender_cat;

    -- 檢查Receiver是否為狗或貓
    SELECT EXISTS (
        SELECT 1 FROM "public"."DOG"
        WHERE "Pet_id" = NEW."Receiver_pet_id"
    ) INTO receiver_dog;

    SELECT EXISTS (
        SELECT 1 FROM "public"."CAT"
        WHERE "Pet_id" = NEW."Receiver_pet_id"
    ) INTO receiver_cat;

    -- 雙方都必須恰好屬於一個物種
    IF sender_dog = sender_cat
       OR receiver_dog = receiver_cat THEN
        RAISE EXCEPTION 'Each pet must be exactly one species';
    END IF;

    -- 雙方必須是相同物種
    IF sender_dog <> receiver_dog THEN
        RAISE EXCEPTION 'Pets must be the same species';
    END IF;

    RETURN NEW;
END;
$$;

-- ==================================
--     配對函式2：接受/拒絕後不能改
-- ==================================
CREATE OR REPLACE FUNCTION "public"."Check_Match_Status_Transition"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD."Status" <> 'pending' THEN
        RAISE EXCEPTION
            'Match decision cannot be changed';
    END IF;

    IF NEW."Status" NOT IN ('accepted', 'rejected') THEN
        RAISE EXCEPTION
            'Match must be accepted or rejected';
    END IF;

    RETURN NEW;
END;
$$;

-- ==================================
--    配對函式3：配對成功即建聊天室
-- ==================================
CREATE OR REPLACE FUNCTION "public"."Create_Chat_On_Accept"()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF OLD."Status" = 'pending'
       AND NEW."Status" = 'accepted' THEN

        INSERT INTO "public"."CHAT" ("Match_id")
        VALUES (NEW."Match_id");

    END IF;

    RETURN NEW;
END;
$$;

-- ==================================
--     配對函式4：不可更改配對寵物
-- ==================================
CREATE OR REPLACE FUNCTION "public"."Check_Match_Pets_Immutable"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD."Sender_pet_id" IS DISTINCT FROM NEW."Sender_pet_id"
       OR OLD."Receiver_pet_id" IS DISTINCT FROM NEW."Receiver_pet_id"
    THEN
        RAISE EXCEPTION
            'Cannot change sender or receiver of a match';
    END IF;

    RETURN NEW;
END;
$$;

-- ==================================
--         物種函式1：Disjoint
-- ==================================
CREATE OR REPLACE FUNCTION "public"."Check_Pet_Disjoint"()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    -- 鎖定對應的PET，避免同時新增DOG、CAT時發生競爭
    PERFORM 1
    FROM "public"."PET"
    WHERE "Pet_id" = NEW."Pet_id"
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pet does not exist';
    END IF;

    -- 新增DOG時，確認沒有對應的CAT
    IF TG_TABLE_NAME = 'DOG' THEN

        IF EXISTS (
            SELECT 1
            FROM "public"."CAT"
            WHERE "Pet_id" = NEW."Pet_id"
        ) THEN
            RAISE EXCEPTION
                'A pet cannot be both DOG and CAT';
        END IF;

    -- 新增CAT時，確認沒有對應的DOG
    ELSIF TG_TABLE_NAME = 'CAT' THEN

        IF EXISTS (
            SELECT 1
            FROM "public"."DOG"
            WHERE "Pet_id" = NEW."Pet_id"
        ) THEN
            RAISE EXCEPTION
                'A pet cannot be both DOG and CAT';
        END IF;

    END IF;

    RETURN NEW;
END;
$$;

-- ==================================
--   物種函式2：Total Specialization
-- ==================================
CREATE OR REPLACE FUNCTION "public"."Check_Pet_Total"()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target_pet_id UUID;
BEGIN
    -- 根據觸發來源，決定要檢查哪隻PET
    IF TG_TABLE_NAME = 'PET' THEN
        target_pet_id := NEW."Pet_id";
    ELSE
        target_pet_id := OLD."Pet_id";
    END IF;

    -- 如果 PET 已經被刪除，就不需要分類
    PERFORM 1
    FROM "public"."PET"
    WHERE "Pet_id" = target_pet_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    -- PET 必須至少存在於 DOG 或 CAT
    IF NOT EXISTS (
        SELECT 1
        FROM "public"."DOG"
        WHERE "Pet_id" = target_pet_id
    )
    AND NOT EXISTS (
        SELECT 1
        FROM "public"."CAT"
        WHERE "Pet_id" = target_pet_id
    )
    THEN
        RAISE EXCEPTION
            'Pet % must belong to DOG or CAT',
            target_pet_id;
    END IF;

    RETURN NULL;
END;
$$;


-- ==================================
--      聊天室函式：確認已經accept
-- ==================================
CREATE OR REPLACE FUNCTION "public"."Check_Chat_Status"()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    match_status VARCHAR;
BEGIN
    SELECT "Status"
    INTO match_status
    FROM "public"."MATCH"
    WHERE "Match_id" = NEW."Match_id"
    FOR UPDATE;

    IF match_status IS DISTINCT FROM 'accepted' THEN
        RAISE EXCEPTION
            'Only accepted matches can create a chat';
    END IF;

    RETURN NEW;
END;
$$;

-- ========================================
--   參與函式：新增聊天室即紀錄PARTICIPATE
-- ========================================
CREATE OR REPLACE FUNCTION "public"."Create_Participants"()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    sender_id UUID;
    receiver_id UUID;
BEGIN
    SELECT "Sender_pet_id", "Receiver_pet_id"
    INTO sender_id, receiver_id
    FROM "public"."MATCH"
    WHERE "Match_id" = NEW."Match_id";

    INSERT INTO "public"."PARTICIPATE" ("Chat_id", "Pet_id")
    VALUES
        (NEW."Chat_id", sender_id),
        (NEW."Chat_id", receiver_id);

    RETURN NEW;
END;
$$;

-- ========================================
--        生日驗證函式：禁止未來生日
-- ========================================
CREATE OR REPLACE FUNCTION public."Check_User_Birth_Day"()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN

    -- 禁止生日晚於今天
    IF NEW."Birth_day" > CURRENT_DATE THEN
        RAISE EXCEPTION 'Invalid birth date';
    END IF;

    RETURN NEW;

END;
$$;