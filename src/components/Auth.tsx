import { useState, FormEvent, ChangeEvent } from "react";
import { supabase } from "../supabaseClient";
import "./Onboarding.css";

export const Auth = () => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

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
        setMessage("Error signing up: " + signUpError.message);
        return;
      }
      // If "Confirm email" is on, Supabase does not sign you in yet.
      if (!data.session) {
        setMessage("Sign-up successful. Please check your email to confirm your account, then sign in.");
      }
    } else {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) {
        console.error("Error signing in:", signInError.message);
        setMessage("Error signing in: " + signInError.message);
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
      {message && <p className="ob-auth-msg">{message}</p>}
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
