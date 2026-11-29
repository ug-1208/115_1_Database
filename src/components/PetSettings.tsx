
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../supabaseClient";

type PetSettingsProps = {
  onBack: () => void;
};

type Gender = "M" | "F";
type Species = "DOG" | "CAT";

export function PetSettings({ onBack }: PetSettingsProps) {
  // 寵物識別資料
  const [petId, setPetId] = useState("");
  const [species, setSpecies] = useState<Species | null>(null);

  // PET 基本資料
  const [name, setName] = useState("");
  const [gender, setGender] = useState<Gender>("M");
  const [age, setAge] = useState("");
  const [profile, setProfile] = useState("");
  const [desexing, setDesexing] = useState("false");

  // DOG / CAT 品種
  const [breed, setBreed] = useState("");

  // 畫面狀態
  const [loading, setLoading] = useState(true);
  const [savingPet, setSavingPet] = useState(false);
  const [savingBreed, setSavingBreed] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // 進入頁面時，載入自己的寵物資料
  useEffect(() => {
    let cancelled = false;

    async function loadPet() {
      setLoading(true);

      try {
        const { data: userData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !userData.user) {
          throw new Error("請先登入");
        }

        // 讀取自己的 PET
        const { data: pet, error: petError } =
          await supabase
            .from("PET")
            .select(
              "Pet_id, Name, Gender, Age, Profile, Desexing"
            )
            .eq("User_id", userData.user.id)
            .single();

        if (petError) throw petError;

        // 判斷是否為 DOG
        const { data: dog, error: dogError } =
          await supabase
            .from("DOG")
            .select("Breed")
            .eq("Pet_id", pet.Pet_id)
            .maybeSingle();

        if (dogError) throw dogError;

        let petSpecies: Species;
        let petBreed: string;

        if (dog) {
          petSpecies = "DOG";
          petBreed = dog.Breed;
        } else {
          // 不是 DOG，就檢查 CAT
          const { data: cat, error: catError } =
            await supabase
              .from("CAT")
              .select("Breed")
              .eq("Pet_id", pet.Pet_id)
              .single();

          if (catError) throw catError;

          petSpecies = "CAT";
          petBreed = cat.Breed;
        }

        if (cancelled) return;

        // 將查詢結果放進表單
        setPetId(pet.Pet_id);
        setSpecies(petSpecies);
        setName(pet.Name);
        setGender(pet.Gender as Gender);
        setAge(
          pet.Age === null ? "" : String(pet.Age)
        );
        setProfile(pet.Profile ?? "");
        setDesexing(String(pet.Desexing));
        setBreed(petBreed);
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "無法載入寵物資料"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPet();

    return () => {
      cancelled = true;
    };
  }, []);

  // 儲存 PET 基本資料
  async function savePet(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setErrorMessage("");

    if (!petId || !name.trim()) {
      setErrorMessage("請填寫寵物名稱");
      return;
    }

    if (name.trim().length > 20) {
      setErrorMessage("寵物名稱最多 20 字");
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

    setSavingPet(true);

    try {
      const { data, error } = await supabase
        .from("PET")
        .update({
          Name: name.trim(),
          Gender: gender,
          Age: ageValue,
          Profile: profile.trim() || null,
          Desexing: desexing === "true",
        })
        .eq("Pet_id", petId)
        .select("Pet_id");

      if (error) throw error;

      if (data?.length !== 1) {
        throw new Error("沒有更新到寵物資料，請確認權限");
      }

      setMessage("寵物基本資料修改成功！");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "基本資料修改失敗"
      );
    } finally {
      setSavingPet(false);
    }
  }

  // 儲存 DOG 或 CAT 品種
  async function saveBreed(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setErrorMessage("");

    if (!petId || !species || !breed.trim()) {
      setErrorMessage("請填寫品種");
      return;
    }

    if (breed.trim().length > 10) {
      setErrorMessage("品種最多 10 字");
      return;
    }

    setSavingBreed(true);

    try {
      const { data, error } = await supabase
        .from(species)
        .update({
          Breed: breed.trim(),
        })
        .eq("Pet_id", petId)
        .select("Pet_id");

      if (error) throw error;

      if (data?.length !== 1) {
        throw new Error("沒有更新到品種資料，請確認權限");
      }

      setMessage("寵物品種修改成功！");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "品種修改失敗"
      );
    } finally {
      setSavingBreed(false);
    }
  }

  return (
    <main>
      <h2>編輯寵物個人檔案 🐾</h2>

      {loading ? (
        <p>正在載入寵物資料...</p>
      ) : petId ? (
        <>
          <p>
            寵物類型：
            {species === "DOG" ? "狗狗" : "貓咪"}
          </p>

          <h3>一、寵物基本資料</h3>

          <form onSubmit={savePet}>
            <div>
              <label htmlFor="editPetName">
                寵物名稱
              </label>
              <input
                id="editPetName"
                value={name}
                maxLength={20}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="editPetGender">
                性別
              </label>
              <select
                id="editPetGender"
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
              <label htmlFor="editPetAge">
                年齡
              </label>
              <input
                id="editPetAge"
                type="number"
                min="0"
                step="1"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="可以留空"
              />
            </div>

            <div>
              <label htmlFor="editPetDesexing">
                是否結紮
              </label>
              <select
                id="editPetDesexing"
                value={desexing}
                onChange={(e) =>
                  setDesexing(e.target.value)
                }
              >
                <option value="true">已結紮</option>
                <option value="false">未結紮</option>
              </select>
            </div>

            <div>
              <label htmlFor="editPetProfile">
                自我介紹
              </label>
              <textarea
                id="editPetProfile"
                rows={4}
                value={profile}
                onChange={(e) => setProfile(e.target.value)}
              />
            </div>

            <button type="submit" disabled={savingPet}>
              {savingPet
                ? "儲存中..."
                : "儲存基本資料"}
            </button>
          </form>

          <hr />

          <h3>二、寵物品種</h3>

          <form onSubmit={saveBreed}>
            <div>
              <label htmlFor="editPetBreed">
                {species === "DOG"
                  ? "狗狗品種"
                  : "貓咪品種"}
              </label>
              <input
                id="editPetBreed"
                value={breed}
                maxLength={10}
                onChange={(e) => setBreed(e.target.value)}
                required
              />
            </div>

            <button type="submit" disabled={savingBreed}>
              {savingBreed
                ? "儲存中..."
                : "儲存品種"}
            </button>
          </form>
        </>
      ) : null}

      {message && (
        <p style={{ color: "green" }}>{message}</p>
      )}

      {errorMessage && (
        <p style={{ color: "red" }}>
          {errorMessage}
        </p>
      )}

      <button type="button" onClick={onBack}>
        返回探索頁
      </button>
    </main>
  );
}
