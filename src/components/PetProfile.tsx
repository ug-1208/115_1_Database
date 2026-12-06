import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import { Onboarding } from "./Onboarding";

type PetProfileProps = {
  onCreated: () => void;
};

// 已有 USER 但尚無 PET 時顯示；若寵物其實已建立（OwnerProfile 流程剛完成）就直接跳過。
export function PetProfile({ onCreated }: PetProfileProps) {
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        const { data: pet } = await supabase
          .from("PET")
          .select("Pet_id")
          .eq("User_id", data.user.id)
          .maybeSingle();
        if (pet && !cancelled) {
          onCreated();
          return;
        }
      }
      if (!cancelled) setChecking(false);
    }
    check();
    return () => {
      cancelled = true;
    };
  }, []);

  if (checking) return <p>載入中...</p>;
  return <Onboarding includeOwner={false} onDone={onCreated} />;
}
