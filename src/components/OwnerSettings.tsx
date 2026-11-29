
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../supabaseClient";

type OwnerSettingsProps = {
  onBack: () => void;
};

export function OwnerSettings({ onBack }: OwnerSettingsProps) {
  const [birthDay, setBirthDay] = useState("");
  const [region, setRegion] = useState("");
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

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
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

      setMessage("飼主資料修改成功！");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "修改失敗"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main>
      <h2>編輯飼主個人資料</h2>

      {loading ? (
        <p>正在載入個人資料...</p>
      ) : (
        <form onSubmit={handleSubmit}>
          <div>
            <label htmlFor="editBirthDay">出生日期</label>
            <input
              id="editBirthDay"
              type="date"
              value={birthDay}
              onChange={(e) => setBirthDay(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="editRegion">居住地區</label>
            <select
              id="editRegion"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              required
            >
              <option value="">請選擇地區</option>
              <option value="台北市">台北市</option>
              <option value="新北市">新北市</option>
              <option value="桃園市">桃園市</option>
              <option value="台中市">台中市</option>
              <option value="台南市">台南市</option>
              <option value="高雄市">高雄市</option>
            </select>
          </div>

          <button type="submit" disabled={saving}>
            {saving ? "儲存中..." : "儲存修改"}
          </button>
        </form>
      )}

      {message && <p style={{ color: "green" }}>{message}</p>}
      {errorMessage && (
        <p style={{ color: "red" }}>{errorMessage}</p>
      )}

      <button type="button" onClick={onBack}>
        返回探索頁
      </button>
    </main>
  );
}
