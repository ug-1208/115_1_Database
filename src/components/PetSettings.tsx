import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import {
  CAT_BREEDS,
  DOG_BREEDS,
  OTHER,
  PERSONALITIES,
} from "./Onboarding";
import { Row } from "./SettingsRow";
import "./Onboarding.css";
import "./PetSettings.css";

type Gender = "M" | "F";
type Species = "DOG" | "CAT";
type Field =
  | "name"
  | "breed"
  | "gender"
  | "age"
  | "desexing"
  | "traits"
  | null;

const MAX_BIO = 150;

// 建檔時個性標籤會寫成「個性：A、B」放在 Profile 第一行
function parseProfile(profile: string | null) {
  if (!profile) return { traits: [] as string[], bio: "" };
  const lines = profile.split("\n");
  if (lines[0].startsWith("個性：")) {
    return {
      traits: lines[0].slice(3).split("、").filter(Boolean),
      bio: lines.slice(1).join("\n").trim(),
    };
  }
  return { traits: [] as string[], bio: profile.trim() };
}

export function PetSettings() {
  // 寵物識別資料
  const [petId, setPetId] = useState("");
  const [species, setSpecies] = useState<Species | null>(null);

  // PET 基本資料
  const [name, setName] = useState("");
  const [gender, setGender] = useState<Gender>("M");
  const [age, setAge] = useState("");
  const [desexing, setDesexing] = useState(false);
  const [traits, setTraits] = useState<string[]>([]);
  const [bio, setBio] = useState("");

  // DOG / CAT 品種
  const [originalBreed, setOriginalBreed] = useState("");
  const [breedChoice, setBreedChoice] = useState("");
  const [customBreed, setCustomBreed] = useState("");

  // 畫面狀態
  const [editing, setEditing] = useState<Field>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const breed = breedChoice === OTHER ? customBreed.trim() : breedChoice;
  const breedList = species === "CAT" ? CAT_BREEDS : DOG_BREEDS;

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
        const { data: pet, error: petError } = await supabase
          .from("PET")
          .select("Pet_id, Name, Gender, Age, Profile, Desexing")
          .eq("User_id", userData.user.id)
          .single();

        if (petError) throw petError;

        // 判斷是否為 DOG
        const { data: dog, error: dogError } = await supabase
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
          const { data: cat, error: catError } = await supabase
            .from("CAT")
            .select("Breed")
            .eq("Pet_id", pet.Pet_id)
            .single();

          if (catError) throw catError;

          petSpecies = "CAT";
          petBreed = cat.Breed;
        }

        if (cancelled) return;

        const parsed = parseProfile(pet.Profile);
        const list = petSpecies === "CAT" ? CAT_BREEDS : DOG_BREEDS;

        setPetId(pet.Pet_id);
        setSpecies(petSpecies);
        setName(pet.Name);
        setGender(pet.Gender as Gender);
        setAge(pet.Age === null ? "" : String(pet.Age));
        setDesexing(Boolean(pet.Desexing));
        setTraits(parsed.traits);
        setBio(parsed.bio);
        setOriginalBreed(petBreed);
        if (list.includes(petBreed)) {
          setBreedChoice(petBreed);
        } else {
          setBreedChoice(OTHER);
          setCustomBreed(petBreed);
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error ? error.message : "無法載入寵物資料"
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

  function toggle(field: Exclude<Field, null>) {
    setEditing(editing === field ? null : field);
  }

  function toggleTrait(t: string) {
    setTraits((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
    );
  }

  // 一次儲存 PET 與品種
  async function handleSave() {
    setMessage("");
    setErrorMessage("");

    if (!petId || !species) return;

    if (!name.trim()) {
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

    if (!breed) {
      setErrorMessage("請選擇品種");
      return;
    }
    if (breed.length > 10) {
      setErrorMessage("品種最多 10 字");
      return;
    }

    const parts = [
      traits.length ? `個性：${traits.join("、")}` : "",
      bio.trim(),
    ].filter(Boolean);

    setSaving(true);

    try {
      const { data, error } = await supabase
        .from("PET")
        .update({
          Name: name.trim(),
          Gender: gender,
          Age: ageValue,
          Profile: parts.length ? parts.join("\n") : null,
          Desexing: desexing,
        })
        .eq("Pet_id", petId)
        .select("Pet_id");

      if (error) throw error;

      if (data?.length !== 1) {
        throw new Error("沒有更新到寵物資料，請確認權限");
      }

      if (breed !== originalBreed) {
        const { data: breedData, error: breedError } = await supabase
          .from(species)
          .update({ Breed: breed })
          .eq("Pet_id", petId)
          .select("Pet_id");

        if (breedError) throw breedError;

        if (breedData?.length !== 1) {
          throw new Error("沒有更新到品種資料，請確認權限");
        }
        setOriginalBreed(breed);
      }

      setEditing(null);
      setMessage("寵物資料已儲存！");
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
        <p className="ps-note">正在載入寵物資料...</p>
      ) : petId ? (
        <>
          <section className="ps-card">
            <div className="ps-top">
              <div className="ps-avatar">
                {species === "CAT" ? "🐱" : "🐶"}
              </div>
              {editing === "name" ? (
                <input
                  className="ob-input ps-name-input"
                  value={name}
                  maxLength={20}
                  autoFocus
                  onChange={(e) => setName(e.target.value)}
                />
              ) : (
                <span className="ps-name">{name || "未命名"}</span>
              )}
              <button
                type="button"
                className="ps-pencil"
                aria-label="編輯名字"
                onClick={() => toggle("name")}
              >
                {editing === "name" ? "✓" : "✎"}
              </button>
            </div>

            <Row
              label="品種"
              value={breed || originalBreed}
              editing={editing === "breed"}
              onToggle={() => toggle("breed")}
            >
              <div className="ob-chips">
                {[...breedList, OTHER].map((b) => (
                  <button
                    type="button"
                    key={b}
                    className={`ob-chip ${breedChoice === b ? "active" : ""}`}
                    onClick={() => setBreedChoice(b)}
                  >
                    {b}
                  </button>
                ))}
              </div>
              {breedChoice === OTHER && (
                <input
                  className="ob-input"
                  value={customBreed}
                  maxLength={10}
                  placeholder="請輸入品種"
                  onChange={(e) => setCustomBreed(e.target.value)}
                />
              )}
            </Row>

            <Row
              label="性別"
              value={gender === "M" ? "男生" : "女生"}
              editing={editing === "gender"}
              onToggle={() => toggle("gender")}
            >
              <div className="ob-choice-row">
                <button
                  type="button"
                  className={`ob-choice small ${gender === "M" ? "active" : ""}`}
                  onClick={() => setGender("M")}
                >
                  ♂ 男生
                </button>
                <button
                  type="button"
                  className={`ob-choice small ${gender === "F" ? "active" : ""}`}
                  onClick={() => setGender("F")}
                >
                  ♀ 女生
                </button>
              </div>
            </Row>

            <Row
              label="年齡"
              value={age === "" ? "未填寫" : `${age} 歲`}
              editing={editing === "age"}
              onToggle={() => toggle("age")}
            >
              <input
                className="ob-input"
                type="number"
                min="0"
                step="1"
                value={age}
                placeholder="可以留空"
                onChange={(e) => setAge(e.target.value)}
              />
            </Row>

            <Row
              label="結紮狀況"
              value={desexing ? "已結紮" : "未結紮"}
              editing={editing === "desexing"}
              onToggle={() => toggle("desexing")}
            >
              <div className="ob-choice-row">
                <button
                  type="button"
                  className={`ob-choice small ${desexing ? "active" : ""}`}
                  onClick={() => setDesexing(true)}
                >
                  已結紮
                </button>
                <button
                  type="button"
                  className={`ob-choice small ${!desexing ? "active" : ""}`}
                  onClick={() => setDesexing(false)}
                >
                  未結紮
                </button>
              </div>
            </Row>

            <Row
              label="個性"
              value={traits.length ? traits.join("、") : "未選擇"}
              editing={editing === "traits"}
              onToggle={() => toggle("traits")}
            >
              <div className="ob-chips">
                {PERSONALITIES.map((t) => (
                  <button
                    type="button"
                    key={t}
                    className={`ob-chip ${traits.includes(t) ? "active" : ""}`}
                    onClick={() => toggleTrait(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </Row>
          </section>

          <section className="ps-card">
            <div className="ps-row-label">寵物介紹</div>
            <div className="ob-bio-wrap">
              <textarea
                className="ob-textarea ps-bio"
                rows={4}
                maxLength={MAX_BIO}
                value={bio}
                placeholder="介紹一下你的毛孩吧！"
                onChange={(e) => setBio(e.target.value)}
              />
              <span className="ob-counter">
                {bio.length}/{MAX_BIO}
              </span>
            </div>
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
        </>
      ) : (
        errorMessage && <p className="ob-error">{errorMessage}</p>
      )}
    </div>
  );
}
