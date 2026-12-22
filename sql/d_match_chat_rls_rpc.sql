-- ============================================================================
-- Pawfect Match — 成員 D：配對、聊天室、訊息查詢、跨表函式 (RPC) 與 RLS 政策
-- ============================================================================
-- 設計原則：
-- 1. 絕不修改或刪除組員 B 已建立的資料表、約束、Trigger (Create_Chat_On_Accept /
--    Create_Participants / Check_Match_Species 等) 與既有 RLS 政策。
-- 2. 與組員 C 登入身分串接：統一透過 Supabase Auth `(SELECT auth.uid())` 對應
--    `public."USER"."User_id"` 與 `public."PET"."User_id"`。
-- 3. 完整落實 PDF 資料字典規範：
--    - 物種隔離（狗配狗、貓配貓，不能配自己）
--    - 避免同樣兩隻寵物重複建立第二個聊天室
--    - 每個聊天室固定由配對成功的兩隻寵物參與
--    - 訊息發送者必須是目前登入者的寵物，且為該聊天室參與者之一
-- ============================================================================

BEGIN;

-- 確保四張負責表皆已啟用 RLS
ALTER TABLE public."MATCH" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."CHAT" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."PARTICIPATE" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."MESSAGE" ENABLE ROW LEVEL SECURITY;

-- 撤銷一般使用者與訪客對四張負責表的直接 UPDATE、DELETE 權限（落實最小權限原則，修改統一經由 RPC）
REVOKE UPDATE, DELETE
ON TABLE
    public."MATCH",
    public."CHAT",
    public."PARTICIPATE",
    public."MESSAGE"
FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 一、RLS 輔助函式（避免 PARTICIPATE 自我查詢造成無限遞迴）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_chat_participant(p_chat_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public."PARTICIPATE" part
        JOIN public."PET" p
            ON p."Pet_id" = part."Pet_id"
        WHERE part."Chat_id" = p_chat_id
          AND p."User_id" = (SELECT auth.uid())
    );
$function$;

REVOKE ALL ON FUNCTION public.is_chat_participant(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_chat_participant(uuid) TO authenticated;

-- ============================================================================
-- 二、Row-Level Security (RLS) 政策
-- ============================================================================
-- 說明：
-- 1. MATCH 的新增與狀態更新統一透過下方跨表 RPC (`like_pet`、`respond_to_match`) 執行，
--    避免前端繞過商業邏輯（例如直接插入 accepted 略過對方同意，或受 DOG/CAT RLS 阻擋物種檢查）。
-- 2. CHAT 與 PARTICIPATE 由組員 B 的 Trigger (`Create_Chat_On_Accept`、`Create_Participants`)
--    在配對變成 accepted 時自動建立，因此僅開放參與者 SELECT。
-- 3. MESSAGE 開放聊天室參與者 SELECT 歷史訊息，以及以自己寵物身分 INSERT 訊息。

DROP POLICY IF EXISTS "Match_Select_Own" ON public."MATCH";
CREATE POLICY "Match_Select_Own"
ON public."MATCH"
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public."PET" p
        WHERE p."User_id" = (SELECT auth.uid())
          AND (
              p."Pet_id" = "MATCH"."Sender_pet_id"
              OR p."Pet_id" = "MATCH"."Receiver_pet_id"
          )
    )
);

DROP POLICY IF EXISTS "Chat_Select_Participant" ON public."CHAT";
CREATE POLICY "Chat_Select_Participant"
ON public."CHAT"
FOR SELECT
TO authenticated
USING (public.is_chat_participant("Chat_id"));

DROP POLICY IF EXISTS "Participate_Select_Participant" ON public."PARTICIPATE";
CREATE POLICY "Participate_Select_Participant"
ON public."PARTICIPATE"
FOR SELECT
TO authenticated
USING (public.is_chat_participant("Chat_id"));

DROP POLICY IF EXISTS "Message_Select_Participant" ON public."MESSAGE";
CREATE POLICY "Message_Select_Participant"
ON public."MESSAGE"
FOR SELECT
TO authenticated
USING (public.is_chat_participant("Chat_id"));

DROP POLICY IF EXISTS "Message_Insert_Participant" ON public."MESSAGE";
CREATE POLICY "Message_Insert_Participant"
ON public."MESSAGE"
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public."PET" p
        WHERE p."Pet_id" = "MESSAGE"."Sender_id"
          AND p."User_id" = (SELECT auth.uid())
    )
    AND public.is_chat_participant("Chat_id")
    AND pg_catalog.char_length(pg_catalog.btrim("Content")) > 0
);

