import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  X,
  Send,
  Trash2,
  ExternalLink,
  Mail,
  Phone,
  Loader2,
} from "lucide-react";
import {
  getBehaviorProfile,
  getSuggestedQuestions,
  recordPageVisit,
  recordUserClick,
  recordUserSearch,
} from "./behaviorTracker";
import { answerQuestion } from "./expertEngine";
import type { ChatMessage, SyncStatus, UserBehaviorProfile } from "./types";
import { websiteCrawler } from "./websiteCrawler";

function formatMessageText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-bold text-[#2D1347]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const CHAT_STORAGE_PREFIX = "thtt_ai_chat_history_v1_";

function getChatStorageKey(): string {
  try {
    const userId = localStorage.getItem("userId") || localStorage.getItem("email") || "guest";
    return `${CHAT_STORAGE_PREFIX}${userId}`;
  } catch {
    return `${CHAT_STORAGE_PREFIX}guest`;
  }
}

const THTTAIAssistance: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = sessionStorage.getItem(getChatStorageKey());
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [isAnswering, setIsAnswering] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(websiteCrawler.getStatus());
  const [behavior, setBehavior] = useState<UserBehaviorProfile>(() => getBehaviorProfile());

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const replyTimerRef = useRef<number | null>(null);

  // Initialize Vector DB + periodic website crawler once on mount
  useEffect(() => {
    const unsub = websiteCrawler.subscribe(setSyncStatus);
    void websiteCrawler.initialize();
    return () => {
      unsub();
      websiteCrawler.stopAutoSync();
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
      }
    };
  }, []);

  // Track user navigation behavior & index current page DOM
  useEffect(() => {
    const updated = recordPageVisit(location.pathname);
    setBehavior(updated);

    const timer1 = window.setTimeout(() => {
      websiteCrawler.indexCurrentPageDom(location.pathname);
    }, 800);
    const timer2 = window.setTimeout(() => {
      websiteCrawler.indexCurrentPageDom(location.pathname);
    }, 2500);

    return () => {
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
    };
  }, [location.pathname]);

  // Track user clicks & searches across the website for behavior-based suggestions
  useEffect(() => {
    const isInsideWidget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(target.closest('[data-thtt-ai-widget="true"]'));
    };

    const handleGlobalClick = (e: MouseEvent) => {
      if (isInsideWidget(e.target) || !(e.target instanceof Element)) return;
      const actionable = e.target.closest("a, button, [role='button'], [data-ai-topic], article, .cursor-pointer");
      if (!actionable) return;
      const heading = actionable.querySelector("h1, h2, h3, h4")?.textContent;
      const rawLabel =
        actionable.getAttribute("data-ai-topic") ||
        actionable.getAttribute("aria-label") ||
        heading ||
        actionable.textContent ||
        "";
      const clean = rawLabel.replace(/\s+/g, " ").trim();
      if (clean.length >= 3 && clean.length <= 70) {
        setBehavior(recordUserClick(clean));
      }
    };

    let searchTimer: number | null = null;
    const handleGlobalInput = (e: Event) => {
      if (isInsideWidget(e.target) || !(e.target instanceof HTMLInputElement)) return;
      const inputEl = e.target;
      const isSearchField =
        inputEl.type === "search" ||
        /search|find|destination|country|package|where/i.test(
          `${inputEl.name} ${inputEl.id} ${inputEl.placeholder}`
        );
      if (!isSearchField) return;
      const val = inputEl.value.trim();
      if (val.length < 3) return;
      if (searchTimer !== null) window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(() => {
        setBehavior(recordUserSearch(val));
      }, 650);
    };

    document.addEventListener("click", handleGlobalClick, true);
    document.addEventListener("input", handleGlobalInput, true);
    return () => {
      document.removeEventListener("click", handleGlobalClick, true);
      document.removeEventListener("input", handleGlobalInput, true);
      if (searchTimer !== null) window.clearTimeout(searchTimer);
    };
  }, []);

  // Persist individual user's chat history in sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(getChatStorageKey(), JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isAnswering, isOpen]);

  // Focus input when popup opens & refresh behavior profile
  useEffect(() => {
    if (isOpen) {
      setBehavior(getBehaviorProfile());
      window.setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [isOpen]);

  const suggestedQuestions = getSuggestedQuestions(behavior);

  const handleSend = (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || isAnswering) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: "user",
      text: query,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput("");
    setIsAnswering(true);

    const delayMs = 1100 + Math.floor(Math.random() * 600); // 1.1s - 1.7s natural loading
    const historySnapshot = [...messages, userMsg];
    replyTimerRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          await Promise.race([
            websiteCrawler.ensureReady(),
            new Promise((resolve) => window.setTimeout(resolve, 2500)),
          ]);
          const replyData = answerQuestion(query, behavior, historySnapshot);
          const botMsg: ChatMessage = {
            id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            ...replyData,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, botMsg]);
        } catch {
          setMessages((prev) => [
            ...prev,
            {
              id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              role: "assistant",
              text: "I ran into a temporary issue while checking the latest data. Please try asking again, or contact us at **+977-9851420882** / **triphimalayatt@gmail.com**.",
              showContactFallback: true,
              timestamp: Date.now(),
            },
          ]);
        } finally {
          setIsAnswering(false);
          replyTimerRef.current = null;
        }
      })();
    }, delayMs);
  };

  return (
    <div className="print:hidden" data-thtt-ai-widget="true">
      {/* ── POPUP ASK BAR / EXPERT ASSISTANT WINDOW ── */}
      {isOpen && (
        <div
          className="fixed bottom-40 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[400px] max-h-[70vh] bg-white rounded-2xl shadow-2xl border border-purple-100 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
          role="dialog"
          aria-label="Trip Himalaya AI Assistance"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#2D1347] via-[#431868] to-[#E11D48] text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center min-w-0">
              <h3 className="text-sm font-extrabold truncate">THTT Assistance</h3>
            </div>

            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  title="Clear conversation"
                  className="p-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer"
                  aria-label="Clear chat"
                >
                  <Trash2 size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close"
                className="p-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer"
                aria-label="Close AI assistant"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Messages & Suggested Questions */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-gray-50/70 min-h-[260px] max-h-[52vh]">
            {/* Suggested Questions */}
            {messages.length === 0 && (
              <div className="space-y-1.5">
                {suggestedQuestions.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="w-full text-left text-xs bg-white hover:bg-pink-50/80 text-[#2D1347] hover:text-[#E11D48] border border-gray-200 hover:border-pink-300 rounded-xl px-3 py-2 font-medium transition-all cursor-pointer shadow-2xs"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Chat History */}
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line shadow-2xs ${
                    msg.role === "user"
                      ? "bg-[#2D1347] text-white rounded-br-sm"
                      : "bg-white text-gray-700 border border-gray-200/80 rounded-bl-sm"
                  }`}
                >
                  {msg.role === "user" ? msg.text : formatMessageText(msg.text)}

                  {/* Website Source Links */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-gray-100 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        From Website:
                      </p>
                      {msg.sources.map((src, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            const targetUrl = src.url || "/";
                            if (location.pathname !== targetUrl) {
                              navigate(targetUrl);
                            }
                            window.scrollTo({ top: 0, behavior: "smooth" });
                            setIsOpen(false);
                          }}
                          className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-purple-50/60 hover:bg-pink-50 border border-purple-100 hover:border-pink-200 transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-[#2D1347] truncate">
                              {src.title}
                            </p>
                            <p className="text-[10px] text-gray-500 truncate">
                              {[src.category, src.price, src.duration].filter(Boolean).join(" • ")}
                            </p>
                          </div>
                          <ExternalLink size={12} className="text-[#E11D48] flex-shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Contact Fallback Quick Links */}
                  {msg.showContactFallback && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <a
                        href="tel:+9779851420882"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-[#2D1347] text-[11px] font-semibold"
                      >
                        <Phone size={11} /> +977-9851420882
                      </a>
                      <a
                        href="mailto:triphimalayatt@gmail.com"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-[#2D1347] text-[11px] font-semibold"
                      >
                        <Mail size={11} /> triphimalayatt@gmail.com
                      </a>
                    </div>
                  )}

                </div>
              </div>
            ))}

            {/* 1-2s Loading Indicator Bubble */}
            {isAnswering && (
              <div className="flex items-start">
                <div className="bg-white text-gray-600 border border-gray-200/80 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs shadow-2xs flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin text-[#E11D48]" />
                  <span className="font-medium text-gray-500">Answering...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Ask Question Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 bg-white border-t border-gray-200 flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for any information..."
              className="flex-1 text-xs bg-gray-100 focus:bg-white border border-transparent focus:border-[#E11D48] rounded-xl px-3 py-2.5 text-gray-800 placeholder-gray-400 outline-none transition"
            />
            <button
              type="submit"
              disabled={!input.trim() || isAnswering}
              aria-label="Send question"
              className="w-9 h-9 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] disabled:bg-gray-300 text-white flex items-center justify-center transition cursor-pointer flex-shrink-0"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      )}

      {/* ── FLOATING ICON AT MARKED BOTTOM-RIGHT POSITION ── */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Ask THTT AI Assistance"
        title="Ask THTT AI Assistance"
        className="fixed bottom-4 right-3 md:bottom-12 md:right-5 z-50 w-[72px] h-[72px] md:w-28 md:h-28 bg-transparent hover:scale-110 active:scale-95 transition-all cursor-pointer flex items-center justify-center"
      >
        <img
          src="/Ask_THTT_Assistance.png"
          alt="Ask THTT Assistance"
          className="w-full h-full object-contain drop-shadow-2xl"
        />
      </button>
    </div>
  );
};

export default THTTAIAssistance;
