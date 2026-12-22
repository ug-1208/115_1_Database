# 📋 成員 D 開發與交接紀錄（配對、聊天室、訊息查詢、跨表函式與 RLS + 全站 RWD）

本文件整理成員 **D** 完成的所有資料庫（RLS 政策、跨表 RPC 函式）與前端（滑卡配對、配對通知管理、即時聊天室、全站 UI 美化與 RWD 響應式設計）實作細節，供組員 **A（撰寫報告／執行整合測試）**、**B（資料庫核對）**、**C（前端與登入整合核對）** 參閱。

---

## 一、與組員 B、C 架構對接說明

### 1. 與組員 C 的登入身分串接方式
- 前端統一透過 `supabase.auth.getSession()` 與 `supabase.auth.onAuthStateChange()` 維護登入狀態（`src/App.tsx`、`src/components/Auth.tsx`）。
- SQL 端所有 RLS 政策與 RPC 函式統一以 `(SELECT auth.uid())` 取得目前登入使用者的 UUID，對應 `"USER"."User_id"`，再透過 `"PET"."User_id" = (SELECT auth.uid())` 查出該飼主綁定的唯一寵物 `"Pet_id"`，確保前端無法偽造他人或他寵身分。

### 2. 與組員 B 的資料庫約束與 Trigger 無縫銜接
- **完全保留、未改動組員 B 已建立的任何資料表、欄位、外鍵、Trigger 與既有 RLS**。
- 直接對接組員 B 已建置的自動化機制：
  - `Check_Match_Species`：驗證配對雙方必須同為 `DOG` 或同為 `CAT`。
  - `Check_Match_Status_Transition`：確保配對狀態僅能由 `'pending'` 轉為 `'accepted'` 或 `'rejected'`。
  - `Create_Chat_On_Accept` + `Create_Participants`：當 `MATCH."Status"` 更新為 `'accepted'` 時，自動新增一筆綁定 `"Match_id"` 的 `CHAT`，並自動將雙方 `"Pet_id"` 寫入 `PARTICIPATE`（剛好兩隻寵物）。
  - `Message_Sender_Participant`（複合外鍵）：強制 `MESSAGE("Chat_id", "Sender_id")` 必須存在於 `PARTICIPATE("Chat_id", "Pet_id")`。
- **為什麼採用 `SECURITY DEFINER` 跨表 RPC 函式？**
  - 由於組員 B 在 `USER`、`PET`、`DOG`、`CAT` 設定的 RLS 為 `*_Select_Own`（僅允許查詢自己的資料），若前端直接對 `MATCH` 寫入或直接跨表查詢配對對象／聊天對象的名稱、品種與地區，會被 `PET`/`DOG`/`CAT` 的 RLS 阻擋。
  - 因此比照組員 B 的 `create_user_profile`、`create_pet` 架構，將配對與聊天的跨表讀寫封裝為 `SECURITY DEFINER`（搭配 `SET search_path TO ''` 與嚴謹身分檢查）的 RPC 函式，並撤銷 `PUBLIC` 與 `anon` 執行權限，僅開放已登入的 `authenticated` 角色呼叫。

---

## 二、資料庫實作清單（`sql/d_match_chat_rls_rpc.sql`）

### 1. 資料表權限與 Row-Level Security (RLS) 政策
- **表層級權限（最小權限原則）**：對 `MATCH`、`CHAT`、`PARTICIPATE`、`MESSAGE` 四張表撤銷 `PUBLIC`、`anon`、`authenticated` 的直接 `UPDATE` 與 `DELETE` 權限（配對狀態更新統一經由 `SECURITY DEFINER` RPC 驗證商業邏輯，不開放前端直接修改或刪除紀錄）。

| 資料表 | Policy 名稱 | 操作 | 規則說明 |
|---|---|---|---|
| `MATCH` | `Match_Select_Own` | `SELECT` | 僅允許查詢自己寵物為 `Sender_pet_id` 或 `Receiver_pet_id` 的配對紀錄（新增與更新統一經由下方 RPC 驗證商業邏輯） |
| `CHAT` | `Chat_Select_Participant` | `SELECT` | 透過輔助函式 `is_chat_participant("Chat_id")` 檢查自己寵物是否參與該聊天室 |
| `PARTICIPATE` | `Participate_Select_Participant` | `SELECT` | 僅允許讀取自己寵物有參與之聊天室的成員名單（使用輔助函式避免 RLS 自我查詢遞迴） |
| `MESSAGE` | `Message_Select_Participant` | `SELECT` | 僅允許讀取自己寵物所參與聊天室內的歷史訊息 |
| `MESSAGE` | `Message_Insert_Participant` | `INSERT` | 驗證 `Sender_id` 為目前登入者的寵物、屬於該 `Chat_id` 參與者，且去除空白後訊息長度 `> 0` |

