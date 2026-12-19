import { useState, FormEvent, ChangeEvent } from "react";
import { supabase } from "../supabaseClient";
import "./Onboarding.css";

// 把 Supabase 驗證錯誤轉成中文，並區分註冊與登入的失敗原因
function authErrorMessage(
  error: { code?: string; message: string },
  mode: "signUp" | "signIn"
) {
  switch (error.code) {
    case "user_already_exists":
    case "email_exists":
      return "此 Email 已經註冊過了，請改用登入";
    case "invalid_credentials":
      return "Email 或密碼錯誤，請再確認一次";
    case "email_not_confirmed":
      return "此 Email 尚未驗證，請先到信箱點擊驗證連結";
    case "weak_password":
      return "密碼強度不足，請至少使用 6 個字元";
    case "validation_failed":
    case "email_address_invalid":
      return "Email 格式不正確";
    case "signup_disabled":
      return "目前暫不開放註冊";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "操作太頻繁，請稍後再試";
  }
  return mode === "signUp"
    ? "註冊失敗，請稍後再試"
    : "登入失敗，請稍後再試";
}

export const Auth = () => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(true);

  const showError = (text: string) => {
    setIsError(true);
    setMessage(text);
  };
  const showSuccess = (text: string) => {
    setIsError(false);
    setMessage(text);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");

    if (isSignUp) {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
      });
      if (signUpError) {
        console.error("Error signing up:", signUpError.message);
        showError(authErrorMessage(signUpError, "signUp"));
        return;
      }
      // 已開啟信箱驗證時，Supabase 對已註冊的 Email 不會回錯誤，
      // 而是回傳 identities 為空的使用者，需自行判斷
      if (data.user && data.user.identities?.length === 0) {
        showError("此 Email 已經註冊過了，請改用登入");
        return;
      }
      // If "Confirm email" is on, Supabase does not sign you in yet.
      if (!data.session) {
        showSuccess("註冊成功！請到信箱點擊驗證連結後，再回來登入。");
      }
    } else {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) {
        console.error("Error signing in:", signInError.message);
        showError(authErrorMessage(signInError, "signIn"));
        return;
      }
    }
  };

  return (
    <div className="ob-screen">
      <h2 className="ob-hero">
        <span>寵物</span>交友
      </h2>
      <p className="ob-auth-sub">
        以寵物為主的交友 APP・
        {isSignUp ? "建立帳號，幫毛孩找朋友" : "歡迎回來！"}
      </p>
      <form onSubmit={handleSubmit} className="ob-auth-form">
        <input
          className="ob-input"
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setEmail(e.target.value)
          }
        />
        <input
          className="ob-input"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setPassword(e.target.value)
          }
        />
        <button type="submit" className="ob-next">
          {isSignUp ? "Sign Up" : "Sign In"}
        </button>
      </form>
      {message && (
        <p
          className={`ob-auth-msg ${isError ? "error" : "success"}`}
          role={isError ? "alert" : "status"}
        >
          {message}
        </p>
      )}
      <button
        type="button"
        className="ob-auth-switch"
        onClick={() => {
          setIsSignUp(!isSignUp);
          setMessage("");
        }}
      >
        {isSignUp ? "已有帳號？登入" : "還沒有帳號？註冊"}
      </button>
    </div>
  );
};
