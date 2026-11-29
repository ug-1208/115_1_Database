
import { useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../supabaseClient";

type PetProfileProps = {
  onCreated: () => void;
};

type Species = "DOG" | "CAT";
type Gender = "M" | "F";

export function PetProfile({ onCreated }: PetProfileProps) {
  const [species, setSpecies] = useState<Species>("DOG");
  const [name, setName] = useState("");
  const [gender, setGender] = useState<Gender>("M");
  const [age, setAge] = useState("");
  const [breed, setBreed] = useState("");
  const [desexing, setDesexing] = useState("false");
  const [profile, setProfile] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    // 檢查必填欄位
    if (!name.trim() || !breed.trim()) {
      setErrorMessage("請填寫寵物名稱與品種");
      return;
    }

    if (
      name.trim().length > 20 ||
      breed.trim().length > 10
    ) {
      setErrorMessage("名稱最多 20 字，品種最多 10 字");
      return;
    }

    const ageValue = age === "" ? null : Number(age);

    if (
      ageValue !== null &&
      (!Number.isInteger(ageValue) || ageValue < 0)
    ) {
      setErrorMessage("年齡必須是 0 以上的整數");
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      const { error } = await supabase.rpc("create_pet", {
        p_species: species,
        p_name: name.trim(),
        p_gender: gender,
        p_age: ageValue,
        p_profile: profile.trim() || null,
        p_desexing: desexing === "true",
        p_breed: breed.trim(),
      });

      if (error) throw error;

      // 新增成功後，通知 App 切換到探索頁面
      onCreated();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "建立寵物資料時發生錯誤"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2>建立寵物檔案 🐾</h2>
      <p>請填寫你的寵物資料，完成後即可探索其他寵物。</p>

      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="species">物種</label>
          <select
            id="species"
            value={species}
            onChange={(e) =>
              setSpecies(e.target.value as Species)
            }
            required
          >
            <option value="DOG">狗狗</option>
            <option value="CAT">貓咪</option>
          </select>
        </div>

        <div>
          <label htmlFor="petName">寵物名稱</label>
          <input
            id="petName"
            type="text"
            value={name}
            maxLength={20}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div>
          <label htmlFor="gender">性別</label>
          <select
            id="gender"
            value={gender}
            onChange={(e) =>
              setGender(e.target.value as Gender)
            }
          >
            <option value="M">公</option>
            <option value="F">母</option>
          </select>
        </div>

        <div>
          <label htmlFor="age">年齡</label>
          <input
            id="age"
            type="number"
            min="0"
            step="1"
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder="例如：2（可以不填）"
          />
        </div>

        <div>
          <label htmlFor="breed">品種</label>
          <input
            id="breed"
            type="text"
            value={breed}
            maxLength={10}
            onChange={(e) => setBreed(e.target.value)}
            placeholder="例如：柴犬、米克斯"
            required
          />
        </div>

        <div>
          <label htmlFor="desexing">是否結紮</label>
          <select
            id="desexing"
            value={desexing}
            onChange={(e) => setDesexing(e.target.value)}
          >
            <option value="false">未結紮</option>
            <option value="true">已結紮</option>
          </select>
        </div>

        <div>
          <label htmlFor="profile">自我介紹</label>
          <textarea
            id="profile"
            rows={4}
            value={profile}
            onChange={(e) => setProfile(e.target.value)}
            placeholder="介紹一下你的寵物吧！"
          />
        </div>

        <button type="submit" disabled={loading}>
          {loading ? "建立中..." : "建立寵物檔案"}
        </button>
      </form>

      {errorMessage && (
        <p style={{ color: "red" }}>{errorMessage}</p>
      )}
    </div>
  );
}
