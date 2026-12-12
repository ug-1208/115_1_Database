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
| A | 補齊設計文件、W9 學習單、協助準備測試案例、執行整合測試、彙整開發期間紀錄 |
| B | Supabase 建表與基本約束、測試資料、飼主／寵物資料、地區探索查詢、資料操作與相關 RLS |
| C | 本機前端、註冊／登入畫面、Supabase 串接與錯誤處理、撰寫 `CLAUDE.md` |
| D | 配對、聊天室、訊息查詢、資料操作、跨表函式與相關 RLS，以及與 C 確認登入身分的使用方式 |

## 目前開發進度

| 項目 | 狀態 |
|---|---|
| Supabase 資料庫建置與基本約束 | ✅ 已完成 |
| 飼主／寵物資料管理 | ✅ 已完成 |
| 寵物探索及條件篩選 | ✅ 已完成 |
| 基本資料 RLS 測試 | ✅ 已完成 |
| React 基礎前端與 Supabase 串接 | ✅ 初步完成 |
| 配對、聊天功能前端（含跨表 RPC、RLS 與全站 RWD） | ✅ 已完成 |
| UI 整合及系統測試 | 🚧 進行中 |
| 設計文件與學習單 | 🚧 持續整理 |

> 目前已完成的 React 功能可作為後續整合基礎，實際開發進度以各成員更新為準。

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
│   └── D_配對與聊天室開發紀錄.md
├── sql/
│   └── d_match_chat_rls_rpc.sql
└── src/
    ├── components/
    │   ├── Auth.tsx
    │   ├── OwnerProfile.tsx
    │   ├── OwnerSettings.tsx
    │   ├── PetProfile.tsx
    │   ├── PetSettings.tsx
    │   ├── ExplorePets.tsx
    │   ├── SwipeMatch.tsx
    │   ├── MatchCenter.tsx
    │   └── ChatCenter.tsx
    ├── App.tsx
    ├── App.css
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

- **B → C：** 飼主、寵物與探索功能已提供 React 元件及 Supabase API，可供前端整合。
- **B → D：** `ExplorePets.tsx` 可取得其他寵物的 `pet_id`，供配對功能使用。
- **C → D：** 配對與聊天功能應使用現有 Supabase Auth 登入身分。
- **D → 全組：** 配對、聊天室、訊息查詢跨表 RPC 與 RLS 腳本位於 `sql/d_match_chat_rls_rpc.sql`，開發細節與整合測試案例請見 `docs/D_配對與聊天室開發紀錄.md`。
- **A → 全組：** 協助整理功能測試結果與專案開發紀錄。

---

本文件供 Pawfect Match 團隊成員共同開發與整合使用。
