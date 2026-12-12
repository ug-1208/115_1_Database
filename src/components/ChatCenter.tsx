import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseClient";

type ChatSummary = {
  chat_id: string;
  match_id: string;
  create_time: string;
  my_pet_id: string;
  other_pet_id: string;
  other_pet_name: string;
  other_pet_species: "DOG" | "CAT";
  other_pet_gender: string;
  other_pet_age: number | null;
  other_pet_breed: string;
  other_pet_region: string;
  last_message: string | null;
  last_message_time: string | null;
  last_sender_id: string | null;
  message_count: number;
};

type ChatMessage = {
  message_id: string;
  chat_id: string;
  sender_id: string;
  sender_name: string;
  is_mine: boolean;
  content: string;
  sent_time: string;
};

type ChatCenterProps = {
  initialChatId?: string | null;
};

export function ChatCenter({ initialChatId }: ChatCenterProps) {
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(
    initialChatId ?? null
  );
  // 手機版 RWD：控制顯示「列表」或「對話視窗」
  const [mobileShowRoom, setMobileShowRoom] = useState<boolean>(
    Boolean(initialChatId)
  );

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");

  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadChats = useCallback(async (silent = false) => {
    if (!silent) setLoadingChats(true);

    const { data, error } = await supabase.rpc("get_my_chats");

    if (error) {
      if (!silent) {
        setErrorMessage(
          error.message.includes("get_my_chats")
            ? "尚未在 Supabase 執行成員 D 的 SQL 腳本（sql/d_match_chat_rls_rpc.sql）"
            : error.message
        );
      }
      setChats([]);
    } else {
      const list = (data ?? []) as ChatSummary[];
      setChats(list);
      setSelectedChatId((prev) => {
        if (prev && list.some((c) => c.chat_id === prev)) return prev;
        return list[0]?.chat_id ?? null;
      });
    }

    if (!silent) setLoadingChats(false);
  }, []);

  useEffect(() => {
    if (initialChatId) {
      setSelectedChatId(initialChatId);
      setMobileShowRoom(true);
    }
  }, [initialChatId]);

  useEffect(() => {
    loadChats();
  }, [loadChats]);

  const loadMessages = useCallback(async (chatId: string, silent = false) => {
    if (!silent) setLoadingMessages(true);

    const { data, error } = await supabase.rpc("get_chat_messages", {
      p_chat_id: chatId,
    });

    if (error) {
      if (!silent) setErrorMessage(error.message);
    } else {
      setMessages((data ?? []) as ChatMessage[]);
    }

    if (!silent) setLoadingMessages(false);
  }, []);

  useEffect(() => {
    if (!selectedChatId) {
      setMessages([]);
      return;
    }

    loadMessages(selectedChatId);

    const channel = supabase
      .channel(`chat-room-${selectedChatId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "MESSAGE",
          filter: `Chat_id=eq.${selectedChatId}`,
        },
        () => {
          loadMessages(selectedChatId, true);
          loadChats(true);
        }
      )
      .subscribe();

    const timer = window.setInterval(() => {
      loadMessages(selectedChatId, true);
      loadChats(true);
    }, 3500);

    return () => {
      window.clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [selectedChatId, loadMessages, loadChats]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedChatId]);

  const activeChat = chats.find((c) => c.chat_id === selectedChatId) ?? null;

  async function handleSend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedChatId || !draft.trim() || sending) return;

    const text = draft.trim();
    setSending(true);
    setErrorMessage("");

    try {
      const { error } = await supabase.rpc("send_chat_message", {
        p_chat_id: selectedChatId,
        p_content: text,
      });

      if (error) throw error;

      setDraft("");
      await Promise.all([
        loadMessages(selectedChatId, true),
        loadChats(true),
      ]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "發送訊息時發生錯誤"
      );
    } finally {
      setSending(false);
    }
  }

  const formatClock = (iso: string | null) => {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleTimeString("zh-TW", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  };

  return (
    <section className="chat-center">
      <div className="section-header-row">
        <div>
          <h2>💬 專屬聊天室</h2>
          <p className="subtitle">與配對成功的毛孩飼主私訊約散步、聊相處習慣</p>
        </div>
      </div>

      {errorMessage && <p className="error-banner">{errorMessage}</p>}

      {loadingChats ? (
        <div className="swipe-placeholder">
          <div className="spinner-paw">💬</div>
          正在載入聊天室...
        </div>
      ) : chats.length === 0 ? (
        <div className="swipe-empty-card">
          <div className="empty-emoji">💌</div>
          <h3>目前還沒有開啟的聊天室</h3>
          <p>
            當雙方毛孩配對成功（accepted），系統就會自動在這裡建立專屬聊天室！
          </p>
        </div>
      ) : (
        <div
          className={`chat-layout ${
            mobileShowRoom ? "mobile-in-room" : "mobile-in-list"
          }`}
        >
          {/* 左側：聊天室清單 */}
          <aside className="chat-sidebar">
            <div className="chat-sidebar-header">
              配對好友列表（{chats.length}）
            </div>
            {chats.map((room) => {
              const isSelected = room.chat_id === selectedChatId;
              return (
                <button
                  type="button"
                  key={room.chat_id}
                  className={`chat-room-item ${isSelected ? "active" : ""}`}
                  onClick={() => {
                    setSelectedChatId(room.chat_id);
                    setMobileShowRoom(true);
                  }}
                >
                  <div
                    className={`chat-room-avatar ${
                      room.other_pet_species === "DOG" ? "bg-dog" : "bg-cat"
                    }`}
                  >
                    {room.other_pet_species === "DOG" ? "🐶" : "🐱"}
                  </div>
                  <div className="chat-room-info">
                    <div className="chat-room-top">
                      <strong>{room.other_pet_name}</strong>
                      <span className="chat-time">
                        {formatClock(room.last_message_time || room.create_time)}
                      </span>
                    </div>
                    <div className="chat-room-meta">
                      {room.other_pet_breed} · {room.other_pet_region}
                    </div>
                    <div className="chat-room-preview">
                      {room.last_message
                        ? room.last_sender_id === room.my_pet_id
                          ? `我：${room.last_message}`
                          : room.last_message
                        : "🎉 配對成功！快傳送第一則訊息吧"}
                    </div>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* 右側：對話視窗 */}
          <div className="chat-conversation">
            {activeChat ? (
              <>
                <header className="chat-header">
                  <button
                    type="button"
                    className="mobile-back-btn"
                    onClick={() => setMobileShowRoom(false)}
                  >
                    ← 列表
                  </button>
                  <div
                    className={`chat-header-avatar ${
                      activeChat.other_pet_species === "DOG"
                        ? "bg-dog"
                        : "bg-cat"
                    }`}
                  >
                    {activeChat.other_pet_species === "DOG" ? "🐶" : "🐱"}
                  </div>
                  <div className="chat-header-meta">
                    <h3>{activeChat.other_pet_name}</h3>
                    <span>
                      {activeChat.other_pet_breed} ·{" "}
                      {activeChat.other_pet_gender === "M" ? "公" : "母"}
                      {activeChat.other_pet_age !== null
                        ? ` · ${activeChat.other_pet_age}歲`
                        : ""}{" "}
                      · 📍 {activeChat.other_pet_region}
                    </span>
                  </div>
                </header>

                <div className="chat-messages-pane">
                  {loadingMessages ? (
                    <p className="chat-empty-hint">載入對話紀錄中...</p>
                  ) : messages.length === 0 ? (
                    <div className="chat-empty-hint">
                      <div className="empty-emoji">🐾</div>
                      <p>
                        你們已經成功配對囉！先打聲招呼，聊聊毛孩的個性與散步習慣吧～
                      </p>
                    </div>
                  ) : (
                    messages.map((msg) => (
                      <div
                        key={msg.message_id}
                        className={`message-row ${
                          msg.is_mine ? "mine" : "theirs"
                        }`}
                      >
                        <div className="message-bubble">
                          {!msg.is_mine && (
                            <div className="message-sender">
                              {msg.sender_name}
                            </div>
                          )}
                          <div className="message-text">{msg.content}</div>
                          <div className="message-time">
                            {formatClock(msg.sent_time)}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form className="chat-input-bar" onSubmit={handleSend}>
                  <input
                    type="text"
                    placeholder={`傳訊息給 ${activeChat.other_pet_name}...`}
                    value={draft}
                    maxLength={1000}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="primary-btn send-btn"
                    disabled={sending || !draft.trim()}
                  >
                    {sending ? "..." : "傳送 ➤"}
                  </button>
                </form>
              </>
            ) : (
              <div className="chat-empty-hint">請從左側選擇一個聊天室</div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
