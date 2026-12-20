# SQL 功能總覽與前端配合方式

本文件整理 `sql/` 資料夾內每一支腳本的功能，並說明前端（`src/`）如何與它們配合運作。
配對、聊天室的細部規格另見 [D_配對與聊天室開發紀錄.md](D_配對與聊天室開發紀錄.md)，本文件著重在「整體分工」與「前後端對應關係」。

> 本文件依據 `sql/` 內的腳本與前端程式碼整理，不代表 Supabase 上的實際狀態。若某支腳本尚未執行，對應功能不會生效。

---

## 一、整體設計思路

前端使用 Supabase JS（`src/supabaseClient.ts`）直接連線資料庫，因此**安全與資料正確性不能只靠前端**。資料庫端用以下六層把關：

| 層級 | 檔案 | 作用 |
|---|---|---|
| 欄位型別／長度 | `01 文字長度.sql` | 用 `VARCHAR(n)`、`CHAR(1)` 限制長度 |
| CHECK／UNIQUE 約束 | `02 CONSTRAINT_CHECK.sql` | 限制欄位值的合法範圍 |
| RPC（建立資料） | `03 RPC.sql` | 建立飼主與寵物的唯一入口 |
| Trigger 函式與觸發器 | `04 FUNCTION.sql`、`05 TRIGGER.sql` | 自動維護配對、聊天室、物種分類的規則 |
| RLS 政策 | `06 RLS_POLICY.sql` | 限制「誰能讀、誰能改哪一列」 |
| 欄位／表權限 | `07 權限.sql` | 限制「能對哪些欄位做哪些操作」 |
| 效能 | `08 INDEX.sql` | 建立查詢用索引 |

配對、聊天的跨表查詢與寫入則集中在 `d_match_chat_rls_rpc.sql`。

### 前端的呼叫方式
前端只有三種方式碰到資料庫：

1. **`supabase.rpc("函式名")`**：呼叫 `SECURITY DEFINER` 函式，用於「建立資料」與「跨表查詢」。
2. **`supabase.from("表").select()`**：直接查詢，受 RLS 限制，只能讀到自己的資料。
3. **`supabase.from("表").update()`**：直接修改，受 RLS 與欄位權限限制，只能改自己的指定欄位。

**前端沒有任何直接 `INSERT` 或 `DELETE` 的操作**，這與 `07 權限.sql` 撤銷 `INSERT`、`DELETE` 的設計一致。

---

## 二、建議執行順序

```
01 文字長度 → 02 CONSTRAINT_CHECK → 03 RPC → 04 FUNCTION → 05 TRIGGER
→ 06 RLS_POLICY → 07 權限 → 08 INDEX → d_match_chat_rls_rpc
```

- `05` 依賴 `04` 的函式，必須在其後。
- `d_match_chat_rls_rpc.sql` 放最後，因為它會用到前面建立的資料表與 Trigger。
- `02` 最後新增的長度 CHECK 若遇到既有超長資料會失敗，需先清理資料。

---

## 三、各檔案功能與前端配合

### 1. `01 文字長度.sql`：欄位長度

| 資料表.欄位 | 型別 | 前端對應 |
|---|---|---|
| `USER.Email` | `VARCHAR(100)` | 來自 Supabase Auth，由 `create_user_profile` 取得，前端不輸入 |
| `USER.Region` | `VARCHAR(50)` | 前端用 `regions.ts` 的下拉選單，不會超長 |
| `PET.Name` | `VARCHAR(20)` | `Onboarding`、`PetSettings` 的輸入框 `maxLength={20}`，並用 `trim()` 後檢查 |
| `PET.Gender` | `CHAR(1)` | 前端以 `"M"` / `"F"` 按鈕選擇 |
| `DOG.Breed`、`CAT.Breed` | `VARCHAR(10)` | 前端選單加「其他」自填，輸入框 `maxLength={10}` |

### 2. `02 CONSTRAINT_CHECK.sql`：資料約束

