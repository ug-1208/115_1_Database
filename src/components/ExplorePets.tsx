
import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";

// 對應 explore_pets RPC 的回傳欄位
type ExplorePet = {
  pet_id: string;
  name: string;
  gender: string;
  age: number | null;
  desexing: boolean;
  profile: string | null;
  region: string;
  breed: string;
};

type ExplorePetsProps = {
  onOpenChat?: (chatId: string) => void;
  onMatchChanged?: () => void;
};

type CardMatchState = {
  status: "idle" | "sending" | "pending" | "matched";
  chatId?: string | null;
};

export function ExplorePets({
  onOpenChat,
  onMatchChanged,
}: ExplorePetsProps = {}) {
  const [pets, setPets] = useState<ExplorePet[]>([]);
  const [cardStates, setCardStates] = useState<Record<string, CardMatchState>>(
    {}
  );

  async function handleQuickLike(targetPetId: string) {
    setCardStates((prev) => ({
      ...prev,
      [targetPetId]: { status: "sending" },
    }));
    setErrorMessage("");

    const { data, error } = await supabase.rpc("like_pet", {
      p_target_pet_id: targetPetId,
    });

    if (error) {
      setErrorMessage(error.message);
      setCardStates((prev) => ({
        ...prev,
        [targetPetId]: { status: "idle" },
      }));
      return;
    }

    const row = Array.isArray(data) ? data[0] : data;
    const isMatched =
      row?.result_status === "matched" ||
      row?.result_status === "already_matched";

    setCardStates((prev) => ({
      ...prev,
      [targetPetId]: {
        status: isMatched ? "matched" : "pending",
        chatId: row?.chat_id ?? null,
      },
    }));

    onMatchChanged?.();
  }

  // 三個篩選條件
  const [gender, setGender] = useState("");
  const [region, setRegion] = useState("");
  const [desexing, setDesexing] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // 查詢符合條件的寵物
  useEffect(() => {
    let cancelled = false;

    async function loadPets() {
      setLoading(true);
      setErrorMessage("");

      const { data, error } = await supabase.rpc(
        "explore_pets",
        {
          p_gender: gender || null,
          p_region: region || null,
          p_desexing:
            desexing === ""
              ? null
              : desexing === "true",
        }
      );

      if (cancelled) return;

      if (error) {
        setErrorMessage(error.message);
        setPets([]);
      } else {
        setPets(data ?? []);
      }

      setLoading(false);
    }

    loadPets();

    return () => {
      cancelled = true;
    };
  }, [gender, region, desexing]);

  return (
    <main>
      <h2>探索寵物 🐾</h2>
      <p>尋找與你的寵物相同物種的新朋友！</p>

      {/* 篩選條件 */}
      <section>
        <h3>篩選條件</h3>

        <div>
          <label htmlFor="filterGender">性別：</label>
          <select
            id="filterGender"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
          >
            <option value="">全部</option>
            <option value="M">公</option>
            <option value="F">母</option>
          </select>
        </div>

        <div>
          <label htmlFor="filterRegion">地區：</label>
          <select
            id="filterRegion"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
          >
            <option value="">全部地區</option>
            <option value="台北市">台北市</option>
            <option value="新北市">新北市</option>
            <option value="桃園市">桃園市</option>
            <option value="台中市">台中市</option>
            <option value="台南市">台南市</option>
            <option value="高雄市">高雄市</option>
          </select>
        </div>

        <div>
          <label htmlFor="filterDesexing">
            是否結紮：
          </label>
          <select
            id="filterDesexing"
            value={desexing}
            onChange={(e) =>
              setDesexing(e.target.value)
            }
          >
            <option value="">不限</option>
            <option value="true">已結紮</option>
            <option value="false">未結紮</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setGender("");
            setRegion("");
            setDesexing("");
          }}
        >
          清除篩選
        </button>
      </section>

      <hr />

      {/* 探索結果 */}
      <section>
        <h3>寵物卡片</h3>

        {loading && <p>正在尋找寵物...</p>}

        {errorMessage && (
          <p style={{ color: "red" }}>
            查詢失敗：{errorMessage}
          </p>
        )}

        {!loading && !errorMessage && (
          <>
            <p>找到 {pets.length} 隻寵物</p>

            {pets.length === 0 && (
              <p>目前沒有符合條件的寵物。</p>
            )}

            <div className="pet-grid">
              {pets.map((pet) => (
                <article
                  className="pet-card"
                  key={pet.pet_id}
                >
                  <h3>{pet.name}</h3>

                  <p>品種：{pet.breed}</p>

                  <p>
                    性別：
                    {pet.gender === "M" ? "公" : "母"}
                  </p>

                  <p>
                    年齡：
                    {pet.age === null
                      ? "未提供"
                      : `${pet.age} 歲`}
                  </p>

                  <p>地區：{pet.region}</p>

                  <p>
                    結紮：
                    {pet.desexing
                      ? "已結紮"
                      : "未結紮"}
                  </p>

                  <p>
                    自我介紹：
                    {pet.profile || "尚未填寫"}
                  </p>

                  <div className="pet-card-footer">
                    {cardStates[pet.pet_id]?.status === "matched" ? (
                      <button
                        type="button"
                        className="primary-btn full-width"
                        onClick={() => {
                          const cid = cardStates[pet.pet_id]?.chatId;
                          if (cid && onOpenChat) onOpenChat(cid);
                        }}
                      >
                        🎉 已配對成功！進入聊天室
                      </button>
                    ) : cardStates[pet.pet_id]?.status === "pending" ? (
                      <button
                        type="button"
                        className="secondary-btn full-width"
                        disabled
                      >
                        ⏳ 已送出喜歡（等待回應）
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="like-card-btn full-width"
                        disabled={cardStates[pet.pet_id]?.status === "sending"}
                        onClick={() => handleQuickLike(pet.pet_id)}
                      >
                        {cardStates[pet.pet_id]?.status === "sending"
                          ? "送出中..."
                          : "❤️ 送出喜歡配對"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
