import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { supabase } from "../supabaseClient";
import "./Onboarding.css";

type Species = "DOG" | "CAT";
type Gender = "M" | "F";

type OnboardingProps = {
  // 是否還需要建立飼主資料（USER）；已建立者只填寵物資料
  includeOwner: boolean;
  onDone: () => void;
};

type StepId =
  | "species"
  | "name"
  | "details"
  | "breed"
  | "about"
  | "location";

const REGIONS = [
  "台北市",
  "新北市",
  "桃園市",
  "台中市",
  "台南市",
  "高雄市",
];

export const DOG_BREEDS = [
  "米克斯", "柴犬", "黃金獵犬", "拉布拉多", "貴賓", "博美",
  "臘腸", "柯基", "吉娃娃", "馬爾濟斯", "法鬥", "哈士奇",
];
export const CAT_BREEDS = [
  "米克斯", "美短", "英短", "布偶", "曼赤肯", "波斯",
  "緬因", "暹羅", "孟加拉", "俄羅斯藍",
];
export const OTHER = "其他";

export const PERSONALITIES = [
  "活潑好動",
  "黏人",
  "溫馴",
  "怕生",
  "愛撒嬌",
  "社交達人",
  "愛吃鬼",
  "愛玩球",
  "安靜",
  "調皮搗蛋",
];

const MAX_PHOTOS = 5;
const MAX_BIO = 150;

type Photo = { id: string; url: string };