| 約束 | 內容 | 前端對應 |
|---|---|---|
| `Check_User_Region_Not_Blank` | 地區不可為空白 | 地區為必選，未選不能送出 |
| `Check_Pet_Name_Not_Blank` | 寵物名字不可為空白 | 前端 `name.trim()` 為空時擋下 |
| `Check_Age` | 年齡 ≥ 0 | 前端驗證「0 以上的整數」，`<input type="number" min="0">` |
| `Check_Gender` | 性別只能 M / F | 前端只有兩個按鈕 |
| `Check_Dog_Breed_Not_Blank`、`Check_Cat_Breed_Not_Blank` | 品種不可為空白 | 前端驗證「請選擇品種／請輸入品種」 |
| `Unique_Match` | 同一組 Sender／Receiver／時間不可重複 | 由 `like_pet` 處理重複情形，前端不直接寫入 MATCH |
| `No_Self_Match` | 不可自己配對自己 | `like_pet` 也會先檢查，前端候選清單本來就不含自己 |
| `Check_Status` | 配對狀態只有 `pending` / `accepted` / `rejected` | 前端只會傳 `accepted` / `rejected` 給 `respond_to_match` |
| `Message_Sender_Participant` | 訊息的發送者必須是該聊天室的參與者（外鍵） | 前端只透過 `send_chat_message` 發訊息 |
| `Check_Pet_Profile_Length` | 自我介紹 ≤ 150 字 | `MAX_BIO = 150`，textarea 設 `maxLength` |
| `Check_Message_Content_Length` | 聊天訊息 ≤ 1000 字 | 聊天輸入框 `maxLength={1000}`，RPC 也檢查 |

### 3. `03 RPC.sql`：建立飼主與寵物

這是新使用者註冊後的**唯一建資料入口**。兩個函式都是 `SECURITY DEFINER`，只授權給 `authenticated`。

| 函式 | 驗證內容 | 前端呼叫位置 |
|---|---|---|
| `create_user_profile(p_birth_day, p_region)` | 需登入、生日不可為未來、地區非空且 ≤ 50 字、Email 直接從 `auth.users` 取（前端不能偽造）、不可重複建立 | `Onboarding.tsx` |
| `create_pet(p_species, p_name, p_gender, p_age, p_profile, p_desexing, p_breed)` | 需已有 USER、物種為 DOG/CAT、名字/性別/年齡/品種合法、**一個飼主只能有一隻寵物**；同時寫入 `PET` 與 `DOG` 或 `CAT` | `Onboarding.tsx` |

**前端流程**（見 `App.tsx` 的 `checkProfile`）：

```
登入成功
 ├─ USER 查不到 → 進入 Onboarding（飼主 + 寵物）→ create_user_profile → create_pet
 ├─ USER 有、PET 沒有 → 進入 PetProfile → Onboarding（只填寵物）→ create_pet
 └─ 兩者都有 → 進入滑卡配對頁，並呼叫 get_my_pet_summary 更新導覽列
```

### 4. `04 FUNCTION.sql` 與 `05 TRIGGER.sql`：自動規則

Trigger 在資料庫內自動執行，前端不需要（也無法）呼叫。

#### 配對相關（`MATCH`）
| 觸發器 | 時機 | 功能 |
|---|---|---|
| `Check_Match_Species` | 新增／更新前 | 雙方必須同物種（狗配狗、貓配貓） |
| `Check_Match_Status_Transition` | 更新 `Status` 前 | 只有 `pending` 能改成 `accepted` 或 `rejected`，已決定的不能再改 |
| `Check_Match_Pets_Immutable` | 更新雙方寵物欄位前 | 配對建立後不可更換 Sender／Receiver |
| `Create_Chat_On_Accept` | 更新 `Status` 後 | 狀態變成 `accepted` 時，自動建立一筆 `CHAT` |

#### 聊天室相關（`CHAT`、`PARTICIPATE`）
| 觸發器 | 功能 |
|---|---|
| `Check_Chat_Status` | 建立聊天室前確認對應的配對是 `accepted` |
| `Create_Participants` | 聊天室建立後，自動把配對雙方寫入 `PARTICIPATE` |

#### 物種分類相關（`PET` 與 `DOG`/`CAT`）
| 觸發器 | 功能 |
|---|---|
| `Check_Dog_Disjoint`、`Check_Cat_Disjoint` | 一隻寵物不可同時是 DOG 與 CAT |
| `Check_Pet_Total_Insert`、`Check_Dog_Total`、`Check_Cat_Total` | 每隻 PET 必須至少屬於 DOG 或 CAT；用 `DEFERRABLE INITIALLY DEFERRED`，在交易結束時才檢查，所以 `create_pet` 能先寫 PET 再寫 DOG/CAT |

