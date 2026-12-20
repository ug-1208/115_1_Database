-- ==================================
--          查看自己的資料
-- ==================================
--登入者只能直接查詢自己的USER資料
CREATE POLICY "User_Select_Own"
ON "public"."USER"
FOR SELECT
TO authenticated
USING (
    "User_id" = (SELECT auth.uid())
);

-- 查看自己寵物的資料
CREATE POLICY "Pet_Select_Own"
ON "public"."PET"
FOR SELECT
TO authenticated
USING (
    "User_id" = (SELECT auth.uid())
);

-- DOG查看自己寵物的資料
CREATE POLICY "Dog_Select_Own"
ON "public"."DOG"
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM "public"."PET" p
        WHERE p."Pet_id" = "DOG"."Pet_id"
          AND p."User_id" = (SELECT auth.uid())
    )
);

-- CAT查看自己寵物的資料
CREATE POLICY "Cat_Select_Own"
ON "public"."CAT"
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM "public"."PET" p
        WHERE p."Pet_id" = "CAT"."Pet_id"
          AND p."User_id" = (SELECT auth.uid())
    )
);

-- ==================================
--          修改自己的資料
-- ==================================
-- 修改使用者資料
CREATE POLICY "User_Update_Own"
ON public."USER"
FOR UPDATE
TO authenticated
USING (
    "User_id" = (SELECT auth.uid())
)
WITH CHECK (
    "User_id" = (SELECT auth.uid())
);

-- 移除一般使用者原有的整表UPDATE權限
REVOKE UPDATE
ON TABLE public."USER"
FROM PUBLIC, anon, authenticated;

-- 只開放兩個欄位的修改權限
GRANT UPDATE ("Birth_day", "Region")
ON TABLE public."USER"
TO authenticated;

-- 修改寵物資料
CREATE POLICY "Pet_Update_Own"
ON public."PET"
FOR UPDATE
TO authenticated
USING (
    "User_id" = (SELECT auth.uid())
)
WITH CHECK (
    "User_id" = (SELECT auth.uid())
);

-- 移除一般登入角色原有的整表 UPDATE 權限
REVOKE UPDATE
ON TABLE public."PET"
FROM PUBLIC, anon, authenticated;

-- 只允許修改寵物卡片的五個欄位
GRANT UPDATE (
    "Name",
    "Gender",
    "Age",
    "Profile",
    "Desexing"
)
ON TABLE public."PET"
TO authenticated;

-- DOG修改資料
CREATE POLICY "Dog_Update_Own"
ON public."DOG"
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public."PET" p
        WHERE p."Pet_id" = "DOG"."Pet_id"
          AND p."User_id" = (SELECT auth.uid())
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public."PET" p
        WHERE p."Pet_id" = "DOG"."Pet_id"
          AND p."User_id" = (SELECT auth.uid())
    )
);

-- CAT修改資料
CREATE POLICY "Cat_Update_Own"
ON public."CAT"
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public."PET" p
        WHERE p."Pet_id" = "CAT"."Pet_id"
          AND p."User_id" = (SELECT auth.uid())
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public."PET" p
        WHERE p."Pet_id" = "CAT"."Pet_id"
          AND p."User_id" = (SELECT auth.uid())
    )
);

-- 移除一般登入角色對 DOG、CAT 的整表 UPDATE 權限
REVOKE UPDATE
ON TABLE public."DOG", public."CAT"
FROM PUBLIC, anon, authenticated;

-- 只允許修改品種
GRANT UPDATE ("Breed")
ON TABLE public."DOG"
TO authenticated;

GRANT UPDATE ("Breed")
ON TABLE public."CAT"
TO authenticated;