import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { supabase } from "../supabaseClient";
import "./SwipeDeck.css";

// 對應 explore_pets RPC 的回傳欄位
type Candidate = {
  pet_id: string;
  name: string;
  gender: string;
  age: number | null;
  desexing: boolean;
  profile: string | null;
  region: string;
  breed: string;
};

type Direction = "left" | "right";

type SwipeDeckProps = {
  // 左滑（pass）／右滑（like）時呼叫，供配對功能寫入 MATCH。
  // 沒傳入時只在本機記錄「已看過」。
  onSwipe?: (pet: Candidate, direction: Direction) => Promise<void> | void;
};

const REGIONS = [
  "台北市",
  "新北市",
  "桃園市",
  "台中市",
  "台南市",
  "高雄市",
];

const SWIPE_THRESHOLD = 100;

// 沒有照片時，用 pet_id 決定一個固定的底色
const GRADIENTS = [
  "linear-gradient(135deg, #d98650, #ebb88f)",
  "linear-gradient(135deg, #354244, #6b7b7c)",
  "linear-gradient(135deg, #e8a574, #f6dcc3)",
  "linear-gradient(135deg, #4a5a5c, #d98650)",
  "linear-gradient(135deg, #8fae9a, #e8efe9)",
];

function gradientFor(id: string) {
  let sum = 0;
  for (const ch of id) sum += ch.charCodeAt(0);
  return GRADIENTS[sum % GRADIENTS.length];
}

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
  return { traits: [], bio: profile.trim() };
}

export function SwipeDeck({ onSwipe }: SwipeDeckProps) {
  const [pets, setPets] = useState<Candidate[]>([]);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [region, setRegion] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exit, setExit] = useState<Direction | null>(null);

  const startX = useRef(0);
  const storageKey = useRef("");

  // 取得登入者並載入「已滑過」紀錄
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      storageKey.current = `swiped:${data.user?.id ?? ""}`;
      try {
        const raw = localStorage.getItem(storageKey.current);
        if (raw) setSeen(new Set(JSON.parse(raw) as string[]));
      } catch {
        /* 忽略壞掉的紀錄 */
      }
    });
  }, []);

  // 載入候選寵物（可切換目標縣市）
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setErrorMessage("");

      const { data, error } = await supabase.rpc("explore_pets", {
        p_gender: null,
        p_region: region || null,
        p_desexing: null,
      });

      if (cancelled) return;

      if (error) {
        setErrorMessage(error.message);
        setPets([]);
      } else {
        setPets((data ?? []) as Candidate[]);
      }
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [region]);

  const deck = pets.filter((p) => !seen.has(p.pet_id));
  const top = deck[0];
  const next = deck[1];

  function commit(direction: Direction) {
    if (!top || exit) return;
    const pet = top;
    setExit(direction);

    window.setTimeout(() => {
      setSeen((prev) => {
        const updated = new Set(prev).add(pet.pet_id);
        try {
          localStorage.setItem(
            storageKey.current,
            JSON.stringify([...updated])
          );
        } catch {
          /* 無法寫入就只保留在記憶體 */
        }
        return updated;
      });
      setExit(null);
      setDx(0);

      Promise.resolve(onSwipe?.(pet, direction)).catch((e) =>
        setErrorMessage(
          e instanceof Error ? e.message : "送出失敗，請稍後再試"
        )
      );
    }, 250);
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (exit) return;
    startX.current = e.clientX;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    setDx(e.clientX - startX.current);
  }

  function onPointerUp() {
    if (!dragging) return;
    setDragging(false);
    if (dx > SWIPE_THRESHOLD) commit("right");
    else if (dx < -SWIPE_THRESHOLD) commit("left");
    else setDx(0);
  }

  // 鍵盤：← 略過、→ 喜歡
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") commit("left");
      if (e.key === "ArrowRight") commit("right");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const offset = exit === "right" ? 500 : exit === "left" ? -500 : dx;
  const cardStyle = {
    transform: `translateX(${offset}px) rotate(${offset / 20}deg)`,
    transition: dragging ? "none" : "transform 0.25s ease",
  };

  const info = top ? parseProfile(top.profile) : null;

  return (
    <section className="sd-wrap">
      <div className="sd-filter">
        <label htmlFor="sd-region">想認識的縣市</label>
        <select
          id="sd-region"
          value={region}
          onChange={(e) => setRegion(e.target.value)}
        >
          <option value="">全部地區</option>
          {REGIONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="sd-empty">正在尋找毛孩...</p>
      ) : errorMessage ? (
        <p className="sd-empty sd-error">{errorMessage}</p>
      ) : !top ? (
        <p className="sd-empty">
          目前沒有新的毛孩了 🐾
          <br />
          換個縣市看看，或晚點再來！
        </p>
      ) : (
        <>
          <div className="sd-stack">
            {next && (
              <div className="sd-card sd-card-behind">
                <div
                  className="sd-photo"
                  style={{ background: gradientFor(next.pet_id) }}
                />
              </div>
            )}

            <div
              className="sd-card"
              style={cardStyle}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <div
                className="sd-photo"
                style={{ background: gradientFor(top.pet_id) }}
              >
                <span className="sd-emoji">🐾</span>

                {dx > 30 && <span className="sd-stamp like">LIKE</span>}
                {dx < -30 && <span className="sd-stamp nope">PASS</span>}

                <span className="sd-photo-name">{top.name}</span>
              </div>

              <div className="sd-caption">
                <h3>
                  {top.name}
                  {top.age !== null && (
                    <span className="sd-age">，{top.age} 歲</span>
                  )}
                </h3>
                <div className="sd-traits">
                  <span>{top.gender === "M" ? "♂ 男生" : "♀ 女生"}</span>
                  <span>{top.breed}</span>
                  <span>{top.desexing ? "已結紮" : "未結紮"}</span>
                  <span>📍 {top.region}</span>
                  {info?.traits.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>

                <h4 className="sd-about-title">關於我</h4>
                <p className="sd-about">
                  {info?.bio || "這隻毛孩還沒有寫自我介紹。"}
                </p>
              </div>
            </div>
          </div>

          <div className="sd-actions">
            <button
              type="button"
              className="sd-btn pass"
              aria-label="略過"
              onClick={() => commit("left")}
            >
              ✕
            </button>
            <button
              type="button"
              className="sd-btn like"
              aria-label="喜歡"
              onClick={() => commit("right")}
            >
              ♥
            </button>
          </div>
        </>
      )}
    </section>
  );
}
