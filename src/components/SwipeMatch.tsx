import { TouchEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../supabaseClient";

type SwipeCandidate = {
  pet_id: string;
  name: string;
  species: "DOG" | "CAT";
  gender: string;
  age: number | null;
  desexing: boolean;
  profile: string | null;
  region: string;
  breed: string;
  has_liked_me: boolean;
};

type LikeResultRow = {
  result_status: "matched" | "pending" | "already_matched" | "already_pending";
  match_id: string;
  chat_id: string | null;
};

type SwipeMatchProps = {
  myPetId?: string;
  onOpenChat: (chatId: string) => void;
  onMatchChanged?: () => void;
};

const REGIONS = ["台北市", "新北市", "桃園市", "台中市", "台南市", "高雄市"];

export function SwipeMatch({
  myPetId,
  onOpenChat,
  onMatchChanged,
}: SwipeMatchProps) {
  const [candidates, setCandidates] = useState<SwipeCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [toastMessage, setToastMessage] = useState("");

  // 篩選條件
  const [showFilters, setShowFilters] = useState(false);
  const [gender, setGender] = useState("");
  const [region, setRegion] = useState("");
  const [desexing, setDesexing] = useState("");
  const [breed, setBreed] = useState("");
  const [includeRejected, setIncludeRejected] = useState(false);

  // 手機觸控滑動座標
  const touchStartX = useRef<number | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);

  // 左滑略過紀錄（依自己寵物 ID 儲存在 localStorage，不重複瀏覽）
  const storageKey = myPetId
    ? `pawfect_passed_${myPetId}`
    : "pawfect_passed_default";

  const [passedIds, setPassedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setPassedIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setPassedIds([]);
    }
  }, [storageKey]);

  const [swipeAnim, setSwipeAnim] = useState<"left" | "right" | null>(null);
  const [matchedModal, setMatchedModal] = useState<{
    pet: SwipeCandidate;
    chatId: string | null;
  } | null>(null);

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    const { data, error } = await supabase.rpc("get_swipe_candidates", {
      p_gender: gender || null,
      p_region: region || null,
      p_desexing: desexing === "" ? null : desexing === "true",
      p_breed: breed.trim() || null,
      p_include_rejected: includeRejected,
    });

    if (error) {
      setErrorMessage(
        error.message.includes("get_swipe_candidates")
          ? "尚未在 Supabase 執行成員 D 的 SQL 腳本（sql/d_match_chat_rls_rpc.sql）"
          : error.message
      );
      setCandidates([]);
    } else {
      setCandidates((data ?? []) as SwipeCandidate[]);
    }

    setLoading(false);
  }, [gender, region, desexing, breed, includeRejected]);

  useEffect(() => {
    loadCandidates();
  }, [loadCandidates]);

  const visibleDeck = useMemo(
    () => candidates.filter((c) => !passedIds.includes(c.pet_id)),
    [candidates, passedIds]
  );

  const currentPet = visibleDeck[0] ?? null;
  const nextPet = visibleDeck[1] ?? null;

  const activeFilterCount =
    (gender ? 1 : 0) +
    (region ? 1 : 0) +
    (desexing ? 1 : 0) +
    (breed.trim() ? 1 : 0) +
    (includeRejected ? 1 : 0);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? "" : prev));
    }, 2400);
  };

  // 左滑：略過目前毛孩
  const handlePass = useCallback(() => {
    if (!currentPet || actionLoading || swipeAnim) return;
    setDragOffsetX(0);
    setSwipeAnim("left");

    window.setTimeout(() => {
      setPassedIds((prev) => {
        const next = prev.includes(currentPet.pet_id)
          ? prev
          : [...prev, currentPet.pet_id];
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      setSwipeAnim(null);
    }, 240);
  }, [currentPet, actionLoading, swipeAnim, storageKey]);

  // 右滑：送出喜歡（雙方互滑自動配對成功並開啟聊天室）
  const handleLike = useCallback(async () => {
    if (!currentPet || actionLoading || swipeAnim) return;
    setDragOffsetX(0);
    setActionLoading(true);
    setErrorMessage("");
    setSwipeAnim("right");

    const targetPet = currentPet;

    try {
      const { data, error } = await supabase.rpc("like_pet", {
        p_target_pet_id: targetPet.pet_id,
      });

      if (error) throw error;

      const row = (Array.isArray(data) ? data[0] : data) as
        | LikeResultRow
        | undefined;

      window.setTimeout(() => {
        setCandidates((prev) =>
          prev.filter((item) => item.pet_id !== targetPet.pet_id)
        );
        setSwipeAnim(null);
        setActionLoading(false);
        onMatchChanged?.();

        if (
          row?.result_status === "matched" ||
          row?.result_status === "already_matched"
        ) {
          setMatchedModal({
            pet: targetPet,
            chatId: row.chat_id,
          });
        } else {
          showToast(`已對「${targetPet.name}」送出喜歡 ❤️ 等待對方回應！`);
        }
      }, 240);
    } catch (err) {
      setSwipeAnim(null);
      setActionLoading(false);
      setErrorMessage(
        err instanceof Error ? err.message : "送出配對邀請時發生錯誤"
      );
    }
  }, [currentPet, actionLoading, swipeAnim, onMatchChanged]);

  // 支援鍵盤左右方向鍵滑卡
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        matchedModal ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        handlePass();
      } else if (e.key === "ArrowRight") {
        handleLike();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handlePass, handleLike, matchedModal]);

  // 手機觸控左右滑動支援
  const onTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (actionLoading || swipeAnim) return;
    touchStartX.current = e.touches[0].clientX;
  };

  const onTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const diff = e.touches[0].clientX - touchStartX.current;
    setDragOffsetX(Math.max(-120, Math.min(120, diff)));
  };

  const onTouchEnd = () => {
    if (touchStartX.current === null) return;
    const finalOffset = dragOffsetX;
    touchStartX.current = null;
    if (finalOffset > 70) {
      handleLike();
    } else if (finalOffset < -70) {
      handlePass();
    } else {
      setDragOffsetX(0);
    }
  };

  const resetPassed = () => {
    setPassedIds([]);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
    loadCandidates();
  };

  return (
    <section className="swipe-section">
      <div className="section-header-row">
        <div>
          <h2>🔥 滑卡找玩伴</h2>
          <p className="subtitle">
            左右滑動挑選合拍毛孩，互相喜歡即自動開啟專屬聊天室
          </p>
        </div>
        <button
          type="button"
          className={`secondary-btn filter-toggle-btn ${
            activeFilterCount > 0 ? "has-active" : ""
          }`}
          onClick={() => setShowFilters((v) => !v)}
        >
          🎛️ 篩選條件
          {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}{" "}
          {showFilters ? "▲" : "▼"}
        </button>
      </div>

      {showFilters && (
        <div className="filter-panel">
          <div className="filter-grid">
            <div className="filter-field">
              <label htmlFor="swipeRegion">目標縣市</label>
              <select
                id="swipeRegion"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              >
                <option value="">全部縣市</option>
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="swipeGender">性別</label>
              <select
                id="swipeGender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
              >
                <option value="">不限</option>
                <option value="M">公 ♂</option>
                <option value="F">母 ♀</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="swipeDesexing">結紮狀態</label>
              <select
                id="swipeDesexing"
                value={desexing}
                onChange={(e) => setDesexing(e.target.value)}
              >
                <option value="">不限</option>
                <option value="true">已結紮</option>
                <option value="false">未結紮</option>
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="swipeBreed">品種關鍵字</label>
              <input
                id="swipeBreed"
                type="text"
                placeholder="如：柴犬、英短"
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
              />
            </div>
          </div>

          <div className="filter-footer">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={includeRejected}
                onChange={(e) => setIncludeRejected(e.target.checked)}
              />
              包含曾婉拒／冷卻後的對象
            </label>

            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                setGender("");
                setRegion("");
                setDesexing("");
                setBreed("");
                setIncludeRejected(false);
              }}
            >
              清除篩選
            </button>
          </div>
        </div>
      )}

      {toastMessage && <div className="toast-banner">{toastMessage}</div>}
      {errorMessage && <p className="error-banner">{errorMessage}</p>}

      {loading ? (
        <div className="swipe-placeholder">
          <div className="spinner-paw">🐾</div>
          正在為你的毛孩尋找同物種玩伴...
        </div>
      ) : !currentPet ? (
        <div className="swipe-empty-card">
          <div className="empty-emoji">🐶✨🐱</div>
          <h3>目前沒有更多候選毛孩囉！</h3>
          <p>
            可以調整上方「篩選條件」探索外縣市玩伴，或重新載入先前略過的毛孩。
          </p>
          <div className="empty-actions">
            {passedIds.length > 0 && (
              <button
                type="button"
                className="primary-btn"
                onClick={resetPassed}
              >
                🔄 重新瀏覽已略過的毛孩（{passedIds.length}）
              </button>
            )}
            <button
              type="button"
              className="secondary-btn"
              onClick={loadCandidates}
            >
              重新整理名單
            </button>
          </div>
        </div>
      ) : (
        <div className="swipe-stage">
          <div className="swipe-deck-wrapper">
            {nextPet && <div className="swipe-card-shadow" aria-hidden="true" />}

            <div
              className={`swipe-card ${
                swipeAnim === "left"
                  ? "anim-left"
                  : swipeAnim === "right"
                  ? "anim-right"
                  : ""
              }`}
              style={
                !swipeAnim && dragOffsetX !== 0
                  ? {
                      transform: `translateX(${dragOffsetX}px) rotate(${
                        dragOffsetX * 0.05
                      }deg)`,
                      transition: "none",
                    }
                  : undefined
              }
              onTouchStart={onTouchStart}
              onTouchMove={onTouchMove}
              onTouchEnd={onTouchEnd}
            >
              {dragOffsetX > 35 && (
                <div className="swipe-stamp like-stamp">LIKE ❤️</div>
              )}
              {dragOffsetX < -35 && (
                <div className="swipe-stamp nope-stamp">PASS ✕</div>
              )}

              <div
                className={`swipe-card-hero ${
                  currentPet.species === "DOG" ? "hero-dog" : "hero-cat"
                }`}
              >
                <div className="hero-top-badges">
                  <span className="hero-species-tag">
                    {currentPet.species === "DOG" ? "🐶 狗狗玩伴" : "🐱 貓咪玩伴"}
                  </span>
                  {currentPet.has_liked_me && (
                    <span className="liked-you-pill">💓 對方喜歡了你</span>
                  )}
                </div>

                <div className="hero-avatar-ring">
                  <span className="hero-avatar">
                    {currentPet.species === "DOG" ? "🐕" : "🐈"}
                  </span>
                </div>

                <div className="hero-title-row">
                  <h3>
                    {currentPet.name}
                    <span className="hero-age">
                      {currentPet.age !== null ? ` · ${currentPet.age} 歲` : ""}
                    </span>
                  </h3>
                  <span className="region-pill">📍 {currentPet.region}</span>
                </div>
              </div>

              <div className="swipe-card-body">
                <div className="pet-tags">
                  <span className="pet-tag">🐾 {currentPet.breed}</span>
                  <span
                    className={`pet-tag ${
                      currentPet.gender === "M" ? "tag-male" : "tag-female"
                    }`}
                  >
                    {currentPet.gender === "M" ? "♂ 男生" : "♀ 女生"}
                  </span>
                  <span className="pet-tag">
                    {currentPet.desexing ? "✅ 已結紮" : "🌱 未結紮"}
                  </span>
                </div>

                <div className="pet-bio-box">
                  <h4>毛孩自我介紹</h4>
                  <p>
                    {currentPet.profile ||
                      "飼主還沒有填寫自介，右滑送出喜歡認識一下吧！"}
                  </p>
                </div>

                <p className="deck-counter">
                  剩餘 {visibleDeck.length} 位候選 · 支援手指左右滑動或鍵盤 ← / →
                </p>
              </div>

              <div className="swipe-actions">
                <button
                  type="button"
                  className="swipe-btn pass-btn"
                  onClick={handlePass}
                  disabled={actionLoading}
                  title="左滑略過 (←)"
                >
                  <span className="btn-icon">✕</span> 略過
                </button>
                <button
                  type="button"
                  className="swipe-btn like-btn"
                  onClick={handleLike}
                  disabled={actionLoading}
                  title="右滑喜歡 (→)"
                >
                  <span className="btn-icon">❤️</span> 喜歡
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {matchedModal && (
        <div className="match-modal-backdrop">
          <div className="match-modal">
            <div className="match-sparkles">🎉 🐾 💖</div>
            <h2>It&apos;s a Pawfect Match!</h2>
            <p>
              太棒了！你的毛孩與 <strong>{matchedModal.pet.name}</strong>（
              {matchedModal.pet.breed} · {matchedModal.pet.region}
              ）互相喜歡，專屬聊天室已經自動開啟！
            </p>
            <div className="match-modal-actions">
              {matchedModal.chatId && (
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => {
                    const cid = matchedModal.chatId!;
                    setMatchedModal(null);
                    onOpenChat(cid);
                  }}
                >
                  💬 立即前往聊天室
                </button>
              )}
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setMatchedModal(null)}
              >
                繼續滑卡
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
