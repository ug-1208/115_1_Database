-- ==================================
--          修正TRUNCATE權限
-- ==================================
REVOKE TRUNCATE
ON TABLE
    public."USER",
    public."PET",
    public."DOG",
    public."CAT",
    public."MATCH",
    public."CHAT",
    public."PARTICIPATE",
    public."MESSAGE"
FROM anon, authenticated;


-- ==================================
--    修正 TRIGGER、REFERENCES 權限
-- ==================================
-- 一般使用者不需要建立 Trigger 或外鍵，
-- 因此撤銷不必要的權限，落實最小權限原則。
-- 此操作不會刪除已建立的 Trigger 或外鍵。
REVOKE TRIGGER, REFERENCES
ON TABLE
    public."USER",
    public."PET",
    public."DOG",
    public."CAT",
    public."MATCH",
    public."CHAT",
    public."PARTICIPATE",
    public."MESSAGE"
FROM anon, authenticated;


-- ==================================
--      修正 INSERT、DELETE 權限
-- ==================================
-- 目前 USER、PET、DOG、CAT 的新增操作
-- 透過 SECURITY DEFINER RPC 執行。
-- 撤銷一般使用者不必要的直接 INSERT、DELETE 權限。
-- 若未來調整建檔方式，需重新評估相關授權。

REVOKE INSERT, DELETE
ON TABLE
    public."USER",
    public."PET",
    public."DOG",
    public."CAT"
FROM anon, authenticated;

-- ==================================
--      撤銷 anon 的 SELECT 權限
-- ==================================
-- USER、PET、DOG、CAT 不提供匿名直接查詢。
-- 已登入使用者仍保留 SELECT 權限，
-- 並由 RLS 限制只能讀取自己的資料。

REVOKE SELECT
ON TABLE
    public."USER",
    public."PET",
    public."DOG",
    public."CAT"
FROM anon;