#### 使用者
| 觸發器 | 功能 |
|---|---|
| `Check_User_Birth_Day` | 新增或修改生日時，禁止未來日期 |

**前端配合：**
- 生日欄位 `<input type="date" max=今天>`，是第一道防線；Trigger 是最後防線。
- 配對成功後，前端不用主動建立聊天室，只要 `like_pet` 或 `respond_to_match` 回傳 `chat_id`，即可導向聊天頁。

### 5. `06 RLS_POLICY.sql`：誰能讀、誰能改哪一列

| 表 | 查詢 | 修改 |
|---|---|---|
| `USER` | 只能讀自己（`User_id = auth.uid()`） | 只能改自己 |
| `PET` | 只能讀自己的寵物 | 只能改自己的寵物 |
| `DOG`、`CAT` | 只能讀自己寵物對應的列 | 只能改自己寵物對應的列 |

**前端配合：** 個人設定頁（`OwnerSettings`、`PetSettings`、`PetProfile`、`App.tsx` 的 `checkProfile`）直接用 `.from(...).select()` 或 `.update()` 即可，RLS 自動過濾成「自己的資料」。
想看**別人**的寵物資料（滑卡、聊天對象），RLS 會擋，所以要走第 7 點的 RPC。

### 6. `07 權限.sql`：欄位與操作權限

RLS 管「哪一列」，這支管「哪些欄位／哪些操作」。

| 操作 | 設定 | 結果 |
|---|---|---|
| `TRUNCATE`、`TRIGGER`、`REFERENCES` | 對 `anon`、`authenticated` 撤銷 | 一般使用者無法清空表、建立 Trigger 或外鍵 |
| `INSERT`、`DELETE`（USER/PET/DOG/CAT） | 撤銷 | 新增只能走 `create_user_profile`、`create_pet` |
| `SELECT`（USER/PET/DOG/CAT） | 對 `anon` 撤銷 | 未登入者看不到資料 |
| `UPDATE`（USER） | 只開放 `Birth_day`、`Region` | 前端無法改 `Email`、`User_id` |
| `UPDATE`（PET） | 只開放 `Name`、`Gender`、`Age`、`Profile`、`Desexing` | 前端無法改 `User_id`、`Pet_id` |
| `UPDATE`（DOG/CAT） | 只開放 `Breed` | 無法更換 `Pet_id` |

**前端配合：** `OwnerSettings` 只送出 `Birth_day`、`Region`；`PetSettings` 只送出上述五個欄位與 `Breed`，與欄位權限完全吻合。若前端新增可編輯欄位，需同步在這支腳本 `GRANT UPDATE (...)`，否則會被拒絕。

### 7. `d_match_chat_rls_rpc.sql`：配對與聊天（RPC + RLS）

#### RLS
| 表 | 政策 | 說明 |
|---|---|---|
| `MATCH` | `Match_Select_Own` | 只能讀自己寵物參與的配對 |
| `CHAT`、`PARTICIPATE` | `*_Select_Participant` | 只能讀自己參與的聊天室，使用 `is_chat_participant()` 避免 RLS 遞迴 |
| `MESSAGE` | `Message_Select_Participant`、`Message_Insert_Participant` | 只能讀／寫自己所在聊天室的訊息，且發送者必須是自己的寵物 |

#### RPC 與前端對應
| 函式 | 前端呼叫位置 | 用途 |
|---|---|---|
| `get_my_pet_summary()` | `App.tsx` | 導覽列顯示自己的寵物名稱，以及「待確認邀請數」「聊天室數」紅點 |
| `get_swipe_candidates(p_gender, p_region, p_desexing, p_breed, p_include_rejected)` | `SwipeMatch.tsx` | 取得滑卡候選：同物種、排除已配對與已送出者，支援篩選 |
| `like_pet(p_target_pet_id)` | `SwipeMatch.tsx` | 右滑喜歡。回傳 `result_status`：`pending`、`already_pending`、`matched`、`already_matched` |
| `respond_to_match(p_match_id, p_decision)` | `MatchCenter.tsx` | 對方接受或婉拒。回傳 `accepted`、`rejected`、`already_matched` |
| `get_my_matches()` | `MatchCenter.tsx` | 配對通知頁，區分 `incoming`（誰喜歡我）與 `outgoing`（我送出的） |
| `get_my_chats()` | `ChatCenter.tsx` | 聊天室列表與最新訊息預覽 |
| `get_chat_messages(p_chat_id)` | `ChatCenter.tsx` | 取得歷史訊息，附 `is_mine` 標記 |
| `send_chat_message(p_chat_id, p_content)` | `ChatCenter.tsx` | 發送訊息：檢查參與者、非空白、≤ 1000 字 |

