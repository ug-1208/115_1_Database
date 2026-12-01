import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabaseClient";
import { Auth } from "./components/Auth";
import { OwnerProfile } from "./components/OwnerProfile";
import { OwnerSettings } from "./components/OwnerSettings";
import { PetProfile } from "./components/PetProfile";
import { PetSettings } from "./components/PetSettings";
import { ExplorePets } from "./components/ExplorePets";
import { SwipeMatch } from "./components/SwipeMatch";
import { MatchCenter } from "./components/MatchCenter";
import { ChatCenter } from "./components/ChatCenter";

type Page =
  | "owner"
  | "pet"
  | "swipe"
  | "explore"
  | "matches"
  | "chats"
  | "owner-edit"
  | "pet-edit";

type MyPetSummary = {
  pet_id: string;
  name: string;
  species: "DOG" | "CAT";
  gender: string;
  breed: string;
  region: string;
  incoming_pending_count: number;
  chat_count: number;
};

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [petSummary, setPetSummary] = useState<MyPetSummary | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);

  const refreshSummary = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_my_pet_summary");
    if (!error && Array.isArray(data) && data[0]) {
      setPetSummary(data[0] as MyPetSummary);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession);
      }
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setPage(null);
      setPetSummary(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function checkProfile() {
      setLoading(true);
      setPage(null);
      setErrorMessage("");

      try {
        const userId = session!.user.id;

        const { data: owner, error: ownerError } = await supabase
          .from("USER")
          .select("User_id")
          .eq("User_id", userId)
          .maybeSingle();

        if (ownerError) throw ownerError;

        if (!owner) {
          if (!cancelled) setPage("owner");
          return;
        }

        const { data: pet, error: petError } = await supabase
          .from("PET")
          .select("Pet_id")
          .eq("User_id", userId)
          .maybeSingle();

        if (petError) throw petError;

        if (!cancelled) {
          if (pet) {
            setPage("swipe");
            refreshSummary();
          } else {
            setPage("pet");
          }
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "查詢個人檔案時發生錯誤"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    checkProfile();

    return () => {
      cancelled = true;
    };
  }, [session?.user.id, refreshSummary]);

  const handleOpenChat = (chatId: string) => {
    setActiveChatId(chatId);
    setPage("chats");
    refreshSummary();
  };

  const showMainNav = page && page !== "owner" && page !== "pet";

  return (
    <div className={`app-shell ${showMainNav ? "with-bottom-nav" : ""}`}>
      <div className="app-container">
        <header className="top-brand-bar">
          <div className="brand-group">
            <div className="brand-logo-badge">🐾</div>
            <div>
              <h1 className="brand-title">Pawfect Match</h1>
              <span className="brand-tagline">毛孩專屬交友配對平台</span>
            </div>
          </div>

          {session && (
            <div className="user-status-box">
              {petSummary && (
                <span className="my-pet-pill">
                  {petSummary.species === "DOG" ? "🐶" : "🐱"}{" "}
                  {petSummary.name} · {petSummary.region}
                </span>
              )}
              <span className="user-email" title={session.user.email}>
                {session.user.email}
              </span>
              <button
                type="button"
                className="ghost-btn logout-btn"
                onClick={() => supabase.auth.signOut()}
              >
                登出
              </button>
            </div>
          )}
        </header>

        {!session ? (
          <div className="auth-stage">
            <div className="auth-promo">
              <div className="auth-promo-emojis">🐕 💖 🐈</div>
              <h2>幫你的毛孩找到最合拍的新朋友</h2>
              <p>
                同物種安心配對 · 跨縣市探索玩伴 · 雙方喜歡自動開啟專屬私訊聊天室
              </p>
            </div>
            <div className="auth-card-box">
              <Auth />
            </div>
          </div>
        ) : loading ? (
          <div className="swipe-placeholder">
            <div className="spinner-paw">🐾</div>
            正在檢查個人與毛孩資料...
          </div>
        ) : errorMessage ? (
          <p className="error-banner">{errorMessage}</p>
        ) : page === "owner" ? (
          <div className="form-page-wrapper">
            <OwnerProfile onCreated={() => setPage("pet")} />
          </div>
        ) : page === "pet" ? (
          <div className="form-page-wrapper">
            <PetProfile
              onCreated={() => {
                setPage("swipe");
                refreshSummary();
              }}
            />
          </div>
        ) : (
          <>
            {showMainNav && (
              <nav className="main-nav" aria-label="主功能導覽">
                <button
                  type="button"
                  className={`nav-tab ${page === "swipe" ? "active" : ""}`}
                  onClick={() => setPage("swipe")}
                >
                  <span className="nav-icon">🔥</span>
                  <span className="nav-label">滑卡</span>
                </button>

                <button
                  type="button"
                  className={`nav-tab ${page === "explore" ? "active" : ""}`}
                  onClick={() => setPage("explore")}
                >
                  <span className="nav-icon">🔍</span>
                  <span className="nav-label">探索</span>
                </button>

                <button
                  type="button"
                  className={`nav-tab ${page === "matches" ? "active" : ""}`}
                  onClick={() => {
                    setPage("matches");
                    refreshSummary();
                  }}
                >
                  <span className="nav-icon">💌</span>
                  <span className="nav-label">配對</span>
                  {petSummary && petSummary.incoming_pending_count > 0 && (
                    <span className="nav-badge">
                      {petSummary.incoming_pending_count}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  className={`nav-tab ${page === "chats" ? "active" : ""}`}
                  onClick={() => {
                    setPage("chats");
                    refreshSummary();
                  }}
                >
                  <span className="nav-icon">💬</span>
                  <span className="nav-label">聊天</span>
                  {petSummary && petSummary.chat_count > 0 && (
                    <span className="nav-badge subtle">
                      {petSummary.chat_count}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  className={`nav-tab ${
                    page === "owner-edit" || page === "pet-edit" ? "active" : ""
                  }`}
                  onClick={() =>
                    setPage(page === "pet-edit" ? "owner-edit" : "pet-edit")
                  }
                >
                  <span className="nav-icon">⚙️</span>
                  <span className="nav-label">設定</span>
                </button>
              </nav>
            )}

            {(page === "owner-edit" || page === "pet-edit") && (
              <div className="settings-switcher">
                <button
                  type="button"
                  className={`sub-tab ${page === "pet-edit" ? "active" : ""}`}
                  onClick={() => setPage("pet-edit")}
                >
                  🐾 編輯寵物資料
                </button>
                <button
                  type="button"
                  className={`sub-tab ${page === "owner-edit" ? "active" : ""}`}
                  onClick={() => setPage("owner-edit")}
                >
                  👤 編輯飼主資料
                </button>
              </div>
            )}

            {page === "swipe" ? (
              <SwipeMatch
                myPetId={petSummary?.pet_id}
                onOpenChat={handleOpenChat}
                onMatchChanged={refreshSummary}
              />
            ) : page === "explore" ? (
              <div className="explore-page-wrapper">
                <ExplorePets
                  onOpenChat={handleOpenChat}
                  onMatchChanged={refreshSummary}
                />
              </div>
            ) : page === "matches" ? (
              <MatchCenter
                onOpenChat={handleOpenChat}
                onMatchChanged={refreshSummary}
              />
            ) : page === "chats" ? (
              <ChatCenter initialChatId={activeChatId} />
            ) : page === "owner-edit" ? (
              <div className="form-page-wrapper">
                <OwnerSettings
                  onBack={() => {
                    refreshSummary();
                    setPage("swipe");
                  }}
                />
              </div>
            ) : page === "pet-edit" ? (
              <div className="form-page-wrapper">
                <PetSettings
                  onBack={() => {
                    refreshSummary();
                    setPage("swipe");
                  }}
                />
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export default App;