### 2. 跨表函式 (RPC) 規格表
| 函式名稱 | 用途 | 關鍵商業邏輯與防呆檢查 |
|---|---|---|
| `is_chat_participant(p_chat_id)` | RLS 與權限檢查輔助 | 檢查 `auth.uid()` 的寵物是否存在於指定 `Chat_id` 的 `PARTICIPATE` 中 |
| `get_my_pet_summary()` | 導覽列狀態與紅點徽章 | 跨表回傳自己寵物的名稱、物種、品種、地區，以及「待確認邀請數」與「聊天室數」 |
| `get_swipe_candidates(...)` | 滑卡候選寵物查詢 | 強制物種隔離（狗配狗、貓配貓）；支援**目標縣市、性別、結紮、品種關鍵字**過濾；自動排除已配對 (`accepted`) 與已送出待確認 (`pending`) 對象；支援「冷卻後重試 (`p_include_rejected`)」開關；優先排序已喜歡我的對象 |
| `like_pet(p_target_pet_id)` | 右滑按喜歡／發起配對 | 1. 依 `Pet_id` 順序 `FOR UPDATE` 鎖定雙方寵物，防止同時互滑造成競爭條件<br>2. 嚴格檢查是否已有 `accepted` 配對，**避免同樣兩隻寵物建立第二個聊天室**<br>3. **探探雙向配對機制**：若對方已先對我送出 `pending`，自動更新為 `accepted` 並觸發建立 `CHAT` 與 `PARTICIPATE`<br>4. 若無則新增一筆 `pending` 邀請 |
| `respond_to_match(p_match_id, p_decision)` | 接受或婉拒配對邀請 | 驗證只有 `Receiver_pet_id` 的飼主可回應（發起方不可自行接受）；接受時檢查並關閉反向重複邀請，更新為 `accepted` 自動開啟聊天室 |
| `get_my_matches()` | 配對通知與歷史紀錄查詢 | 跨表串聯 `MATCH`、`PET`、`USER`、`DOG`/`CAT`、`CHAT`，區分 `incoming`（誰喜歡我）與 `outgoing`（我送出的），並附帶 `chat_id` |
| `get_my_chats()` | 專屬聊天室列表查詢 | 跨表串聯 `PARTICIPATE`、`CHAT`、對方寵物資訊，並以 `LATERAL JOIN` 撈出每個聊天室的最新一則訊息與時間，依最新互動時間排序 |
| `get_chat_messages(p_chat_id)` | 聊天室歷史訊息查詢 | 驗證呼叫者為該聊天室參與者後，依 `Sent_time ASC` 回傳訊息與 `is_mine` 標記 |
| `send_chat_message(p_chat_id, p_content)` | 發送聊天訊息 | 驗證參與者身分、檢查非空白與長度上限（1000 字），寫入 `MESSAGE` |

> 此外腳本已將 `public."MESSAGE"` 加入 `supabase_realtime` Publication，支援前端 WebSocket 即時推播。

---

## 三、前端新增與美化檔案清單

| 檔案路徑 | 異動類型 | 說明 |
|---|---|---|
| `src/components/SwipeMatch.tsx` | 新增 | **探探風滑卡配對頁**：支援按鈕、鍵盤 `←` / `→` 與手機手指觸控左右滑卡；左滑略過紀錄於 `localStorage` 不重複瀏覽（可一鍵重設）；支援縣市／性別／結紮／品種篩選；雙向配對成功彈出慶祝視窗並一鍵跳轉聊天室 |
| `src/components/MatchCenter.tsx` | 新增 | **配對通知與紀錄頁**：分頁檢視「💓 誰喜歡我（可按接受／婉拒）」、「✨ 配對成功（一鍵進聊天室）」、「⏳ 已送出／歷史」 |
| `src/components/ChatCenter.tsx` | 新增 | **專屬即時聊天室**：左側聊天室清單＋最新訊息預覽，右側氣泡對話視窗；內建 Supabase Realtime 訂閱＋3.5 秒定時同步雙重保險；手機版自動切換為「列表 ⇄ 對話視窗」單欄視圖 |
| `src/App.tsx` | 整合導覽 | 整合四個主功能分頁（滑卡、配對通知紅點、聊天室、設定切換），保留組員 C/B 的登入與首次建檔導流 |
| `src/App.css` & `index.html` | UI 美化 + RWD | 統一全站視覺風格（不改動組員 B/C 表單元件程式碼即可美化登入頁、飼主／寵物建檔與設定表單）；實作電腦／平板／手機三段 RWD（手機版自動切換為固定底部 App 導覽列） |

---

## 四、建議整合測試案例（供組員 A 測試與寫入報告）

1. **物種隔離測試**：登入養「狗」帳號 A 與養「貓」帳號 C → 在滑卡頁面確認雙方不會看見彼此；若嘗試透過 API 將狗與貓配對，資料庫 `Check_Match_Species` 會拒絕。
2. **單向喜歡與通知接受流程**：
   - 帳號 A（狗）對帳號 B（狗）右滑按「❤️ 喜歡」→ `MATCH` 新增一筆 `status = 'pending'`。
   - 帳號 B 上方導覽列「💌 配對」出現紅點 `1` → 點擊「❤️ 接受配對」→ `MATCH` 轉為 `'accepted'`，自動產生 `CHAT` 與兩筆 `PARTICIPATE` 紀錄。
3. **探探雙向互滑自動配對流程**：
   - 帳號 A 先對帳號 D 按「❤️ 喜歡」（`pending`）。
   - 帳號 D 在「🔥 滑卡」頁面看到「💓 對方喜歡了你」提示並右滑按「❤️ 喜歡」→ 立即彈出 **It's a Pawfect Match!** 視窗並可直接進入專屬聊天室。
4. **防止重複建立聊天室測試**：已配對成功的兩隻寵物不會再出現在滑卡名單；即使重複呼叫 `like_pet` RPC，也會回傳既有 `chat_id` 而不會建立第二個聊天室。
5. **即時聊天與 RLS 權限測試**：
   - 開啟雙視窗（一般視窗＋無痕視窗）分別登入已配對的帳號 A 與帳號 B，發送訊息確認雙向即時顯示且氣泡方向正確。
   - 登入未參與該聊天室的帳號 E，嘗試呼叫 `get_chat_messages` 或 `send_chat_message` 傳入 A-B 的 `chat_id`，確認遭權限檢查攔截拒絕。
6. **RWD 響應式測試**：使用瀏覽器 F12 切換手機尺寸（如 iPhone 14 Pro 393px），確認導覽列自動變為底部固定 App Tab、滑卡支援手指左右拖曳、聊天室支援「列表 ⇄ 對話」切換。
