import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  KeyboardEvent,
} from "react";
import { css, keyframes } from "@emotion/css";
import { PlusMenu } from "../waysai/ui/Menus";
import { useReached } from "../waysai/ui/useReached";

const spin = keyframes`
  to { transform: rotate(360deg); }
`;

interface Props {
  onSendText: (content: string) => void;
  onSendFile: (file: File, content?: string) => Promise<void>;
  onTyping?: (isTyping: boolean) => void;
  disabled?: boolean;
  isClosed?: boolean;
  /** Accepted MIME types string e.g. "image/*,application/pdf". Defaults to common types. */
  acceptedFileTypes?: string;
  /** WaysAI is on: the + menu (attach and the server's actions) replaces the paperclip. */
  withMenu?: boolean;
  placeholder?: string;
  /** WaysAI is making an answer that can be stopped. */
  working?: { since: number; stopping: boolean } | null;
  onStop?: () => void;
  /** Why the last Stop did not go through. */
  problem?: string | null;
}

/** Stop takes Send's place once an answer has taken this long (contract 3.2). */
const STOP_AFTER_MS = 2000;

const DEFAULT_ACCEPT =
  "image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt";

const AUTO_GROW_MAX = 160; // px — textarea stops growing after this
const TYPING_IDLE_MS = 2500;

function autoGrow(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  const next = Math.min(el.scrollHeight, AUTO_GROW_MAX);
  el.style.height = `${next}px`;
}

export const ChatInput: React.FC<Props> = ({
  onSendText,
  onSendFile,
  onTyping,
  disabled,
  isClosed,
  acceptedFileTypes = DEFAULT_ACCEPT,
  withMenu,
  placeholder = "Type a message...",
  working,
  onStop,
  problem,
}) => {
  const [value, setValue] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // On touch devices the virtual keyboard's Enter key should insert a newline,
  // since there's no Shift+Enter affordance — sending is done via the button.
  const [isTouch, setIsTouch] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(pointer: coarse)");
    const update = () => setIsTouch(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  const isTypingRef = useRef(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onTypingRef = useRef(onTyping);
  useEffect(() => {
    onTypingRef.current = onTyping;
  }, [onTyping]);

  const clearIdleTimer = () => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  };

  const stopTyping = useCallback(() => {
    clearIdleTimer();
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingRef.current?.(false);
    }
  }, []);

  const bumpTyping = useCallback(() => {
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      onTypingRef.current?.(true);
    }
    clearIdleTimer();
    idleTimerRef.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  }, [stopTyping]);

  useEffect(() => {
    return () => {
      // Best-effort: tell the server we've stopped when the composer unmounts.
      stopTyping();
    };
  }, [stopTyping]);

  const isLocked = disabled || uploading || !!isClosed;

  const handleSend = useCallback(() => {
    const trimmed = value.trim();
    if ((!trimmed && !pendingFile) || isLocked) return;

    stopTyping();

    if (pendingFile) {
      setUploading(true);
      onSendFile(pendingFile, trimmed || undefined).finally(() => {
        setUploading(false);
        setPendingFile(null);
        setPendingPreview(null);
        setValue("");
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
        }
      });
    } else if (trimmed) {
      onSendText(trimmed);
      setValue("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    }

    textareaRef.current?.focus();
  }, [value, pendingFile, isLocked, onSendText, onSendFile, stopTyping]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // On touch devices, never hijack Enter — let it insert a newline.
    if (isTouch) return;
    if (e.key === "Enter" && e.shiftKey) {
      // Shift+Enter: insert newline, let textarea grow
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const next = e.target.value;
    setValue(next);
    autoGrow(e.target);
    if (isLocked) return;
    if (next.length === 0) {
      stopTyping();
    } else {
      bumpTyping();
    }
  };

  const handleBlur = () => {
    stopTyping();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPendingFile(file);

    // Only generate image previews; other types show file name
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = (ev) => setPendingPreview(ev.target?.result as string);
      reader.readAsDataURL(file);
    } else {
      setPendingPreview(null);
    }

    e.target.value = "";
  };

  const canSend = (value.trim() || pendingFile) && !isLocked;
  // Only while the box is empty: a typed message still sends, and waits its turn.
  const slow = useReached(working ? working.since + STOP_AFTER_MS : null);
  const canStop = slow && !value.trim() && !pendingFile;

  if (isClosed) {
    return (
      <div className={styles.closedBar}>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ flexShrink: 0, opacity: 0.6 }}
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        This conversation has been closed
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      {pendingFile && (
        <div className={styles.filePreview}>
          {pendingPreview ? (
            <img
              src={pendingPreview}
              alt="attachment"
              className={styles.previewImg}
            />
          ) : (
            <div className={styles.fileChip}>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              <span>{pendingFile.name}</span>
            </div>
          )}
          <button
            type="button"
            aria-label="Remove attachment"
            className={styles.removeFile}
            onClick={() => {
              setPendingFile(null);
              setPendingPreview(null);
            }}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      )}

      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}

      <div className={styles.inputRow}>
        {withMenu ? (
          <PlusMenu onAttach={() => fileInputRef.current?.click()} disabled={isLocked} />
        ) : (
          <button
            className={styles.attachBtn}
            onClick={() => fileInputRef.current?.click()}
            disabled={isLocked}
            type="button"
            aria-label="Attach a file"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
            </svg>
          </button>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept={acceptedFileTypes}
          className={styles.hiddenInput}
          onChange={handleFileChange}
        />

        <textarea
          ref={textareaRef}
          className={styles.textarea}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          placeholder={placeholder}
          aria-label="Message"
          disabled={isLocked}
          rows={1}
        />

        <button
          className={styles.sendBtn}
          onClick={(e) => {
            if (!canStop) return handleSend();
            if (working?.stopping) return;
            onStop?.();
            // The button goes when the answer ends: keep the keyboard in the chat.
            if (e.detail === 0 || !isTouch) textareaRef.current?.focus();
          }}
          disabled={!canStop && !canSend}
          type="button"
          aria-label={canStop ? "Stop WaysAI" : "Send message"}
          aria-disabled={(canStop && working?.stopping) || undefined}
          aria-busy={uploading || undefined}
        >
          {canStop ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="3" />
            </svg>
          ) : uploading ? (
            <span className={styles.spinner} />
          ) : (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="12" y1="19" x2="12" y2="5" />
              <polyline points="5 12 12 5 19 12" />
            </svg>
          )}
        </button>
      </div>

      {!isTouch && (
        <p className={styles.hint}>Enter to send · Shift+Enter for new line</p>
      )}
    </div>
  );
};

