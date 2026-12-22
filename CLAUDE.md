# CLAUDE.md

Pawfect Match：115-1 資料庫應用課程的寵物交友配對平台。前端 React 18 + TypeScript + Vite，後端 Supabase（PostgreSQL、Auth、Realtime）。介面文字、錯誤訊息、註解、commit 訊息一律使用繁體中文。

本文件給 Claude 在**每次開始開發前**閱讀。請依序完成「一、開始前」，再動手。

## 一、開始前（每次必做）

1. **同步程式碼**：`git status` 確認工作區狀態，`git pull` 取得最新版本。組員會直接推 `main`，且可能改到 SQL 與文件。
2. **看最近有誰改了什麼**：`git log --oneline -10`，並對 `sql/`、`docs/` 另跑 `git log --oneline -5 -- sql docs`。SQL 若有新變動，提醒使用者資料庫端可能需要重新執行。
3. **讀要動的檔案**：先讀要修改的元件與它引用的共用檔（`src/regions.ts`、`Onboarding.tsx` 匯出的品種清單等），不要憑印象改。涉及資料庫時，先讀 `sql/d_match_chat_rls_rpc.sql` 與 `docs/D_配對與聊天室開發紀錄.md`。
4. **確認基準狀態**：`npx tsc -b --noEmit` 先跑一次，知道開始前是否已有型別錯誤，避免把既有問題算在自己頭上。
5. **需求不明確就先問**：會影響整體設計的選擇（例如功能要刪除還是隱藏、改前端還是改資料庫）先請使用者決定，不要自己猜。
6. **不要在 `main` 上直接做大改動**；README 建議每位成員使用自己的分支並透過 Pull Request 合併。使用者明確要求直接合併或推送時再照辦。

## 二、需要先確認才能動的事

下列變更先向使用者說明並取得同意（專案由多位組員分工，A 文件與測試、B 資料表與基本 RLS、C 前端與登入、D 配對與聊天）：

- 修改 `App.tsx` 的導流或導覽、資料表結構、Trigger、RPC、RLS。
- 任何需要**在 Supabase 端執行 SQL** 的變更：前端程式無法替你執行，要明確告知使用者「需要到 SQL Editor 執行哪一段」，並說明在執行之前前端會怎樣。
- 刪除資料、批次改資料、大量匯入。這類操作只能在**測試用 Supabase 專案**進行，不可對正式資料庫直接執行。
- 新增套件、改建置設定。

## 三、專案現況（避免重做已移除的東西）

以下功能**已被移除**，除非使用者明確要求，不要重新加入：探索頁（`ExplorePets`、`explore_pets` 呼叫）、寵物照片上傳、個性標籤、滑卡的品種篩選、聊天分頁的聊天室數量徽章。

資料庫端 `explore_pets` 函式與 `get_swipe_candidates` 的 `p_breed` 參數仍然存在，只是前端不再使用。

`src/components/TaskManager.tsx` 是起始範本遺留，操作不存在的 `tasks` 表，不要引用。

## 四、動手時的守則

**架構**
- 縣市清單只從 `src/regions.ts` 引用，不要在元件內另寫（曾因各檔案各寫六個縣市造成基隆無法配對）。
- 表名與欄名是大小寫敏感的帶引號識別字（如 `"Pet_id"`、`"USER"`），SQL 與 `supabase.from(...)` 須照原樣。
- 資料庫已有 Trigger 與約束：同物種才能配對、配對狀態只能由 `pending` 轉為 `accepted`／`rejected`、`accepted` 時自動建立 `CHAT` 與 `PARTICIPATE`、訊息發送者必須是聊天室參與者。不要在前端重複實作或繞過；貓與狗不能配對由資料庫保證。

**資料庫與安全**
- 跨表讀寫走 `SECURITY DEFINER` RPC（`SET search_path TO ''`，撤銷 `PUBLIC`、`anon`，只授權 `authenticated`）。前端不可直接寫入 `MATCH`、`CHAT`、`MESSAGE`。
- RPC 內身分一律用 `(SELECT auth.uid())`，不信任前端傳入的使用者或寵物 ID。SQL 腳本須可重複執行（`CREATE OR REPLACE`）。
- 前端只使用 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY`，禁止 `service_role` key。`.env`、`.env.local` 不可提交，金鑰不可寫進程式碼或文件。

**錯誤處理與使用者提示**
- 每個 `.rpc()`、`.from()` 呼叫都要處理 `error`，用繁體中文告知，不可吞掉錯誤或讓載入狀態無法結束。Supabase 錯誤依 `error.code` 對應中文，不直接顯示英文原文。
- 錯誤要讓使用者知道錯在哪（例如註冊「Email 已註冊」與登入「Email 或密碼錯誤」要分開）。

**大量資料與穩定性**
- 現況缺口：`get_swipe_candidates` 沒有 `LIMIT`、`get_chat_messages` 回傳整個聊天室歷史，`ChatCenter` 同時用 Realtime 與每 3.5 秒輪詢並整包重抓，`SwipeMatch` 的略過清單無上限地累積在 `localStorage`。動到這些地方時順便改善，且不可讓它們更糟。
- 會回傳列表的查詢要有上限與穩定排序（加主鍵作 tie-breaker），會成長的資料用分頁或游標；Supabase 單次回傳筆數有上限，超過會被靜默截斷。列表 UI 要限制渲染量。
- 篩選條件變動會觸發查詢時，文字輸入需 debounce 並忽略過期回應；能用下拉選單就不用自由輸入。
- `setInterval`、Realtime channel、事件監聽都要在 `useEffect` cleanup 清除。能用 Realtime 就不要疊加輪詢。
- 寫入要防重複送出（送出中停用按鈕），並以資料庫約束作最後防線。輸入長度同時由前端 `maxLength` 與資料庫約束限制：訊息 1000 字、寵物名稱 20 字、品種 10 字、自介 150 字。
- 大量匯入：分批寫入（每批數百筆以內）並逐批檢查錯誤；遵守 `USER` → `PET` → `DOG`／`CAT` 的外鍵順序與一位飼主一隻寵物；`MATCH` 寫入須遵守 Trigger，`accepted` 會自動建立 `CHAT` 與 `PARTICIPATE`，不可手動重複建立。

**前端慣例**
- 新功能優先做成獨立元件，共用選項集中管理；明確定義型別，RPC 回傳型別對應 SQL `RETURNS TABLE` 欄位。
- 全站樣式在 `App.css`，元件樣式在相鄰 CSS。導覽列使用 `grid-auto-flow: column`，分頁增減不需改欄數。手機版（寬度 ≤640px）導覽列固定於底部，改版面時桌面與手機都要檢查。

## 五、完成前

1. 執行 `npm run build`（= `tsc -b && vite build`）。目前沒有測試框架與 lint，這是唯一的自動檢查。無法實際開瀏覽器驗證時，如實告知「只通過型別檢查，未實際操作畫面」。
2. 建置可能更新被追蹤的 `tsconfig.tsbuildinfo`：先 `git diff -- tsconfig.tsbuildinfo`，確認變更是本次建置產生、沒有既有修改，才還原；不要提交它。
3. 不要提交 `.env`、`.env.local`、金鑰、`dist/`、`node_modules/`。
4. 只有使用者要求時才 commit、推送、合併。推送被拒絕（遠端有新 commit）時，先看遠端改了什麼，確認無衝突再合併，不要強制推送。
5. 回報時說明：改了什麼、哪些沒驗證、哪些需要使用者到 Supabase 執行。