#### 為什麼配對一定要走 RPC
`PET`、`DOG`、`CAT` 的 RLS 只讓使用者讀自己的資料，前端直接查別人的寵物會查不到；直接寫 `MATCH` 也能跳過「對方同意」等商業邏輯。因此跨表讀寫封裝成 `SECURITY DEFINER` 函式，函式內部用 `auth.uid()` 驗證身分，並撤銷 `anon` 的執行權。

#### Realtime
此腳本會把 `MESSAGE` 加入 `supabase_realtime`，`ChatCenter.tsx` 訂閱 `postgres_changes` 即時收新訊息，同時有 3.5 秒的定時重新讀取作為備援。

### 8. `08 INDEX.sql`：索引

| 索引 | 用途 |
|---|---|
| `idx_user_region` | 加速依地區篩選（滑卡的縣市篩選） |
| `idx_pet_gender_desexing` | 加速依性別與結紮狀態篩選 |

前端不需配合，屬於純效能優化。

---

## 四、完整流程範例

### 註冊到開始滑卡
1. `Auth.tsx` 以 Supabase Auth 註冊／登入。
2. `App.tsx` 查詢 `USER`、`PET`（RLS 只讓看自己的），決定進哪一頁。
3. `Onboarding.tsx` 呼叫 `create_user_profile`，再呼叫 `create_pet`。
4. 進入滑卡頁，`get_my_pet_summary` 更新導覽列。

### 配對成功到聊天
1. A 在 `SwipeMatch` 右滑 B：`like_pet` 新增一筆 `pending`。
2. B 在 `MatchCenter` 看到邀請，按接受：`respond_to_match` 把 `Status` 改成 `accepted`。
3. Trigger `Create_Chat_On_Accept` 自動建立 `CHAT`，`Create_Participants` 自動寫入雙方。
4. 前端收到 `chat_id`，導向 `ChatCenter`。
5. 雙方用 `send_chat_message` 發訊，Realtime 即時推播。

> 若 B 先前已經喜歡過 A，A 右滑時 `like_pet` 會直接回傳 `matched`，不需要等對方再確認一次。

---

## 五、前後端同步對照表（修改時請兩邊一起改）

| 項目 | 前端位置 | 資料庫位置 |
|---|---|---|
| 寵物名字上限 20 | `Onboarding.tsx`、`PetSettings.tsx` | `01`（`VARCHAR(20)`）、`03`（`create_pet`） |
| 品種上限 10 | 同上 | `01`（`VARCHAR(10)`）、`03` |
| 自我介紹上限 150 | `MAX_BIO` | `02`（`Check_Pet_Profile_Length`） |
| 聊天訊息上限 1000 | `ChatCenter.tsx` | `02`（`Check_Message_Content_Length`）、`send_chat_message` |
| 性別 M / F | `Onboarding.tsx`、`PetSettings.tsx` | `02`（`Check_Gender`） |
| 年齡 ≥ 0 | 同上 | `02`（`Check_Age`） |
| 可編輯欄位 | `OwnerSettings.tsx`、`PetSettings.tsx` | `07`（`GRANT UPDATE (...)`） |
| 地區清單 | `src/regions.ts` | **無對應限制**（資料庫只擋空白與 50 字） |
| 品種清單 | `Onboarding.tsx`（`DOG_BREEDS`、`CAT_BREEDS`） | **無對應限制**（允許自填） |

地區與品種清單刻意不在資料庫限制，方便日後新增其他語言或國家的城市、其他品種。

---

## 六、已知限制

- `MESSAGE` 的 RLS 允許參與者直接 `INSERT`，這條路徑只檢查「非空白」，上限靠 `Check_Message_Content_Length` 把關；一般流程仍應走 `send_chat_message`。
- `PET.Name`、`Breed` 在資料庫端不會自動 `trim()`，繞過前端直接寫入時可能帶頭尾空白，不影響功能。
- 年齡沒有上限，前後端皆只擋負數。
- 資料表本體的建立語法（`CREATE TABLE`）不在 `sql/` 內，欄位與主鍵、外鍵細節需參考 Supabase 實際結構。