const styles = {
  wrapper: css`
    padding: 8px 12px 10px;
    border-top: 1px solid var(--wds-border);
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: var(--wds-bg);
    flex-shrink: 0;
  `,
  closedBar: css`
    padding: 14px 16px;
    border-top: 1px solid var(--wds-border);
    background: var(--wds-muted-bg);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-size: 12px;
    color: var(--wds-muted);
    flex-shrink: 0;
    text-align: center;
  `,
  filePreview: css`
    position: relative;
    width: fit-content;
    margin: 0 2px;
  `,
  previewImg: css`
    width: 72px;
    height: 72px;
    object-fit: cover;
    border-radius: 10px;
    border: 1px solid var(--wds-border);
    display: block;
  `,
  fileChip: css`
    display: flex;
    align-items: center;
    gap: 6px;
    background: var(--wds-muted-bg);
    border: 1px solid var(--wds-border);
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 12px;
    color: var(--wds-fg);
    max-width: 200px;
    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
  removeFile: css`
    position: absolute;
    top: -22px;
    right: -22px;
    width: 44px;
    height: 44px;
    background: none;
    color: var(--wds-bg);
    border: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    &::before {
      content: "";
      position: absolute;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: var(--wds-fg);
    }
    svg { position: relative; }
    &:focus-visible { outline: 2px solid var(--wds-primary); outline-offset: -4px; border-radius: 50%; }
  `,
  inputRow: css`
    display: flex;
    align-items: flex-end;
    gap: 2px;
    background: var(--wds-muted-bg);
    border: 1px solid var(--wds-border);
    border-radius: 14px;
    padding: 0 0 0 2px;
    transition: border-color 0.15s;
    &:focus-within {
      border-color: var(--wds-primary);
      background: var(--wds-bg);
    }
  `,
  attachBtn: css`
    background: none;
    border: none;
    cursor: pointer;
    color: var(--wds-muted);
    width: 44px;
    height: 44px;
    padding: 0;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: color 0.15s;
    &:hover:not(:disabled) {
      color: var(--wds-primary);
    }
    &:focus-visible { outline: 2px solid var(--wds-primary); outline-offset: 0; }
    &:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
  `,
  hiddenInput: css`
    display: none;
  `,
  textarea: css`
    flex: 1;
    resize: none;
    border: none;
    padding: 10px 0;
    font-size: 0.875rem;
    font-family: inherit;
    line-height: 1.5;
    background: transparent;
    color: var(--wds-fg);
    outline: none;
    overflow-y: auto;
    min-height: 44px;
    max-height: ${AUTO_GROW_MAX}px;
    &::placeholder {
      color: var(--wds-muted);
    }
    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `,
  sendBtn: css`
    background: var(--wds-primary);
    border: none;
    border-radius: 50%;
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    color: var(--wds-on-primary);
    flex-shrink: 0;
    transition: opacity 0.15s;
    &:focus-visible { outline: 2px solid var(--wds-primary); outline-offset: 2px; }
    &:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
    &:hover:not(:disabled) {
      opacity: 0.85;
    }
  `,
  spinner: css`
    width: 14px;
    height: 14px;
    border: 2px solid color-mix(in oklch, var(--wds-on-primary) 30%, transparent);
    border-top-color: var(--wds-on-primary);
    border-radius: 50%;
    animation: ${spin} 0.7s linear infinite;
    display: block;
  `,
  problem: css`
    margin: 0;
    padding: 0 4px;
    font-size: 12.5px;
    color: var(--wds-bad);
  `,
  hint: css`
    font-size: 10px;
    color: var(--wds-muted);
    margin: 0;
    text-align: center;
    opacity: 0.7;
  `,
};
