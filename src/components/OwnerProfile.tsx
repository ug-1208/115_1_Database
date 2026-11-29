
import { useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../supabaseClient";

type OwnerProfileProps = {
  onCreated: () => void;
};

export function OwnerProfile({ onCreated }: OwnerProfileProps) {
  const [birthDay, setBirthDay] = useState("");
  const [region, setRegion] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!birthDay || !region) {
      setErrorMessage("請填寫生日與地區");
      return;
    }

    setLoading(true);
    setErrorMessage("");

    const { error } = await supabase.rpc(
      "create_user_profile",
      {
        p_birth_day: birthDay,
        p_region: region,
      }
    );

    setLoading(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    // 建立成功，通知 App 切換頁面
    onCreated();
  }

  return (
    <div>
      <h2>建立飼主個人檔案</h2>

      <p>請先完成個人資料，再建立寵物檔案。</p>

      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="birthDay">出生日期</label>
          <input
            id="birthDay"
            type="date"
            value={birthDay}
            max={new Date().toLocaleDateString("en-CA")}
            onChange={(e) => setBirthDay(e.target.value)}
            required
          />
        </div>

        <div>
          <label htmlFor="region">居住地區</label>
          <select
            id="region"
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

        <button type="submit" disabled={loading}>
          {loading ? "儲存中..." : "建立個人檔案"}
        </button>
      </form>

      {errorMessage && (
        <p style={{ color: "red" }}>{errorMessage}</p>
      )}
    </div>
  );
}
