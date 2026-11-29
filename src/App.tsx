import { PetSettings } from "./components/PetSettings";
import { OwnerSettings } from "./components/OwnerSettings";
import { ExplorePets } from "./components/ExplorePets";
import { PetProfile } from "./components/PetProfile";
import { OwnerProfile } from "./components/OwnerProfile";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabaseClient";
import { Auth } from "./components/Auth";

type Page =
  | "owner"
  | "pet"
  | "explore"
  | "owner-edit"
  | "pet-edit";

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  // 監聽使用者登入、登出
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data: listener } =
      supabase.auth.onAuthStateChange((_event, newSession) => {
        setSession(newSession);
      });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // 登入者改變時，檢查目前建檔進度
  useEffect(() => {
    if (!session) {
      setPage(null);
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

        // 第一步：是否已有 USER 個人檔案？
        const { data: owner, error: ownerError } =
          await supabase
            .from("USER")
            .select("User_id")
            .eq("User_id", userId)
            .maybeSingle();

        if (ownerError) throw ownerError;

        if (!owner) {
          if (!cancelled) setPage("owner");
          return;
        }

        // 第二步：是否已有 PET？
        const { data: pet, error: petError } =
          await supabase
            .from("PET")
            .select("Pet_id")
            .eq("User_id", userId)
            .maybeSingle();

        if (petError) throw petError;

        if (!cancelled) {
          setPage(pet ? "explore" : "pet");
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
  }, [session?.user.id]);

  return (
    <div className="app-container">
      <h1>Pawfect Match 🐾</h1>

      {!session ? (
        <Auth />
      ) : (
        <>
          <p>目前登入：{session.user.email}</p>

          <button onClick={() => supabase.auth.signOut()}>
            登出
          </button>

          {loading ? (
            <p>正在檢查個人資料...</p>
          ) : errorMessage ? (
            <p style={{ color: "red" }}>
              {errorMessage}
            </p>
          ) : page === "owner" ? (
            <OwnerProfile onCreated={() => setPage("pet")} />
          ) : page === "pet" ? (
            <PetProfile onCreated={() => setPage("explore")} />
          ) : page === "explore" ? (
            <>
              <button onClick={() => setPage("owner-edit")}>
                編輯飼主資料
              </button>

              <button onClick={() => setPage("pet-edit")}>
                編輯寵物資料
              </button>

              <ExplorePets />
            </>
          ) : page === "owner-edit" ? (
            <OwnerSettings onBack={() => setPage("explore")} />
          ) : page === "pet-edit" ? (
            <PetSettings onBack={() => setPage("explore")} />
          ): null}
          
        </>
      )}
    </div>
  );
}

export default App;
