import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { css, keyframes } from "@emotion/css";
import { ChatMessage, SupportTypingActor } from "../types";
import { MessageBubble } from "./MessageBubble";
import { TypingBubble } from "./TypingBubble";
import { ChatInput } from "./ChatInput";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { useWaysAi } from "../waysai/controller";
import { latestCard, useWaysAiStore } from "../waysai/store";
import { answerAction } from "../waysai/ui/OtherCards";
import { checkRange, typedToScaled } from "../waysai/numbers";
import { askedBefore } from "../waysai/turn";
import { isPhone } from "../waysai/ui/usePhone";
import { WorkingLine } from "../waysai/ui/Working";
import type { QuestionCard } from "../waysai/types";
import { Icon } from "../waysai/ui/icons";
import { ProfileSwitcher, Suggestions } from "../waysai/ui/Menus";
import { StripView } from "../waysai/ui/Strip";
import { focusRing, ui } from "../waysai/ui/styles";

// Rarely-needed parts load when first used, not when the chat opens.
const InputTray = React.lazy(() => import("../waysai/ui/InputTray"));
const History = React.lazy(() => import("../waysai/ui/History"));

interface Props {
  messages: ChatMessage[];
  onSendText: (content: string) => void;
  onSendFile: (file: File, content?: string) => Promise<void>;
  onTyping: (isTyping: boolean) => void;
  onBack: () => void;
  onExpand: () => void;
  onClose: () => void;
  isExpanded: boolean;
  status: string;
  error: { code: number; message: string } | null;
  isClosed?: boolean;
  typingActor: Exclude<SupportTypingActor, "USER"> | null;
  acceptedFileTypes?: string;
}

/** The unanswered question (with something to type) in the newest WaysAI message, at its latest version. */
const openQuestion = (message: ChatMessage | undefined, cards: Parameters<typeof latestCard>[0]): QuestionCard | null => {
  for (const c of message?.cards ?? []) {
    const now = latestCard(cards, c);
    if (now.type === "QUESTION" && !now.answered && now.input) return now;
  }
  return null;
};

const reduceMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const useOnline = (): boolean => {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
};

/** The reply being written: shown until the finished message arrives under the same id. */
const StreamingBubbles: React.FC<{ messages: ChatMessage[] }> = ({ messages }) => {
  const streaming = useWaysAiStore((s) => s.streaming);
  const known = new Set(messages.map((m) => m.id));
  const ids = Object.keys(streaming).filter((id) => !known.has(id));
  if (ids.length === 0) return null;
  return (
    <>
      {ids.map((id) => (
        <div key={id} className={styles.streamRow} aria-hidden="true">
          <div className={styles.streamGroup}>
            <span className={styles.botLabel}>WaysAI</span>
            <div className={styles.streamBubble}>
              <MarkdownRenderer content={streaming[id] ?? ""} />
            </div>
          </div>
        </div>
      ))}
    </>
  );
};