-- ============================================================================
-- 三、跨表查詢與資料操作函式 (RPC)
-- ============================================================================

-- 1. 取得目前登入飼主的寵物摘要與待處理配對／聊天室數量（供導覽列徽章與個人狀態使用）
CREATE OR REPLACE FUNCTION public.get_my_pet_summary()
RETURNS TABLE (
    pet_id uuid,
    name text,
    species text,
    gender text,
    age integer,
    desexing boolean,
    profile text,
    breed text,
    region text,
    incoming_pending_count bigint,
    chat_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT
        p."Pet_id" AS pet_id,
        p."Name"::TEXT AS name,
        CASE
            WHEN d."Pet_id" IS NOT NULL THEN 'DOG'
            ELSE 'CAT'
        END::TEXT AS species,
        p."Gender"::TEXT AS gender,
        p."Age" AS age,
        p."Desexing" AS desexing,
        p."Profile"::TEXT AS profile,
        COALESCE(d."Breed", c."Breed")::TEXT AS breed,
        u."Region"::TEXT AS region,
        (
            SELECT COUNT(*)
            FROM public."MATCH" m
            WHERE m."Receiver_pet_id" = p."Pet_id"
              AND m."Status" = 'pending'
        ) AS incoming_pending_count,
        (
            SELECT COUNT(*)
            FROM public."PARTICIPATE" part
            WHERE part."Pet_id" = p."Pet_id"
        ) AS chat_count
    FROM public."PET" p
    JOIN public."USER" u
        ON u."User_id" = p."User_id"
    LEFT JOIN public."DOG" d
        ON d."Pet_id" = p."Pet_id"
    LEFT JOIN public."CAT" c
        ON c."Pet_id" = p."Pet_id"
    WHERE p."User_id" = (SELECT auth.uid())
      AND (SELECT auth.uid()) IS NOT NULL;
$function$;

REVOKE ALL ON FUNCTION public.get_my_pet_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_pet_summary() TO authenticated;


-- 2. 取得滑卡配對候選寵物（探探模式：強制同物種、支援地區/性別/結紮/品種過濾、排除已配對與待確認對象）
CREATE OR REPLACE FUNCTION public.get_swipe_candidates(
    p_gender text DEFAULT NULL,
    p_region text DEFAULT NULL,
    p_desexing boolean DEFAULT NULL,
    p_breed text DEFAULT NULL,
    p_include_rejected boolean DEFAULT false
)
RETURNS TABLE (
    pet_id uuid,
    name text,
    species text,
    gender text,
    age integer,
    desexing boolean,
    profile text,
    region text,
    breed text,
    has_liked_me boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    WITH my_pet AS (
        SELECT
            p."Pet_id",
            EXISTS (
                SELECT 1 FROM public."DOG" d WHERE d."Pet_id" = p."Pet_id"
            ) AS is_dog,
            EXISTS (
                SELECT 1 FROM public."CAT" c WHERE c."Pet_id" = p."Pet_id"
            ) AS is_cat
        FROM public."PET" p
        WHERE p."User_id" = (SELECT auth.uid())
    )
    SELECT
        p."Pet_id" AS pet_id,
        p."Name"::TEXT AS name,
        CASE WHEN d."Pet_id" IS NOT NULL THEN 'DOG' ELSE 'CAT' END::TEXT AS species,
        p."Gender"::TEXT AS gender,
        p."Age" AS age,
        p."Desexing" AS desexing,
        p."Profile"::TEXT AS profile,
        u."Region"::TEXT AS region,
        COALESCE(d."Breed", c."Breed")::TEXT AS breed,
        EXISTS (
            SELECT 1
            FROM public."MATCH" m_in
            WHERE m_in."Sender_pet_id" = p."Pet_id"
              AND m_in."Receiver_pet_id" = mine."Pet_id"
              AND m_in."Status" = 'pending'
        ) AS has_liked_me
    FROM my_pet mine
    JOIN public."PET" p
        ON p."Pet_id" <> mine."Pet_id"
    JOIN public."USER" u
        ON u."User_id" = p."User_id"
    LEFT JOIN public."DOG" d
        ON d."Pet_id" = p."Pet_id"
    LEFT JOIN public."CAT" c
        ON c."Pet_id" = p."Pet_id"
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND p."User_id" <> (SELECT auth.uid())
      -- 確保物種互斥且只推薦同物種
      AND mine.is_dog <> mine.is_cat
      AND (d."Pet_id" IS NULL) <> (c."Pet_id" IS NULL)
      AND (
          (mine.is_dog AND d."Pet_id" IS NOT NULL)
          OR (mine.is_cat AND c."Pet_id" IS NOT NULL)
      )
      -- 排除雙方已經配對成功 (accepted) 的對象
      AND NOT EXISTS (
          SELECT 1
          FROM public."MATCH" m_acc
          WHERE m_acc."Status" = 'accepted'
            AND (
                (m_acc."Sender_pet_id" = mine."Pet_id" AND m_acc."Receiver_pet_id" = p."Pet_id")
                OR (m_acc."Sender_pet_id" = p."Pet_id" AND m_acc."Receiver_pet_id" = mine."Pet_id")
            )
      )
      -- 排除我已經送出喜歡、正在等待對方回覆 (pending) 的對象
      AND NOT EXISTS (
          SELECT 1
          FROM public."MATCH" m_pend
          WHERE m_pend."Sender_pet_id" = mine."Pet_id"
            AND m_pend."Receiver_pet_id" = p."Pet_id"
            AND m_pend."Status" = 'pending'
      )
      -- 預設排除曾被拒絕的對象；若開啟「冷卻後重試 (p_include_rejected = true)」則允許再次瀏覽
      AND (
          p_include_rejected = true
          OR NOT EXISTS (
              SELECT 1
              FROM public."MATCH" m_rej
              WHERE (
                  (m_rej."Sender_pet_id" = mine."Pet_id" AND m_rej."Receiver_pet_id" = p."Pet_id")
                  OR (m_rej."Sender_pet_id" = p."Pet_id" AND m_rej."Receiver_pet_id" = mine."Pet_id")
              )
              AND m_rej."Status" = 'rejected'
          )
      )
      -- 可選篩選條件（性別、地區、結紮、品種）
      AND (p_gender IS NULL OR p."Gender" = p_gender::CHAR(1))
      AND (p_region IS NULL OR u."Region" = p_region)
      AND (p_desexing IS NULL OR p."Desexing" = p_desexing)
      AND (
          p_breed IS NULL
          OR pg_catalog.btrim(p_breed) = ''
          OR COALESCE(d."Breed", c."Breed") ILIKE ('%' || pg_catalog.btrim(p_breed) || '%')
      )
    ORDER BY has_liked_me DESC, p."Pet_id";
$function$;

REVOKE ALL ON FUNCTION public.get_swipe_candidates(text, text, boolean, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_swipe_candidates(text, text, boolean, text, boolean) TO authenticated;


-- 3. 對候選寵物按「喜歡 / 右滑」：
--    - 若對方已對我送出 pending 邀請 -> 自動雙向配對成功 (UPDATE 為 accepted，觸發建立 CHAT 與 PARTICIPATE)！
--    - 否則建立一筆新的 pending 配對邀請。
--    - 嚴格防止同一組寵物重複建立第二個聊天室。
CREATE OR REPLACE FUNCTION public.like_pet(p_target_pet_id uuid)
RETURNS TABLE (
    result_status text,
    match_id uuid,
    chat_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_my_pet_id uuid;
    v_match_id uuid;
    v_chat_id uuid;
BEGIN
    v_user_id := (SELECT auth.uid());
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION '請先登入後再進行配對';
    END IF;

    SELECT p."Pet_id"
    INTO v_my_pet_id
    FROM public."PET" p
    WHERE p."User_id" = v_user_id;

    IF v_my_pet_id IS NULL THEN
        RAISE EXCEPTION '請先建立你的寵物檔案';
    END IF;

    IF p_target_pet_id IS NULL OR p_target_pet_id = v_my_pet_id THEN
        RAISE EXCEPTION '無法與自己的寵物配對';
    END IF;

    -- 依 Pet_id 順序鎖定雙方寵物列，避免雙方同時右滑產生競爭條件 (Race Condition)
    PERFORM 1
    FROM public."PET" p
    WHERE p."Pet_id" IN (v_my_pet_id, p_target_pet_id)
    ORDER BY p."Pet_id"
    FOR UPDATE;

    IF NOT EXISTS (
        SELECT 1 FROM public."PET" p WHERE p."Pet_id" = p_target_pet_id
    ) THEN
        RAISE EXCEPTION '找不到目標寵物資料';
    END IF;

    -- 檢查雙方是否已經有成功的配對／專屬聊天室（避免重複建立第二個聊天室）
    SELECT m."Match_id", ch."Chat_id"
    INTO v_match_id, v_chat_id
    FROM public."MATCH" m
    LEFT JOIN public."CHAT" ch
        ON ch."Match_id" = m."Match_id"
    WHERE m."Status" = 'accepted'
      AND (
          (m."Sender_pet_id" = v_my_pet_id AND m."Receiver_pet_id" = p_target_pet_id)
          OR (m."Sender_pet_id" = p_target_pet_id AND m."Receiver_pet_id" = v_my_pet_id)
      )
    LIMIT 1;

    IF v_match_id IS NOT NULL THEN
        RETURN QUERY SELECT 'already_matched'::TEXT, v_match_id, v_chat_id;
        RETURN;
    END IF;

    -- 探探機制：檢查對方是否已經先對我按過喜歡 (pending)
    SELECT m."Match_id"
    INTO v_match_id
    FROM public."MATCH" m
    WHERE m."Sender_pet_id" = p_target_pet_id
      AND m."Receiver_pet_id" = v_my_pet_id
      AND m."Status" = 'pending'
    ORDER BY m."Match_time" DESC
    LIMIT 1
    FOR UPDATE;

    IF v_match_id IS NOT NULL THEN
        -- 雙向喜歡！更新為 accepted -> 自動觸發組員 B 的 Create_Chat_On_Accept 與 Create_Participants
        UPDATE public."MATCH" m
        SET "Status" = 'accepted'
        WHERE m."Match_id" = v_match_id;

        SELECT ch."Chat_id"
        INTO v_chat_id
        FROM public."CHAT" ch
        WHERE ch."Match_id" = v_match_id;

        RETURN QUERY SELECT 'matched'::TEXT, v_match_id, v_chat_id;
        RETURN;
    END IF;

    -- 檢查我是否已經送出過待確認邀請 (避免重複送出 pending)
    SELECT m."Match_id"
    INTO v_match_id
    FROM public."MATCH" m
    WHERE m."Sender_pet_id" = v_my_pet_id
      AND m."Receiver_pet_id" = p_target_pet_id
      AND m."Status" = 'pending'
    LIMIT 1;

    IF v_match_id IS NOT NULL THEN
        RETURN QUERY SELECT 'already_pending'::TEXT, v_match_id, NULL::UUID;
        RETURN;
    END IF;

    -- 新增一筆待確認配對邀請（組員 B 的 Check_Match_Species Trigger 會自動驗證同物種）
    INSERT INTO public."MATCH" (
        "Sender_pet_id",
        "Receiver_pet_id",
        "Status"
    )
    VALUES (
        v_my_pet_id,
        p_target_pet_id,
        'pending'
    )
    RETURNING "Match_id" INTO v_match_id;

    RETURN QUERY SELECT 'pending'::TEXT, v_match_id, NULL::UUID;
END;
$function$;

REVOKE ALL ON FUNCTION public.like_pet(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.like_pet(uuid) TO authenticated;


-- 4. 回應收到的配對邀請（接受 accepted 或 婉拒 rejected；左滑略過對方已送來的邀請時亦可呼叫）
CREATE OR REPLACE FUNCTION public.respond_to_match(
    p_match_id uuid,
    p_decision text
)
RETURNS TABLE (
    result_status text,
    match_id uuid,
    chat_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_my_pet_id uuid;
    v_sender_id uuid;
    v_receiver_id uuid;
    v_status text;
    v_existing_match_id uuid;
    v_chat_id uuid;
BEGIN
    v_user_id := (SELECT auth.uid());
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION '請先登入';
    END IF;

    IF p_decision IS NULL OR p_decision NOT IN ('accepted', 'rejected') THEN
        RAISE EXCEPTION '配對回應必須為 accepted 或 rejected';
    END IF;

    SELECT p."Pet_id"
    INTO v_my_pet_id
    FROM public."PET" p
    WHERE p."User_id" = v_user_id;

    IF v_my_pet_id IS NULL THEN
        RAISE EXCEPTION '請先建立你的寵物檔案';
    END IF;

    SELECT m."Sender_pet_id", m."Receiver_pet_id", m."Status"::TEXT
    INTO v_sender_id, v_receiver_id, v_status
    FROM public."MATCH" m
    WHERE m."Match_id" = p_match_id;

    IF v_sender_id IS NULL THEN
        RAISE EXCEPTION '找不到該筆配對紀錄';
    END IF;

    IF v_receiver_id <> v_my_pet_id THEN
        RAISE EXCEPTION '只有接收邀請的寵物飼主可以回應此配對';
    END IF;

    -- 鎖定雙方寵物與該筆配對，確保並行安全
    PERFORM 1
    FROM public."PET" p
    WHERE p."Pet_id" IN (v_sender_id, v_receiver_id)
    ORDER BY p."Pet_id"
    FOR UPDATE;

    SELECT m."Status"::TEXT
    INTO v_status
    FROM public."MATCH" m
    WHERE m."Match_id" = p_match_id
    FOR UPDATE;

    IF v_status <> 'pending' THEN
        RAISE EXCEPTION '此配對邀請已經處理過了';
    END IF;

    IF p_decision = 'accepted' THEN
        -- 再次確認雙方是否已有專屬聊天室，嚴格避免同樣兩隻寵物建立第二個聊天室
        SELECT m."Match_id", ch."Chat_id"
        INTO v_existing_match_id, v_chat_id
        FROM public."MATCH" m
        LEFT JOIN public."CHAT" ch
            ON ch."Match_id" = m."Match_id"
        WHERE m."Status" = 'accepted'
          AND (
              (m."Sender_pet_id" = v_sender_id AND m."Receiver_pet_id" = v_receiver_id)
              OR (m."Sender_pet_id" = v_receiver_id AND m."Receiver_pet_id" = v_sender_id)
          )
        LIMIT 1;

        IF v_existing_match_id IS NOT NULL THEN
            UPDATE public."MATCH" m
            SET "Status" = 'rejected'
            WHERE m."Match_id" = p_match_id;

            RETURN QUERY SELECT 'already_matched'::TEXT, v_existing_match_id, v_chat_id;
            RETURN;
        END IF;

        -- 若有反向待處理邀請一併關閉，確保單一聊天室
        UPDATE public."MATCH" m
        SET "Status" = 'rejected'
        WHERE m."Sender_pet_id" = v_receiver_id
          AND m."Receiver_pet_id" = v_sender_id
          AND m."Status" = 'pending'
          AND m."Match_id" <> p_match_id;

        -- 更新為 accepted -> 自動觸發 Create_Chat_On_Accept 與 Create_Participants
        UPDATE public."MATCH" m
        SET "Status" = 'accepted'
        WHERE m."Match_id" = p_match_id;

        SELECT ch."Chat_id"
        INTO v_chat_id
        FROM public."CHAT" ch
        WHERE ch."Match_id" = p_match_id;

        RETURN QUERY SELECT 'accepted'::TEXT, p_match_id, v_chat_id;
    ELSE
        UPDATE public."MATCH" m
        SET "Status" = 'rejected'
        WHERE m."Match_id" = p_match_id;

        RETURN QUERY SELECT 'rejected'::TEXT, p_match_id, NULL::UUID;
    END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.respond_to_match(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_match(uuid, text) TO authenticated;


-- 5. 查詢我的所有配對紀錄（含收到邀請、已送出喜歡、配對成功與對方寵物跨表資訊）
CREATE OR REPLACE FUNCTION public.get_my_matches()
RETURNS TABLE (
    match_id uuid,
    direction text,
    status text,
    match_time timestamptz,
    other_pet_id uuid,
    other_pet_name text,
    other_pet_species text,
    other_pet_gender text,
    other_pet_age integer,
    other_pet_desexing boolean,
    other_pet_profile text,
    other_pet_region text,
    other_pet_breed text,
    chat_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    WITH my_pet AS (
        SELECT p."Pet_id"
        FROM public."PET" p
        WHERE p."User_id" = (SELECT auth.uid())
    )
    SELECT
        m."Match_id" AS match_id,
        CASE
            WHEN m."Receiver_pet_id" = mine."Pet_id" THEN 'incoming'
            ELSE 'outgoing'
        END::TEXT AS direction,
        m."Status"::TEXT AS status,
        m."Match_time" AS match_time,
        other_p."Pet_id" AS other_pet_id,
        other_p."Name"::TEXT AS other_pet_name,
        CASE WHEN d."Pet_id" IS NOT NULL THEN 'DOG' ELSE 'CAT' END::TEXT AS other_pet_species,
        other_p."Gender"::TEXT AS other_pet_gender,
        other_p."Age" AS other_pet_age,
        other_p."Desexing" AS other_pet_desexing,
        other_p."Profile"::TEXT AS other_pet_profile,
        other_u."Region"::TEXT AS other_pet_region,
        COALESCE(d."Breed", c."Breed")::TEXT AS other_pet_breed,
        ch."Chat_id" AS chat_id
    FROM my_pet mine
    JOIN public."MATCH" m
        ON m."Sender_pet_id" = mine."Pet_id"
        OR m."Receiver_pet_id" = mine."Pet_id"
    JOIN public."PET" other_p
        ON other_p."Pet_id" = CASE
            WHEN m."Sender_pet_id" = mine."Pet_id" THEN m."Receiver_pet_id"
            ELSE m."Sender_pet_id"
        END
    JOIN public."USER" other_u
        ON other_u."User_id" = other_p."User_id"
    LEFT JOIN public."DOG" d
        ON d."Pet_id" = other_p."Pet_id"
    LEFT JOIN public."CAT" c
        ON c."Pet_id" = other_p."Pet_id"
    LEFT JOIN public."CHAT" ch
        ON ch."Match_id" = m."Match_id"
    WHERE (SELECT auth.uid()) IS NOT NULL
    ORDER BY m."Match_time" DESC;
$function$;

REVOKE ALL ON FUNCTION public.get_my_matches() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_matches() TO authenticated;


-- 6. 查詢我的專屬聊天室列表（跨表串聯對方寵物資訊與最新一則訊息預覽）
CREATE OR REPLACE FUNCTION public.get_my_chats()
RETURNS TABLE (
    chat_id uuid,
    match_id uuid,
    create_time timestamptz,
    my_pet_id uuid,
    other_pet_id uuid,
    other_pet_name text,
    other_pet_species text,
    other_pet_gender text,
    other_pet_age integer,
    other_pet_breed text,
    other_pet_region text,
    last_message text,
    last_message_time timestamptz,
    last_sender_id uuid,
    message_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    WITH my_pet AS (
        SELECT p."Pet_id"
        FROM public."PET" p
        WHERE p."User_id" = (SELECT auth.uid())
    )
    SELECT
        ch."Chat_id" AS chat_id,
        ch."Match_id" AS match_id,
        ch."Create_time" AS create_time,
        mine."Pet_id" AS my_pet_id,
        other_p."Pet_id" AS other_pet_id,
        other_p."Name"::TEXT AS other_pet_name,
        CASE WHEN d."Pet_id" IS NOT NULL THEN 'DOG' ELSE 'CAT' END::TEXT AS other_pet_species,
        other_p."Gender"::TEXT AS other_pet_gender,
        other_p."Age" AS other_pet_age,
        COALESCE(d."Breed", c."Breed")::TEXT AS other_pet_breed,
        other_u."Region"::TEXT AS other_pet_region,
        last_msg."Content"::TEXT AS last_message,
        last_msg."Sent_time" AS last_message_time,
        last_msg."Sender_id" AS last_sender_id,
        COALESCE(msg_cnt.cnt, 0) AS message_count
    FROM my_pet mine
    JOIN public."PARTICIPATE" my_part
        ON my_part."Pet_id" = mine."Pet_id"
    JOIN public."CHAT" ch
        ON ch."Chat_id" = my_part."Chat_id"
    JOIN public."PARTICIPATE" other_part
        ON other_part."Chat_id" = ch."Chat_id"
       AND other_part."Pet_id" <> mine."Pet_id"
    JOIN public."PET" other_p
        ON other_p."Pet_id" = other_part."Pet_id"
    JOIN public."USER" other_u
        ON other_u."User_id" = other_p."User_id"
    LEFT JOIN public."DOG" d
        ON d."Pet_id" = other_p."Pet_id"
    LEFT JOIN public."CAT" c
        ON c."Pet_id" = other_p."Pet_id"
    LEFT JOIN LATERAL (
        SELECT msg."Content", msg."Sent_time", msg."Sender_id"
        FROM public."MESSAGE" msg
        WHERE msg."Chat_id" = ch."Chat_id"
        ORDER BY msg."Sent_time" DESC, msg."Message_id" DESC
        LIMIT 1
    ) last_msg ON true
    LEFT JOIN LATERAL (
        SELECT COUNT(*) AS cnt
        FROM public."MESSAGE" msg2
        WHERE msg2."Chat_id" = ch."Chat_id"
    ) msg_cnt ON true
    WHERE (SELECT auth.uid()) IS NOT NULL
    ORDER BY COALESCE(last_msg."Sent_time", ch."Create_time") DESC;
$function$;

REVOKE ALL ON FUNCTION public.get_my_chats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_chats() TO authenticated;


-- 7. 查詢特定聊天室的所有歷史訊息（驗證目前登入者的寵物必須是該聊天室參與者）
CREATE OR REPLACE FUNCTION public.get_chat_messages(p_chat_id uuid)
RETURNS TABLE (
    message_id uuid,
    chat_id uuid,
    sender_id uuid,
    sender_name text,
    is_mine boolean,
    content text,
    sent_time timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_my_pet_id uuid;
BEGIN
    v_user_id := (SELECT auth.uid());
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION '請先登入';
    END IF;

    SELECT p."Pet_id"
    INTO v_my_pet_id
    FROM public."PET" p
    WHERE p."User_id" = v_user_id;

    IF v_my_pet_id IS NULL OR NOT public.is_chat_participant(p_chat_id) THEN
        RAISE EXCEPTION '你沒有權限查看此聊天室的訊息';
    END IF;

    RETURN QUERY
    SELECT
        msg."Message_id" AS message_id,
        msg."Chat_id" AS chat_id,
        msg."Sender_id" AS sender_id,
        sender_p."Name"::TEXT AS sender_name,
        (msg."Sender_id" = v_my_pet_id) AS is_mine,
        msg."Content"::TEXT AS content,
        msg."Sent_time" AS sent_time
    FROM public."MESSAGE" msg
    JOIN public."PET" sender_p
        ON sender_p."Pet_id" = msg."Sender_id"
    WHERE msg."Chat_id" = p_chat_id
    ORDER BY msg."Sent_time" ASC, msg."Message_id" ASC;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_chat_messages(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_chat_messages(uuid) TO authenticated;


-- 8. 發送聊天室訊息（驗證發送者為該聊天室的兩隻寵物之一，並寫入 MESSAGE）
CREATE OR REPLACE FUNCTION public.send_chat_message(
    p_chat_id uuid,
    p_content text
)
RETURNS TABLE (
    message_id uuid,
    chat_id uuid,
    sender_id uuid,
    content text,
    sent_time timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_my_pet_id uuid;
    v_trimmed text;
    v_msg_id uuid;
    v_sent_time timestamptz;
BEGIN
    v_user_id := (SELECT auth.uid());
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION '請先登入';
    END IF;

    SELECT p."Pet_id"
    INTO v_my_pet_id
    FROM public."PET" p
    WHERE p."User_id" = v_user_id;

    IF v_my_pet_id IS NULL THEN
        RAISE EXCEPTION '請先建立你的寵物檔案';
    END IF;

    IF p_chat_id IS NULL OR NOT public.is_chat_participant(p_chat_id) THEN
        RAISE EXCEPTION '你不是此聊天室的參與者，無法發送訊息';
    END IF;

    v_trimmed := pg_catalog.btrim(COALESCE(p_content, ''));
    IF v_trimmed = '' THEN
        RAISE EXCEPTION '訊息內容不可為空白';
    END IF;

    IF pg_catalog.char_length(v_trimmed) > 1000 THEN
        RAISE EXCEPTION '單則訊息長度不可超過 1000 字';
    END IF;

    INSERT INTO public."MESSAGE" (
        "Chat_id",
        "Sender_id",
        "Content"
    )
    VALUES (
        p_chat_id,
        v_my_pet_id,
        v_trimmed
    )
    RETURNING "Message_id", "Sent_time"
    INTO v_msg_id, v_sent_time;

    RETURN QUERY
    SELECT
        v_msg_id,
        p_chat_id,
        v_my_pet_id,
        v_trimmed,
        v_sent_time;
END;
$function$;

REVOKE ALL ON FUNCTION public.send_chat_message(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_chat_message(uuid, text) TO authenticated;


-- ============================================================================
-- 四、啟用 MESSAGE 表的 Supabase Realtime 即時推播（若已加入則自動略過）
-- ============================================================================
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
    ) AND NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'MESSAGE'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public."MESSAGE";
    END IF;
END
$$;

COMMIT;
