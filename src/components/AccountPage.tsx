import { useState } from "react";
import { PetSettings } from "./PetSettings";
import { OwnerSettings } from "./OwnerSettings";
import "./Onboarding.css";
import "./PetSettings.css";
import "./AccountPage.css";

type AccountPageProps = {
  onBack: () => void;
};

type Tab = "pet" | "owner";

// 帳號資料：標題列共用，寵物資料與飼主資料用分頁切換，版面一致
export function AccountPage({ onBack }: AccountPageProps) {
  const [tab, setTab] = useState<Tab>("pet");

  return (
    <main className="ps-screen">
      <header className="ps-header">
        <button
          type="button"
          className="ps-back"
          aria-label="返回"
          onClick={onBack}
        >
          ‹
        </button>
        <span>帳號資料</span>
      </header>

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
    </main>
  );
}
