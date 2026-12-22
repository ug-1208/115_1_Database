# CLAUDE.md

Pawfect Match 是 115-1 資料庫應用課程的寵物交友配對平台。前端使用 React 18、TypeScript、Vite；後端使用 Supabase（PostgreSQL、Auth、Realtime）。介面文字、錯誤訊息與註解一律使用繁體中文。

## 開發與驗證

```bash
npm install
npm run dev
npm run build
```

- `.env` 與 `.env.local` 僅供本機使用；勿提交或將金鑰寫入程式碼、文件。前端只使用 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY`，禁止使用 `service_role` key。
- 目前沒有測試框架或 lint；`npm run build` 會執行 TypeScript 檢查及 Vite 建置。只需型別檢查時可執行 `npx tsc -b --noEmit`。
- 建置可能更新被追蹤的 `tsconfig.tsbuildinfo`。建置後先檢查 `git diff -- tsconfig.tsbuildinfo`；只有確認變更是本次建置產生、且沒有既有修改時才還原。不要提交建置產生的變更。

## 架構導覽

- `src/App.tsx`：登入狀態、首次建檔導流及主要分頁導覽。
- `src/components/`：登入、建檔、設定、滑卡、配對通知與聊天室等功能元件。
- `src/regions.ts`：全台 22 縣市共用清單；縣市選項應由此引用，不要在元件中另寫清單。
- `sql/d_match_chat_rls_rpc.sql`：配對與聊天的 RLS、RPC；設計與整合測試見 `docs/D_配對與聊天室開發紀錄.md`。
- 資料表包括 `USER`、`PET`、`DOG`、`CAT`、`MATCH`、`CHAT`、`PARTICIPATE`、`MESSAGE`。資料表與欄位使用大小寫敏感的帶引號識別字，SQL 與 Supabase 查詢須保留原始大小寫。
- 資料庫已有配對物種、狀態轉換、接受配對後建立聊天室／參與者、訊息參與者等 Trigger 與約束。修改相關邏輯前先確認設計，勿在前端重複實作或繞過。
- `src/components/TaskManager.tsx` 是未使用的範本，操作不存在的 `tasks` 表；不要引用。

## 資料庫與安全

- 跨表讀寫使用 `SECURITY DEFINER` RPC，設定 `search_path` 為空字串，撤銷 `PUBLIC`、`anon` 權限，僅授權 `authenticated`。前端不可直接寫入 `MATCH`、`CHAT`、`MESSAGE`。
- RPC 的登入身分一律由 `(SELECT auth.uid())` 取得，不信任前端傳入的使用者或寵物 ID。
- 每個 `.rpc()`、`.from()` 呼叫都要處理錯誤，以繁體中文清楚告知使用者；不可吞掉錯誤或讓載入狀態無法結束。Supabase 錯誤依 `error.code` 對應中文，不直接顯示英文原文。
- SQL 腳本需可重複執行；修改資料表、RPC、RLS 前先與 README 協作規範中的相關負責人確認。

## 資料量與穩定性

- 列表查詢要有上限、穩定排序；會成長的資料使用分頁或游標，避免一次載入全部資料。Supabase 單次回傳筆數受專案設定限制，不能假設超過上限會報錯。
- 列表 UI 要限制渲染量或提供分頁。排序需加入穩定的唯一鍵作為 tie-breaker，避免分頁重複或漏資料。
- 篩選條件改變會觸發查詢時，文字輸入需 debounce，並忽略過期回應；能用下拉選單時優先避免自由文字查詢。
- `setInterval`、Realtime channel、事件監聽等都要在 `useEffect` cleanup 中清除。優先使用 Realtime，避免重複輪詢；若保留輪詢，僅查詢游標之後的新資料，不要整包重抓。
- 寫入需防止重複送出（例如送出中停用按鈕），並以資料庫約束作為最後防線。累積於 `localStorage` 或狀態中的資料需限制數量或設定過期清理。
- 輸入長度需由前端 `maxLength` 與資料庫約束共同限制：訊息 1000 字、寵物名稱 20 字、品種 10 字、自介 150 字。

## 前端慣例

- 新功能優先使用獨立元件；共用選項（如縣市、品種）集中管理。
- 明確定義型別；RPC 回傳型別需對應 SQL `RETURNS TABLE` 欄位名稱。
- 全站樣式放在 `App.css`，元件樣式放在相鄰的 CSS 檔。導覽列使用 `grid-auto-flow: column`。
- 手機版（寬度 ≤640px）導覽列固定於底部；修改版面時需一併檢查桌面與手機尺寸。

## 協作與資料操作

- 開發前依 README 協作規範同步分支並確認相關負責人；各成員使用自己的分支，透過 Pull Request 合併。
- 大量匯入需分批寫入（每批建議數百筆以內），逐批檢查錯誤；不可逐筆送出請求或一次寫入數萬筆。
- 匯入資料需遵守 `USER` → `PET` → `DOG`／`CAT` 外鍵順序及一位飼主對應一隻寵物的規則。`MATCH` 寫入需遵守 Trigger；`accepted` 會自動建立 `CHAT` 與 `PARTICIPATE`，不可重複手動建立。
- 大量資料操作只在測試用 Supabase 專案執行；破壞性操作先於測試專案驗證，並分批執行。
- 完成功能後執行 `npm run build`。不要提交 `.env`、`.env.local`、金鑰、建置產生的 `tsconfig.tsbuildinfo` 變更、`dist/` 或 `node_modules/`。Commit 訊息使用繁體中文，簡述變更內容。