export const ChatScreen: React.FC<Props> = ({
  messages,
  onSendText,
  onSendFile,
  onTyping,
  onBack,
  onExpand,
  onClose,
  isExpanded,
  status,
  error,
  isClosed,
  typingActor,
  acceptedFileTypes,
}) => {
  const waysai = useWaysAi();
  const homeStatus = useWaysAiStore((s) => s.homeStatus);
  const home = useWaysAiStore((s) => s.home);
  const tray = useWaysAiStore((s) => s.tray);
  const announcement = useWaysAiStore((s) => s.announcement);
  const streamingCount = useWaysAiStore((s) => Object.keys(s.streaming).length);
  const jumpTo = useWaysAiStore((s) => s.jumpTo);
  const shownChatId = useWaysAiStore((s) => s.shownChatId);
  const running = useWaysAiStore((s) => s.turns.running);
  const ended = useWaysAiStore((s) => s.turns.ended);
  const streaming = useWaysAiStore((s) => s.streaming);
  const stopProblem = useWaysAiStore((s) => s.stopProblem);
  const unanswered = useWaysAiStore((s) => s.unanswered);
  const isWaysAi = homeStatus === "ready";
  const online = useOnline();

  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const historyBtn = useRef<HTMLButtonElement>(null);
  const connected = status === "connected";
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [older, setOlder] = useState<"idle" | "loading" | "failed">("idle");
  const [spoken, setSpoken] = useState("");
  const seenLast = useRef<string | null>(null);
  const cards = useWaysAiStore((s) => s.cards);
  const lastBot = useMemo(() => [...messages].reverse().find((m) => m.senderRole === "BOT"), [messages]);
  const question = useMemo(() => openQuestion(lastBot, cards), [lastBot, cards]);
  // The answer can be here before its end is heard of.
  const working = running && !messages.some((m) => m.id === running.messageId) ? running : null;
  // "Try again" sends the words once more: under an answer that failed, or one that never came.
  const last = messages[messages.length - 1];
  const failed = last && !working && last.senderRole === "BOT" && ended[last.id]?.state === "FAILED" && ended[last.id]?.canRetry ? askedBefore(messages, last.id) : null;
  const unsaid = unanswered && last && !working && last.direction === "INBOUND" && !last.file ? last.content : null;
  const again = failed ?? unsaid ?? null;

  const smooth = (): ScrollBehavior => (reduceMotion() ? "auto" : "smooth");

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: smooth() });
  }, [messages, typingActor, streamingCount, tray, working?.words, again, unanswered]);

  // Say a new reply once, in the polite live region. The first load is not news.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last) return;
    if (seenLast.current === null) {
      seenLast.current = last.id;
      return;
    }
    if (seenLast.current === last.id) return;
    seenLast.current = last.id;
    if (last.senderRole === "BOT" && last.content) setSpoken(last.content.replace(/[*_`#>]/g, "").slice(0, 300));
    // A question that arrives live opens its answer tray (the keypad, the list). History does not.
    const asked = last.senderRole === "BOT" ? openQuestion(last, useWaysAiStore.getState().cards) : null;
    const action = asked ? answerAction(asked) : null;
    // Not on a phone: it would cover the chat before the person has read the question.
    if (action && !isPhone() && !useWaysAiStore.getState().tray) waysai.tap(action);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  // The strip's "jump": scroll to the message, load older ones when it isn't here yet.
  useEffect(() => {
    if (!jumpTo) return;
    let cancelled = false;
    setHistoryOpen(false);
    const find = () => document.getElementById(`wds-card-${jumpTo.cardId}`) ?? document.getElementById(`wds-msg-${jumpTo.messageId}`);
    const go = async () => {
      for (let tries = 0; tries < 4; tries++) {
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        const el = find();
        if (el) {
          el.scrollIntoView({ block: "center", behavior: smooth() });
          const msg = document.getElementById(`wds-msg-${jumpTo.messageId}`) ?? el;
          msg.focus({ preventScroll: true });
          el.animate?.([{ outline: "2px solid var(--wds-primary)", outlineOffset: "2px" }, { outline: "2px solid transparent", outlineOffset: "2px" }], { duration: reduceMotion() ? 1 : 1600 });
          return;
        }
        if (cancelled || !waysai.olderCursor()) break;
        await waysai.loadOlder().catch(() => undefined);
      }
      if (!cancelled) useWaysAiStore.getState().announce("That message is not in this chat any more.");
    };
    void go();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTo]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShowScrollBtn(el.scrollHeight - el.scrollTop - el.clientHeight > 80);
  };

  const loadOlder = useCallback(async () => {
    const el = scrollRef.current;
    const before = el ? el.scrollHeight : 0;
    setOlder("loading");
    try {
      await waysai.loadOlder();
      setOlder("idle");
      // Keep what the person was reading where it was.
      requestAnimationFrame(() => {
        if (el) el.scrollTop += el.scrollHeight - before;
      });
    } catch {
      setOlder("failed");
    }
  }, [waysai]);

  const closeHistory = () => {
    setHistoryOpen(false);
    requestAnimationFrame(() => historyBtn.current?.focus());
  };

  const sendText = (text: string) => {
    setHistoryOpen(false);
    useWaysAiStore.getState().setUnanswered(false);
    // With a question waiting, a typed answer that fits it goes to the question; anything else is a normal message.
    // So does one for a button that ran out: renewing it would lose the words.
    const accepts = question?.input && !waysai.expired(question.input.submit) ? question.input.accepts : undefined;
    if (question?.input && accepts?.type === "TEXT" && text.length <= accepts.maxLength) {
      void waysai.run(question.input.submit, { type: "TEXT", value: text });
      return;
    }
    if (question?.input && accepts?.type === "NUMBER" && accepts.rows.length === 0) {
      const scaled = typedToScaled(text.replace(/,/g, ""), accepts.scale);
      if (scaled !== null && checkRange(scaled, accepts.min, accepts.max) === "OK") {
        void waysai.run(question.input.submit, { type: "NUMBER", value: scaled });
        return;
      }
    }
    onSendText(text);
  };

  const showSuggestions = isWaysAi && messages.length === 0 && !historyOpen && !tray && (home?.suggestions.length ?? 0) > 0;
  const loading = homeStatus === "loading" && messages.length === 0;
  const switches = isWaysAi && !isClosed && (home?.profiles.length ?? 0) > 1;
  const dot = <span className={styles.statusDot(connected)} aria-hidden="true" />;

  return (
    <div
      className={styles.wrapper}
      onKeyDown={(e) => {
        // Escape closes history first; with nothing else open it falls through to the panel, which closes the chat.
        if (e.key === "Escape" && historyOpen && !tray) {
          e.stopPropagation();
          closeHistory();
        }
      }}
    >
      <div className={styles.header}>
        <button type="button" className={ui.iconBtn} onClick={onBack} aria-label="Back to home">
          <Icon name="back" size={18} />
        </button>

        <div className={styles.headerCenter}>
          <h2 className={switches ? ui.srOnly : styles.headerTitle}>{isWaysAi ? "WaysAI" : "Support"}</h2>
          {switches ? (
            <>
              <ProfileSwitcher title={<>WaysAI {dot}</>} />
              <span className={ui.srOnly}>{connected ? "Online" : "Connecting..."}</span>
            </>
          ) : isClosed ? (
            <span className={styles.closedPill}>Closed</span>
          ) : (
            <>
              {dot}
              <span className={styles.statusLabel}>{connected ? "Online" : "Connecting..."}</span>
            </>
          )}
        </div>

        {isWaysAi && (
          <>
            <button
              ref={historyBtn}
              type="button"
              className={ui.iconBtn}
              aria-label="Chat history"
              aria-pressed={historyOpen}
              onClick={() => (historyOpen ? closeHistory() : setHistoryOpen(true))}
            >
              <Icon name="history" size={18} />
            </button>
            <button
              type="button"
              className={ui.iconBtn}
              aria-label="New chat"
              onClick={() => {
                setHistoryOpen(false);
                void waysai.startNewChat().catch(() => useWaysAiStore.getState().announce("Could not start a new chat. Try again."));
              }}
            >
              <Icon name="new-chat" size={18} />
            </button>
          </>
        )}
        <button type="button" className={`${ui.iconBtn} ${styles.expandBtn}`} onClick={onExpand} aria-label={isExpanded ? "Make the chat smaller" : "Make the chat larger"}>
          <Icon name={isExpanded ? "collapse" : "expand"} size={16} />
        </button>
        <button type="button" className={ui.iconBtn} onClick={onClose} aria-label="Close chat">
          <Icon name="close" size={18} />
        </button>
      </div>

      {!online && (
        <div className={styles.offline} role="status">
          You are offline. Buttons and messages will work again when you are back online.
        </div>
      )}

      {historyOpen ? (
        <div className={styles.messagesWrap}>
          <Suspense fallback={<div className={styles.emptyState}>Loading...</div>}>
            <History currentId={shownChatId ?? home?.chat?.id ?? null} onDone={closeHistory} />
          </Suspense>
        </div>
      ) : (
        <div className={styles.messagesWrap}>
          <div
            className={styles.messages}
            ref={scrollRef}
            onScroll={handleScroll}
            role="log"
            aria-label="Conversation"
            aria-live="off"
            aria-busy={loading}
          >
            {error && <div className={styles.errorBanner} role="alert">{error.message}</div>}
            {isWaysAi && waysai.olderCursor() && (
              <button type="button" className={`${ui.btn("DEFAULT")} ${styles.older}`} disabled={older === "loading"} onClick={() => void loadOlder()}>
                {older === "failed" ? "Could not load. Try again" : older === "loading" ? "Loading..." : "Show earlier messages"}
              </button>
            )}
            {loading && (
              <div aria-hidden="true">
                <div className={styles.skeleton(60)} />
                <div className={styles.skeleton(36)} />
              </div>
            )}
            {messages.length === 0 && connected && !isClosed && !loading && (
              <div className={styles.emptyState}>
                <p>{isWaysAi ? "Ask WaysAI anything, or pick a suggestion below." : "Send a message to start the conversation."}</p>
              </div>
            )}
            {messages.map((msg) => (
              <MessageBubble key={msg.id} message={msg} />
            ))}
            <StreamingBubbles messages={messages} />
            {working && (working.atWork || !streaming[working.messageId]) && <WorkingLine turn={working} />}
            {typingActor && !isClosed && streamingCount === 0 && !working && <TypingBubble actor={typingActor} />}
            {unsaid && (
              <p className={styles.noAnswer} role="status">
                No answer yet.
              </p>
            )}
            {again && !isClosed && (
              <button type="button" className={styles.again(!!failed)} disabled={!connected} onClick={() => onSendText(again)}>
                Try again
              </button>
            )}
            <div ref={bottomRef} />
          </div>

          {showScrollBtn && (
            <button type="button" className={styles.scrollBtn} aria-label="Jump to the latest message" onClick={() => bottomRef.current?.scrollIntoView({ behavior: smooth() })}>
              <Icon name="chevron" size={16} />
            </button>
          )}
        </div>
      )}

      {tray && (
        <Suspense fallback={null}>
          <InputTray />
        </Suspense>
      )}
      {isWaysAi && !tray && !historyOpen && <StripView />}
      {showSuggestions && <Suggestions actions={home?.suggestions ?? []} />}

      <ChatInput
        onSendText={sendText}
        onSendFile={onSendFile}
        onTyping={onTyping}
        isClosed={isClosed}
        acceptedFileTypes={acceptedFileTypes}
        withMenu={isWaysAi}
        placeholder={isWaysAi ? (question || tray ? "Type your answer" : "Ask WaysAI") : undefined}
        working={working?.canStop ? working : null}
        onStop={() => void waysai.stop()}
        problem={working ? stopProblem : null}
      />

      <div className={ui.srOnly} role="status" aria-live="polite" aria-atomic="true">
        {announcement || spoken}
      </div>
    </div>
  );
};

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
`;

const styles = {
  wrapper: css`
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--wds-page);
    color: var(--wds-fg);
  `,
  header: css`
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 6px 8px 6px 6px;
    background: var(--wds-bg);
    border-bottom: 1px solid var(--wds-border);
    flex-shrink: 0;
  `,
  headerCenter: css`
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    padding-left: 4px;
  `,
  headerTitle: css`
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 700;
    color: var(--wds-fg);
  `,
  statusDot: (connected: boolean) => css`
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    background: ${connected ? "var(--wds-good)" : "var(--wds-warn)"};
    animation: ${connected ? "none" : `${pulse} 1.2s ease-in-out infinite`};
    @media (prefers-reduced-motion: reduce) { animation: none; }
  `,
  statusLabel: css`
    font-size: 11px;
    color: var(--wds-muted);
    white-space: nowrap;
  `,
  closedPill: css`
    font-size: 10px;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 99px;
    background: var(--wds-muted-bg);
    color: var(--wds-muted);
    border: 1px solid var(--wds-border);
    letter-spacing: 0.03em;
  `,
  expandBtn: css`
    @media (max-width: 480px) {
      display: none;
    }
  `,
  offline: css`
    flex-shrink: 0;
    padding: 8px 14px;
    font-size: 12.5px;
    text-align: center;
    color: var(--wds-warn);
    background: color-mix(in oklch, var(--wds-warn) 14%, var(--wds-bg));
    border-bottom: 1px solid var(--wds-border);
  `,
  messagesWrap: css`
    flex: 1;
    position: relative;
    overflow: hidden;
    min-height: 0;
  `,
  messages: css`
    position: absolute;
    inset: 0;
    overflow-y: auto;
    padding: 16px 14px 20px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  `,
  older: css`
    align-self: center;
    flex-shrink: 0;
  `,
  errorBanner: css`
    background: color-mix(in oklch, var(--wds-bad) 12%, var(--wds-bg));
    color: var(--wds-bad);
    border: 1px solid color-mix(in oklch, var(--wds-bad) 30%, transparent);
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 12px;
    text-align: center;
  `,
  emptyState: css`
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--wds-muted);
    font-size: 13px;
    text-align: center;
    padding: 40px 20px;
  `,
  skeleton: (h: number) => css`
    height: ${h}px;
    width: 70%;
    margin-bottom: 10px;
    border-radius: 16px;
    background: var(--wds-surface);
    @media (prefers-reduced-motion: no-preference) { animation: ${pulse} 1.2s ease-in-out infinite; }
  `,
  scrollBtn: css`
    position: absolute;
    bottom: 12px;
    left: 50%;
    transform: translateX(-50%);
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--wds-surface);
    border: 1px solid var(--wds-border);
    color: var(--wds-muted);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: 0 2px 8px color-mix(in oklch, var(--wds-fg) 14%, transparent);
    &:hover { color: var(--wds-primary); border-color: var(--wds-primary); }
    ${focusRing}
  `,
  noAnswer: css`
    margin: 0;
    flex-shrink: 0;
    font-size: 12.5px;
    color: var(--wds-muted);
    text-align: right;
  `,
  again: (underAnswer: boolean) => css`
    flex-shrink: 0;
    align-self: ${underAnswer ? "flex-start" : "flex-end"};
    min-height: 44px;
    padding: 0 4px;
    margin-top: -6px;
    border: none;
    background: none;
    color: var(--wds-primary);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    &:disabled { opacity: 0.5; cursor: default; }
    ${focusRing}
  `,
  botLabel: css`
    font-size: 10px;
    color: var(--wds-muted);
    padding: 0 4px;
    font-weight: 500;
    letter-spacing: 0.03em;
  `,
  streamRow: css`display: flex; width: 100%; justify-content: flex-start;`,
  streamGroup: css`display: flex; flex-direction: column; gap: 4px; max-width: 78%; align-items: flex-start;`,
  streamBubble: css`
    border-radius: 16px;
    border-top-left-radius: 4px;
    padding: 10px 14px;
    word-break: break-word;
    background: var(--wds-surface);
    border: 1px solid var(--wds-border);
    color: var(--wds-fg);
  `,
};
