import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import { Row } from "./SettingsRow";
import "./Onboarding.css";
import "./PetSettings.css";

import { REGIONS } from "../regions";

type Field = "birthDay" | "region" | null;

export function OwnerSettings() {
  const [email, setEmail] = useState("");
  const [birthDay, setBirthDay] = useState("");
  const [region, setRegion] = useState("");
  const [editing, setEditing] = useState<Field>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // 進入頁面時讀取自己的 USER 資料
  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      const { data: userData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !userData.user) {
        if (!cancelled) {
          setErrorMessage("請先登入");
          setLoading(false);
        }
        return;
      }

      if (!cancelled) setEmail(userData.user.email ?? "");

      const { data, error } = await supabase
        .from("USER")
        .select("Birth_day, Region")
        .eq("User_id", userData.user.id)
        .single();

      if (cancelled) return;

      if (error) {
        setErrorMessage(error.message);
      } else {
        setBirthDay(data.Birth_day);
        setRegion(data.Region);
      }

      setLoading(false);
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  function toggle(field: Exclude<Field, null>) {
    setEditing(editing === field ? null : field);
  }

  async function handleSave() {
    setMessage("");
    setErrorMessage("");

    if (!birthDay || !region) {
      setErrorMessage("請填寫生日與地區");
      return;
    }

    setSaving(true);

    try {
      const { data: userData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !userData.user) {
        throw new Error("請先登入");
      }

      // 只能更新 RLS 允許的資料列與欄位
      const { data, error } = await supabase
        .from("USER")
        .update({
          Birth_day: birthDay,
          Region: region,
        })
        .eq("User_id", userData.user.id)
        .select("User_id");

      if (error) throw error;

      if (data?.length !== 1) {
        throw new Error("沒有更新到資料，請確認帳號權限");
      }

      setEditing(null);
      setMessage("飼主資料已儲存！");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "儲存失敗"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      {loading ? (
        <p className="ps-note">正在載入個人資料...</p>
      ) : (
        <>
          <section className="ps-card">
            <div className="ps-top">
              <div className="ps-avatar">👤</div>
              <span className="ps-name">飼主</span>
            </div>

            <div className="ps-row">
              <div className="ps-row-label">登入帳號</div>
              <div className="ps-row-value">{email || "未知"}</div>
            </div>

            <Row
              label="生日"
              value={birthDay || "未填寫"}
              editing={editing === "birthDay"}
              onToggle={() => toggle("birthDay")}
            >
              <input
                className="ob-input"
                type="date"
                value={birthDay}
                max={new Date().toLocaleDateString("en-CA")}
                onChange={(e) => setBirthDay(e.target.value)}
              />
            </Row>

            <Row
              label="常住地"
              value={region || "未選擇"}
              editing={editing === "region"}
              onToggle={() => toggle("region")}
            >
              <div className="ob-chips">
                {REGIONS.map((r) => (
                  <button
                    type="button"
                    key={r}
                    className={`ob-chip ${region === r ? "active" : ""}`}
                    onClick={() => setRegion(r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </Row>
          </section>

          {message && <p className="ps-ok">{message}</p>}
          {errorMessage && <p className="ob-error">{errorMessage}</p>}

          <div className="ps-actions">
            <button
              type="button"
              className="ps-save"
              disabled={saving}
              onClick={handleSave}
            >
              {saving ? "儲存中..." : "儲存"}
            </button>
          </div>

          <div className="ps-actions">
            <button
              type="button"
              className="ps-logout"
              onClick={() => supabase.auth.signOut()}
            >
              登出
            </button>
          </div>
        </>
      )}
    </div>
  );
}