export function Onboarding({ includeOwner, onDone }: OnboardingProps) {
  const steps: StepId[] = includeOwner
    ? ["species", "name", "details", "breed", "about", "location"]
    : ["species", "name", "details", "breed", "about"];
  const [stepIndex, setStepIndex] = useState(0);

  // 寵物
  const [species, setSpecies] = useState<Species>("DOG");
  const [name, setName] = useState("");
  const [gender, setGender] = useState<Gender>("M");
  const [age, setAge] = useState("");
  const [desexing, setDesexing] = useState(false);
  const [breedChoice, setBreedChoice] = useState("");
  const [customBreed, setCustomBreed] = useState("");
  const [personalities, setPersonalities] = useState<string[]>([]);
  const [bio, setBio] = useState("");
  // 照片目前只在本機預覽，資料庫尚無照片欄位／Storage
  const [photos, setPhotos] = useState<Photo[]>([]);

  // 飼主（最後一步才填）
  const [birthDay, setBirthDay] = useState("");
  const [region, setRegion] = useState("");

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const photosRef = useRef<Photo[]>([]);
  photosRef.current = photos;
  useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, []);

  const step = steps[stepIndex];
  const canGoBack = stepIndex > 0;
  const isLast = stepIndex === steps.length - 1;
  const progress = ((stepIndex + 1) / steps.length) * 100;
  const petName = name.trim() || "your pet";
  const breed = breedChoice === OTHER ? customBreed.trim() : breedChoice;
  const breedList = species === "DOG" ? DOG_BREEDS : CAT_BREEDS;

  function validate(): string {
    switch (step) {
      case "name":
        if (!name.trim()) return "請填寫寵物名字";
        if (name.trim().length > 20) return "名字最多 20 字";
        return "";
      case "details":
        if (age !== "") {
          const n = Number(age);
          if (!Number.isInteger(n) || n < 0)
            return "年齡必須是 0 以上的整數";
        }
        return "";
      case "breed":
        if (!breedChoice) return "請選擇品種";
        if (!breed) return "請輸入品種";
        if (breed.length > 10) return "品種最多 10 字";
        return "";
      case "location":
        if (!region) return "請選擇常住地";
        if (!birthDay) return "請選擇飼主生日";
        return "";
      default:
        return "";
    }
  }

  async function createOwner() {
    // 若上次建立到一半（飼主已建、寵物失敗），不重複建立
    const { data: userData } = await supabase.auth.getUser();
    if (userData.user) {
      const { data: existing } = await supabase
        .from("USER")
        .select("User_id")
        .eq("User_id", userData.user.id)
        .maybeSingle();
      if (existing) return;
    }

    const { error } = await supabase.rpc("create_user_profile", {
      p_birth_day: birthDay,
      p_region: region,
    });
    if (error) throw error;
  }

  async function createPet() {
    // 資料庫只有 Profile 一個文字欄位，個性標籤併入自我介紹
    const parts = [
      personalities.length ? `個性：${personalities.join("、")}` : "",
      bio.trim(),
    ].filter(Boolean);

    const { error } = await supabase.rpc("create_pet", {
      p_species: species,
      p_name: name.trim(),
      p_gender: gender,
      p_age: age === "" ? null : Number(age),
      p_profile: parts.length ? parts.join("\n") : null,
      p_desexing: desexing,
      p_breed: breed,
    });
    if (error) throw error;
  }

  async function handleNext() {
    const problem = validate();
    if (problem) {
      setErrorMessage(problem);
      return;
    }
    setErrorMessage("");

    if (isLast) {
      setSaving(true);
      try {
        if (includeOwner) await createOwner();
        await createPet();
      } catch (e) {
        setErrorMessage(
          e instanceof Error ? e.message : "儲存失敗，請稍後再試"
        );
        setSaving(false);
        return;
      }
      setSaving(false);
      onDone();
      return;
    }
    setStepIndex(stepIndex + 1);
  }

  function handleBack() {
    setErrorMessage("");
    if (canGoBack) setStepIndex(stepIndex - 1);
  }

  function chooseSpecies(next: Species) {
    setSpecies(next);
    setBreedChoice("");
    setCustomBreed("");
  }

  function toggleTrait(trait: string) {
    setPersonalities((prev) =>
      prev.includes(trait)
        ? prev.filter((t) => t !== trait)
        : [...prev, trait]
    );
  }

  function handlePhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const room = MAX_PHOTOS - photos.length;
    const added = files
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, room)
      .map((f) => ({
        id: `${f.name}-${f.lastModified}-${Math.random()}`,
        url: URL.createObjectURL(f),
      }));
    setPhotos([...photos, ...added]);
  }

  function removePhoto(id: string) {
    const target = photos.find((p) => p.id === id);
    if (target) URL.revokeObjectURL(target.url);
    setPhotos(photos.filter((p) => p.id !== id));
  }

  function renderStep() {
    switch (step) {
      case "species":
        return (
          <>
            <h2 className="ob-title">你的毛孩是？</h2>
            <p className="ob-hint">先來建立毛孩的檔案吧！</p>
            <div className="ob-choice-row">
              <button
                type="button"
                className={`ob-choice ${species === "DOG" ? "active" : ""}`}
                onClick={() => chooseSpecies("DOG")}
              >
                <span className="ob-choice-emoji">🐶</span>
                狗狗
              </button>
              <button
                type="button"
                className={`ob-choice ${species === "CAT" ? "active" : ""}`}
                onClick={() => chooseSpecies("CAT")}
              >
                <span className="ob-choice-emoji">🐱</span>
                貓咪
              </button>
            </div>
          </>
        );

      case "name":
        return (
          <>
            <h2 className="ob-title">牠叫什麼名字？</h2>
            <label className="ob-label" htmlFor="ob-name">
              名字<span className="ob-required">*</span>
            </label>
            <input
              id="ob-name"
              className="ob-input"
              value={name}
              maxLength={20}
              placeholder="例如：Ding Ding"
              onChange={(e) => setName(e.target.value)}
            />
            <label className="ob-label">性別</label>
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
          </>
        );

      case "details":
        return (
          <>
            <h2 className="ob-title">更多關於 {petName}</h2>

            <label className="ob-label" htmlFor="ob-age">
              年齡（歲）
            </label>
            <input
              id="ob-age"
              className="ob-input"
              type="number"
              min="0"
              step="1"
              value={age}
              placeholder="可以不填"
              onChange={(e) => setAge(e.target.value)}
            />

            <label className="ob-label">是否結紮</label>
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
          </>
        );

      case "breed":
        return (
          <>
            <h2 className="ob-title">{petName} 是什麼品種？</h2>
            <p className="ob-hint">請選擇最接近的品種。</p>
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
          </>
        );

      case "about":
        return (
          <>
            <h2 className="ob-title">About {petName}</h2>

            <label className="ob-label">
              Upload Your Pet Recent Photos
            </label>
            <p className="ob-hint">
              Up to {MAX_PHOTOS} lovely photos can be uploaded.
            </p>
            <div className="ob-photos">
              {photos.map((p) => (
                <div className="ob-photo" key={p.id}>
                  <img src={p.url} alt="pet" />
                  <button
                    type="button"
                    className="ob-photo-remove"
                    aria-label="移除照片"
                    onClick={() => removePhoto(p.id)}
                  >
                    ✕
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className="ob-photo ob-photo-add">
                  <span>＋</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={handlePhotos}
                  />
                </label>
              )}
            </div>

            <label className="ob-label">個性</label>
            <div className="ob-chips">
              {PERSONALITIES.map((t) => (
                <button
                  type="button"
                  key={t}
                  className={`ob-chip ${personalities.includes(t) ? "active" : ""}`}
                  onClick={() => toggleTrait(t)}
                >
                  {t}
                </button>
              ))}
            </div>

            <label className="ob-label" htmlFor="ob-bio">
              自我介紹
            </label>
            <div className="ob-bio-wrap">
              <textarea
                id="ob-bio"
                className="ob-textarea"
                rows={4}
                maxLength={MAX_BIO}
                value={bio}
                placeholder={`介紹一下 ${petName} 吧！`}
                onChange={(e) => setBio(e.target.value)}
              />
              <span className="ob-counter">
                {bio.length}/{MAX_BIO}
              </span>
            </div>
          </>
        );

      case "location":
        return (
          <>
            <h2 className="ob-title">{petName} 住在哪裡？</h2>
            <p className="ob-hint">我們會優先推薦附近的玩伴。</p>

            <label className="ob-label">常住地</label>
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

            <label className="ob-label" htmlFor="ob-birthday">
              飼主生日
            </label>
            <input
              id="ob-birthday"
              className="ob-input"
              type="date"
              value={birthDay}
              max={new Date().toLocaleDateString("en-CA")}
              onChange={(e) => setBirthDay(e.target.value)}
            />
          </>
        );
    }
  }

  return (
    <div className="ob-screen">
      <div className="ob-progress">
        <div
          className="ob-progress-bar"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="ob-topbar">
        {canGoBack ? (
          <button
            type="button"
            className="ob-back"
            aria-label="返回"
            onClick={handleBack}
          >
            ‹
          </button>
        ) : (
          <span className="ob-phase">毛孩資料</span>
        )}
        <button
          type="button"
          className="ob-logout-link"
          onClick={() => supabase.auth.signOut()}
        >
          登出
        </button>
      </div>

      <div className="ob-body">{renderStep()}</div>

      {errorMessage && <p className="ob-error">{errorMessage}</p>}

      <button
        type="button"
        className="ob-next"
        disabled={saving}
        onClick={handleNext}
      >
        {saving ? "儲存中..." : isLast ? "完成" : "Next"}
      </button>
    </div>
  );
}
