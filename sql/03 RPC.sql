-- ==================================
--          新增使用者資料
-- ==================================
BEGIN;

CREATE OR REPLACE FUNCTION public.create_user_profile(
    p_birth_day DATE,
    p_region TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_email TEXT;
BEGIN
    -- 1. 取得目前登入者
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL
       OR (SELECT auth.role()) <> 'authenticated'
    THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- 2. 驗證生日
    IF p_birth_day IS NULL
       OR p_birth_day > CURRENT_DATE
    THEN
        RAISE EXCEPTION 'Invalid birth date';
    END IF;

    -- 3. 驗證地區
    IF p_region IS NULL
       OR pg_catalog.btrim(p_region) = ''
       OR pg_catalog.char_length(p_region) > 50
    THEN
        RAISE EXCEPTION 'Invalid region';
    END IF;

    -- 4. 從 Supabase Auth 取得 Email
    SELECT a.email
    INTO v_email
    FROM auth.users a
    WHERE a.id = v_user_id;

    IF v_email IS NULL
       OR pg_catalog.char_length(v_email) > 100
    THEN
        RAISE EXCEPTION 'Valid Auth email required';
    END IF;

    -- 5. 確認尚未建立個人檔案
    IF EXISTS (
        SELECT 1
        FROM public."USER" u
        WHERE u."User_id" = v_user_id
    ) THEN
        RAISE EXCEPTION 'User profile already exists';
    END IF;

    -- 6. 建立 USER 個人檔案
    INSERT INTO public."USER" (
        "User_id",
        "Email",
        "Birth_day",
        "Region"
    )
    VALUES (
        v_user_id,
        v_email,
        p_birth_day,
        pg_catalog.btrim(p_region)
    );

    -- 7. 回傳使用者 UUID
    RETURN v_user_id;
END;
$$;

-- 8. 限制 RPC 執行權限
REVOKE ALL
ON FUNCTION public.create_user_profile(DATE, TEXT)
FROM PUBLIC, anon;

GRANT EXECUTE
ON FUNCTION public.create_user_profile(DATE, TEXT)
TO authenticated;

COMMIT;

-- ==================================
--          新增寵物資料
-- ==================================
BEGIN;

CREATE OR REPLACE FUNCTION public.create_pet(
    p_species TEXT,
    p_name TEXT,
    p_gender TEXT,
    p_age INTEGER,
    p_profile TEXT,
    p_desexing BOOLEAN,
    p_breed TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_pet_id UUID;
BEGIN
    -- 1. 檢查登入身分
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL
       OR (SELECT auth.role()) IS DISTINCT FROM 'authenticated'
    THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- 2. 確認已建立 USER 個人檔案
    IF NOT EXISTS (
        SELECT 1
        FROM public."USER"
        WHERE "User_id" = v_user_id
    ) THEN
        RAISE EXCEPTION 'Owner profile not found';
    END IF;

    -- 3. 確認物種
    IF p_species IS NULL
       OR p_species NOT IN ('DOG', 'CAT')
    THEN
        RAISE EXCEPTION 'Species must be DOG or CAT';
    END IF;

    -- 4. 檢查寵物名稱
    IF p_name IS NULL
       OR pg_catalog.btrim(p_name) = ''
       OR pg_catalog.char_length(p_name) > 20
    THEN
        RAISE EXCEPTION 'Invalid pet name';
    END IF;

    -- 5. 檢查性別
    IF p_gender IS NULL
       OR p_gender NOT IN ('M', 'F')
    THEN
        RAISE EXCEPTION 'Gender must be M or F';
    END IF;

    -- 6. 檢查年齡
    IF p_age IS NOT NULL AND p_age < 0 THEN
        RAISE EXCEPTION 'Age cannot be negative';
    END IF;

    -- 7. 檢查是否結紮
    IF p_desexing IS NULL THEN
        RAISE EXCEPTION 'Desexing is required';
    END IF;

    -- 8. 檢查品種
    IF p_breed IS NULL
       OR pg_catalog.btrim(p_breed) = ''
       OR pg_catalog.char_length(p_breed) > 10
    THEN
        RAISE EXCEPTION 'Invalid breed';
    END IF;

    -- 9. 一個飼主只能建立一隻寵物
    IF EXISTS (
        SELECT 1
        FROM public."PET"
        WHERE "User_id" = v_user_id
    ) THEN
        RAISE EXCEPTION 'Owner already has a pet';
    END IF;

    -- 10. 新增 PET
    INSERT INTO public."PET" (
        "Name",
        "Gender",
        "Age",
        "Profile",
        "Desexing",
        "User_id"
    )
    VALUES (
        p_name,
        p_gender::CHAR(1),
        p_age,
        p_profile,
        p_desexing,
        v_user_id
    )
    RETURNING "Pet_id" INTO v_pet_id;

    -- 11. 新增對應物種
    IF p_species = 'DOG' THEN

        INSERT INTO public."DOG" (
            "Pet_id",
            "Breed"
        )
        VALUES (
            v_pet_id,
            p_breed
        );

    ELSE

        INSERT INTO public."CAT" (
            "Pet_id",
            "Breed"
        )
        VALUES (
            v_pet_id,
            p_breed
        );

    END IF;

    -- 12. 回傳新寵物的 UUID
    RETURN v_pet_id;
END;
$$;

-- 限制 RPC 執行權限
REVOKE ALL
ON FUNCTION public.create_pet(
    TEXT, TEXT, TEXT, INTEGER, TEXT, BOOLEAN, TEXT
)
FROM PUBLIC, anon;

GRANT EXECUTE
ON FUNCTION public.create_pet(
    TEXT, TEXT, TEXT, INTEGER, TEXT, BOOLEAN, TEXT
)
TO authenticated;

COMMIT;