# 🐾 Pawfect Match

115-1 資料庫應用課程專題 — 寵物交友配對平台

## 專案技術

- **Frontend：** React + TypeScript + Vite
- **Backend / Database：** Supabase PostgreSQL
- **Authentication：** Supabase Auth
- **Version Control：** GitHub

## 成員分工

| 成員 | 主要負責工作 |
|---|---|
| 陳珮勻 | 整理需求分析與設計文件<br>彙整 ER Diagram 與 Relational Schema<br>規劃測試案例並執行整合測試<br>彙整開發紀錄與期末文件 |
| 曾柔綺 | 建立 React／Vite／TypeScript 前端<br>設計註冊與登入介面<br>整合 Supabase Auth 並管理登入狀態<br>串接資料庫功能與前端頁面<br>處理表單驗證與錯誤訊息 |
| 何翌暄 | 建立資料庫及資料表關聯與限制<br>建立測試資料與飼主、寵物管理功能<br>實作寵物探索與條件篩選功能<br>設計資料庫索引與存取權限<br>撰寫資料庫函式並進行功能測試 |
| 黃品恩 | 建立配對邀請與接受、拒絕功能<br>實作配對紀錄與聊天室管理<br>建立訊息發送與查看功能<br>設計配對及聊天相關資料庫函式<br>設定相關資料存取權限並進行測試 |

## 目前開發進度

| 項目 | 狀態 |
|---|---|
| 資料表、關聯與約束（文字長度、CHECK、Trigger） | ✅ 已完成 |
| 飼主／寵物資料管理（建檔 RPC、欄位層級 UPDATE 權限） | ✅ 已完成 |
| 資料庫索引與存取權限（RLS、最小權限） | ✅ 已完成 |
| React 前端、註冊／登入與 Supabase Auth 串接 | ✅ 已完成 |
| 寵物探索與條件篩選（滑卡配對） | ✅ 已完成 |
| 配對邀請、接受／拒絕、配對紀錄 | ✅ 已完成 |
| 聊天室管理與訊息發送／查看（含 Realtime） | ✅ 已完成 |
| UI 整合及系統測試 | 🚧 進行中 |
| 設計文件、ER Diagram 與期末文件 | 🚧 持續整理 |

> 實際開發進度以各成員更新為準。

## 開發環境

**1. Clone 專案**

```bash
git clone <repository-url>
cd <repository-folder>
```

**2. 安裝套件**

```bash
npm install
```

**3. 設定環境變數**

在專案根目錄建立 `.env.local`：

```env
VITE_SUPABASE_URL=YOUR_SUPABASE_URL
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLIC_KEY
```

Supabase 專案設定請向團隊確認，勿上傳私密金鑰。

**4. 啟動開發伺服器**

```bash
npm run dev
```

**5. 檢查正式建置**

```bash
npm run build
```

## 專案結構

```text
├── docs/
│   ├── D_配對與聊天室開發紀錄.md
│   └── SQL功能與前端配合說明.md
├── sql/                         # 建議依編號順序執行
│   ├── 01 文字長度.sql
│   ├── 02 CONSTRAINT_CHECK.sql
│   ├── 03 RPC.sql               # create_user_profile、create_pet
│   ├── 04 FUNCTION.sql
│   ├── 05 TRIGGER.sql
│   ├── 06 RLS_POLICY.sql
│   ├── 07 權限.sql
│   ├── 08 INDEX.sql
│   └── d_match_chat_rls_rpc.sql # 配對、聊天室、訊息的 RPC 與 RLS
└── src/
    ├── components/
    │   ├── Auth.tsx
    │   ├── Onboarding.tsx
    │   ├── AccountPage.tsx
    │   ├── OwnerProfile.tsx
    │   ├── OwnerSettings.tsx
    │   ├── PetProfile.tsx
    │   ├── PetSettings.tsx
    │   ├── SettingsRow.tsx
    │   ├── SwipeMatch.tsx
    │   ├── MatchCenter.tsx
    │   └── ChatCenter.tsx
    ├── App.tsx
    ├── App.css
    ├── main.tsx
    ├── regions.ts
    └── supabaseClient.ts
```

## 協作規範

1. 開始開發前先執行 `git pull`，取得最新版本。
2. 各成員建議使用自己的 Branch 開發，避免直接修改 `main`。
3. 新增功能請盡量建立獨立元件，避免覆蓋已完成的功能。
4. 修改 `App.tsx`、Supabase 資料表、RPC 或 RLS 前，請先和相關負責人確認。
5. 完成功能後執行 `npm run build`，並透過 Pull Request 合併。
6. 不要將 `.env`、`.env.local` 或 Supabase 私密金鑰上傳 GitHub。

## 功能整合注意事項

- **資料庫（何翌暄）→ 前端（曾柔綺）：** 飼主與寵物建檔請透過 `create_user_profile`、`create_pet` RPC；USER／PET／DOG／CAT 不開放前端直接 INSERT、DELETE，UPDATE 僅開放指定欄位。
- **前端（曾柔綺）→ 配對聊天（黃品恩）：** 配對與聊天功能統一使用 Supabase Auth 登入身分（`auth.uid()`）。
- **配對聊天（黃品恩）→ 全組：** 配對、聊天室、訊息查詢跨表 RPC 與 RLS 腳本位於 `sql/d_match_chat_rls_rpc.sql`，開發細節與整合測試案例請見 `docs/D_配對與聊天室開發紀錄.md`。
- **文件與測試（陳珮勻）：** 彙整功能測試結果與專案開發紀錄；SQL 功能與前端配合方式請見 `docs/SQL功能與前端配合說明.md`。

---

本文件供 Pawfect Match 團隊成員共同開發與整合使用。
