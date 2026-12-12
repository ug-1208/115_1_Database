import { useState } from "react";
import { PetSettings } from "./PetSettings";
import { OwnerSettings } from "./OwnerSettings";
import "./Onboarding.css";
import "./PetSettings.css";
import "./AccountPage.css";

// App 仍會傳入 onBack；導覽列已能切換頁面，這裡不需要返回鍵
type AccountPageProps = {
  onBack?: () => void;
};

type Tab = "pet" | "owner";

// 帳號資料：標題樣式與其他頁面一致，寵物資料與飼主資料用分頁切換
export function AccountPage(_props: AccountPageProps) {
  const [tab, setTab] = useState<Tab>("pet");

  return (
    <section className="ps-screen">
      <div className="section-header-row">
        <div>
          <h2>⚙️ 帳號資料</h2>
          <p className="subtitle">管理毛孩與飼主的個人資料</p>
        </div>
      </div>

      <div className="ac-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "pet"}
          className={`ac-tab ${tab === "pet" ? "active" : ""}`}
          onClick={() => setTab("pet")}
        >
          🐾 寵物資料
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "owner"}
          className={`ac-tab ${tab === "owner" ? "active" : ""}`}
          onClick={() => setTab("owner")}
        >
          👤 飼主資料
        </button>
      </div>

      {tab === "pet" ? <PetSettings /> : <OwnerSettings />}
    </section>
  );
}
