import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../supabaseClient";

type MatchRecord = {
  match_id: string;
  direction: "incoming" | "outgoing";
  status: "pending" | "accepted" | "rejected";
  match_time: string;
  other_pet_id: string;
  other_pet_name: string;
  other_pet_species: "DOG" | "CAT";
  other_pet_gender: string;
  other_pet_age: number | null;
  other_pet_desexing: boolean;
  other_pet_profile: string | null;
  other_pet_region: string;
  other_pet_breed: string;
  chat_id: string | null;
};

type RespondResultRow = {
  result_status: "accepted" | "rejected" | "already_matched";
  match_id: string;
  chat_id: string | null;
};

type MatchCenterProps = {
  onOpenChat: (chatId: string) => void;
  onMatchChanged?: () => void;
};

type TabKey = "incoming" | "accepted" | "sent";

export function MatchCenter({ onOpenChat, onMatchChanged }: MatchCenterProps) {
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>("incoming");
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusBanner, setStatusBanner] = useState("");

  const loadMatches = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    const { data, error } = await supabase.rpc("get_my_matches");

    if (error) {
      setErrorMessage(
        error.message.includes("get_my_matches")
          ? "尚未在 Supabase 執行成員 D 的 SQL 腳本（sql/d_match_chat_rls_rpc.sql）"
          : error.message
      );
      setMatches([]);
    } else {
      setMatches((data ?? []) as MatchRecord[]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const incomingPending = useMemo(
    () =>
      matches.filter(
        (m) => m.direction === "incoming" && m.status === "pending"
      ),
    [matches]
  );

  const acceptedMatches = useMemo(
    () => matches.filter((m) => m.status === "accepted"),
    [matches]
  );

  const sentAndHistory = useMemo(
    () =>
      matches.filter(
        (m) =>
          (m.direction === "outgoing" && m.status === "pending") ||
          m.status === "rejected"
      ),
    [matches]
  );

  async function handleRespond(
    match: MatchRecord,
    decision: "accepted" | "rejected"
  ) {
    setProcessingId(match.match_id);
    setErrorMessage("");
    setStatusBanner("");

    try {
      const { data, error } = await supabase.rpc("respond_to_match", {
        p_match_id: match.match_id,
        p_decision: decision,
      });

      if (error) throw error;

      const row = (Array.isArray(data) ? data[0] : data) as
        | RespondResultRow
        | undefined;

      await loadMatches();
      onMatchChanged?.();

      if (decision === "accepted") {
        setStatusBanner(
          `🎉 已與「${match.other_pet_name}」配對成功！專屬聊天室已建立。`
        );
        if (row?.chat_id) {
          setActiveTab("accepted");
        }
      } else {
        setStatusBanner(`已婉拒「${match.other_pet_name}」的配對邀請。`);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "處理配對邀請時發生錯誤"
      );
    } finally {
      setProcessingId(null);
    }
  }

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString("zh-TW", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  return (
    <section className="match-center">
      <div className="section-header-row">
        <div>
          <h2>💌 配對通知與紀錄</h2>
          <p className="subtitle">查看誰喜歡了你的毛孩，接受後自動建立專屬聊天室</p>
        </div>
        <button
          type="button"
          className="secondary-btn"
          onClick={loadMatches}
          disabled={loading}
        >
          重新整理
        </button>
      </div>

      <div className="sub-tabs">
        <button
          type="button"
          className={`sub-tab ${activeTab === "incoming" ? "active" : ""}`}
          onClick={() => setActiveTab("incoming")}
        >
          💓 誰喜歡我 ({incomingPending.length})
        </button>
        <button
          type="button"
          className={`sub-tab ${activeTab === "accepted" ? "active" : ""}`}
          onClick={() => setActiveTab("accepted")}
        >
          ✨ 配對成功 ({acceptedMatches.length})
        </button>
        <button
          type="button"
          className={`sub-tab ${activeTab === "sent" ? "active" : ""}`}
          onClick={() => setActiveTab("sent")}
        >
          ⏳ 已送出／歷史 ({sentAndHistory.length})
        </button>
      </div>

      {statusBanner && <div className="toast-banner">{statusBanner}</div>}
      {errorMessage && <p className="error-banner">{errorMessage}</p>}

      {loading ? (
        <p className="swipe-placeholder">正在載入配對紀錄...</p>
      ) : activeTab === "incoming" ? (
        incomingPending.length === 0 ? (
          <div className="empty-box">
            <p>目前沒有待回覆的喜歡邀請，快去「滑卡找玩伴」主動出擊吧！</p>
          </div>
        ) : (
          <div className="match-list">
            {incomingPending.map((item) => (
              <article className="match-item-card" key={item.match_id}>
                <div className="match-item-header">
                  <div className="match-pet-title">
                    <span className="pet-emoji">
                      {item.other_pet_species === "DOG" ? "🐶" : "🐱"}
                    </span>
                    <div>
                      <h3>
                        {item.other_pet_name}{" "}
                        <span className="muted-meta">
                          ({item.other_pet_breed} ·{" "}
                          {item.other_pet_gender === "M" ? "公" : "母"}
                          {item.other_pet_age !== null
                            ? ` · ${item.other_pet_age}歲`
                            : ""}
                          )
                        </span>
                      </h3>
                      <span className="region-text">
                        📍 {item.other_pet_region} ·{" "}
                        {item.other_pet_desexing ? "已結紮" : "未結紮"} ·{" "}
                        {formatTime(item.match_time)}
                      </span>
                    </div>
                  </div>
                  <span className="status-badge pending">待確認</span>
                </div>

                <p className="match-bio">
                  {item.other_pet_profile || "這位毛孩尚未填寫自我介紹～"}
                </p>

                <div className="match-item-actions">
                  <button
                    type="button"
                    className="secondary-btn danger-outline"
                    disabled={processingId === item.match_id}
                    onClick={() => handleRespond(item, "rejected")}
                  >
                    ✕ 婉拒
                  </button>
                  <button
                    type="button"
                    className="primary-btn"
                    disabled={processingId === item.match_id}
                    onClick={() => handleRespond(item, "accepted")}
                  >
                    ❤️ 接受配對（開啟聊天室）
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : activeTab === "accepted" ? (
        acceptedMatches.length === 0 ? (
          <div className="empty-box">
            <p>還沒有配對成功的玩伴，雙方互相喜歡就會出現在這裡喔！</p>
          </div>
        ) : (
          <div className="match-list">
            {acceptedMatches.map((item) => (
              <article className="match-item-card" key={item.match_id}>
                <div className="match-item-header">
                  <div className="match-pet-title">
                    <span className="pet-emoji">
                      {item.other_pet_species === "DOG" ? "🐶" : "🐱"}
                    </span>
                    <div>
                      <h3>
                        {item.other_pet_name}{" "}
                        <span className="muted-meta">
                          ({item.other_pet_breed} ·{" "}
                          {item.other_pet_gender === "M" ? "公" : "母"})
                        </span>
                      </h3>
                      <span className="region-text">
                        📍 {item.other_pet_region} · 配對時間{" "}
                        {formatTime(item.match_time)}
                      </span>
                    </div>
                  </div>
                  <span className="status-badge accepted">配對成功</span>
                </div>

                <p className="match-bio">
                  {item.other_pet_profile || "快進聊天室跟對方打聲招呼吧！"}
                </p>

                {item.chat_id && (
                  <div className="match-item-actions">
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => onOpenChat(item.chat_id!)}
                    >
                      💬 進入專屬聊天室
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )
      ) : sentAndHistory.length === 0 ? (
        <div className="empty-box">
          <p>目前沒有等待中或歷史配對紀錄。</p>
        </div>
      ) : (
        <div className="match-list">
          {sentAndHistory.map((item) => (
            <article className="match-item-card" key={item.match_id}>
              <div className="match-item-header">
                <div className="match-pet-title">
                  <span className="pet-emoji">
                    {item.other_pet_species === "DOG" ? "🐶" : "🐱"}
                  </span>
                  <div>
                    <h3>
                      {item.other_pet_name}{" "}
                      <span className="muted-meta">
                        ({item.other_pet_breed} · 📍 {item.other_pet_region})
                      </span>
                    </h3>
                    <span className="region-text">
                      {item.direction === "outgoing"
                        ? "你主動送出邀請"
                        : "對方送出邀請"}{" "}
                      · {formatTime(item.match_time)}
                    </span>
                  </div>
                </div>
                <span
                  className={`status-badge ${
                    item.status === "pending" ? "pending" : "rejected"
                  }`}
                >
                  {item.status === "pending" ? "等待對方回應" : "未配對／已婉拒"}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
