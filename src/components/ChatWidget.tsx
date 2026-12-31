"use client";
import React, { Suspense, useEffect, useRef, useState } from "react";
import { injectGlobal } from "@emotion/css";
import { ChatConfig } from "../types";
import { loadVisitorId, createNewVisitorId } from "../lib/upload";
import { useChat } from "../hooks/useChat";
import { useChatStore } from "../store/chatStore";
import { SILENCE_MS } from "../waysai/turn";
import { FloatingButton } from "./FloatingButton";
import { ChatPanel } from "./ChatPanel";
import type { View } from "./ChatShell";
import { WaysAiProvider, useWaysAi } from "../waysai/controller";
import { useWaysAiStore } from "../waysai/store";

// The panel's contents load when the chat is first opened (see ChatShell).
const ChatShell = React.lazy(() => import("./ChatShell"));

export type ChatWidgetProps = {
  config: ChatConfig;
};

/*
 * Page and surface follow the V2 prototype: a grey page with white surfaces
 * (cards, bubbles) on it; dark mode keeps the surface lighter than the page.
 * good, warn and bad are the status tones; on-primary is the text on primary.
 */
const LIGHT_VARS = `
  --wds-bg: oklch(1 0 0);
  --wds-fg: oklch(0.145 0 0);
  --wds-muted: oklch(0.556 0 0);
  --wds-muted-bg: oklch(0.97 0 0);
  --wds-border: oklch(0.922 0 0);
  --wds-page: oklch(0.97 0.002 106);
  --wds-surface: oklch(1 0 0);
  --wds-on-primary: oklch(1 0 0);
  --wds-good: oklch(0.5 0.13 150);
  --wds-warn: oklch(0.52 0.12 70);
  --wds-bad: oklch(0.5054 0.1905 27.51);
`;

const DARK_VARS = `
  --wds-bg: oklch(0.145 0 0);
  --wds-fg: oklch(0.985 0 0);
  --wds-muted: oklch(0.708 0 0);
  --wds-muted-bg: oklch(0.205 0 0);
  --wds-border: oklch(1 0 0 / 10%);
  --wds-page: oklch(0.145 0 0);
  --wds-surface: oklch(0.205 0 0);
  --wds-on-primary: oklch(1 0 0);
  --wds-good: oklch(0.78 0.15 150);
  --wds-warn: oklch(0.82 0.13 80);
  --wds-bad: oklch(0.75 0.17 22);
`;

function buildPrimaryVars(color: string) {
  return `
    --wds-primary: ${color};
    --wds-primary-soft: color-mix(in oklch, ${color} 12%, transparent);
    --wds-primary-border: color-mix(in oklch, ${color} 40%, transparent);
  `;
}

const DEFAULT_PRIMARY = "oklch(0.5811 0.2268 259.15)";

function buildThemeStyle(
  theme: "light" | "dark" | "system",
  primaryColor: string,
) {
  const primary = buildPrimaryVars(primaryColor);

  if (theme === "light") {
    return `
      [data-wds-root] {
        ${LIGHT_VARS}
        ${primary}
      }
    `;
  }

  if (theme === "dark") {
    return `
      [data-wds-root] {
        ${DARK_VARS}
        ${primary}
      }
    `;
  }

  return `
    [data-wds-root] {
      ${LIGHT_VARS}
      ${primary}
    }
    @media (prefers-color-scheme: dark) {
      [data-wds-root] {
        ${DARK_VARS}
        --wds-primary-soft: color-mix(in oklch, ${primaryColor} 15%, transparent);
      }
    }
  `;
}

export const ChatWidget: React.FC<ChatWidgetProps> = ({ config }) => (
  <WaysAiProvider config={config}>
    <ChatWidgetInner config={config} />
  </WaysAiProvider>
);

const ChatWidgetInner: React.FC<ChatWidgetProps> = ({ config }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [view, setView] = useState<View>("home");
  const waysai = useWaysAi();
  const homeStatus = useWaysAiStore((s) => s.homeStatus);
  const hasWaysAiChat = useWaysAiStore((s) => !!s.home?.chat);
  const opener = useRef<HTMLElement | null>(null);

  const [visitorId, setVisitorId] = useState<string | undefined>(
    () => config.visitorId ?? loadVisitorId() ?? undefined,
  );

  const resetChat = useChatStore((s) => s.resetChat);

  const resolvedConfig: ChatConfig = {
    ...config,
    visitorId,
  };

  const hasHistory = !!visitorId || hasWaysAiChat;

  const {
    status,
    chatStatus,
    messages,
    error,
    sendMessage,
    sendFile,
    sendTyping,
    typingActor,
  } = useChat(resolvedConfig, (chatId) => void waysai.catchUp(chatId));

  // An answer being made that has gone quiet: read the chat again, so dots never stay for ever.
  const heardAt = useWaysAiStore((s) => s.turns.running?.heardAt ?? null);
  useEffect(() => {
    if (heardAt === null) return undefined;
    const t = setTimeout(() => void waysai.catchUp(), Math.max(0, heardAt + SILENCE_MS - Date.now()));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heardAt]);

  const isClosed = chatStatus === "RESOLVED" || chatStatus === "CLOSED";

  // Ask the server for WaysAI only once the chat is open and the socket has said who this is
  // (a member or a guest). Offline leaves it "idle": the next open or reconnect asks again.
  useEffect(() => {
    if (isOpen && status === "connected" && homeStatus === "idle") void waysai.loadHome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, status]);

  const open = () => {
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement ? active : null;
    setHasOpened(true);
    setIsOpen(true);
  };

  const close = () => {
    setIsOpen(false);
    const el = opener.current;
    opener.current = null;
    // After the panel is hidden, so the focus does not land inside it.
    requestAnimationFrame(() => {
      if (el && el.isConnected) el.focus();
    });
  };

  const handleNewConversation = () => {
    setView("chat");
    if (homeStatus === "ready") {
      // WaysAI keeps the person's chats under their own identity: a new chat, not a new visitor.
      void waysai.startNewChat().catch(() => useWaysAiStore.getState().announce("Could not start a new chat. Try again."));
      return;
    }
    const newId = createNewVisitorId();
    setVisitorId(newId);
    resetChat();
  };

  const handleContinueChat = () => {
    setView("chat");
  };

  useEffect(() => {
    const isMobile = window.innerWidth <= 480;
    if (isMobile) {
      document.body.style.overflow = isOpen ? "hidden" : "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  useEffect(() => {
    const theme = config.theme ?? "system";
    const primaryColor = config.primaryColor ?? DEFAULT_PRIMARY;
    const style = buildThemeStyle(theme, primaryColor);
    const el = document.createElement("style");
    el.setAttribute("data-wds-theme", "");
    el.textContent = style;
    document.head.appendChild(el);
    return () => {
      document.head.removeChild(el);
    };
  }, [config.theme, config.primaryColor]);

  return (
    <>
      <FloatingButton isOpen={isOpen} onToggle={() => (isOpen ? close() : open())} />

      <ChatPanel isOpen={isOpen} isExpanded={isExpanded} onClose={close}>
        {hasOpened && (
          <Suspense fallback={<div role="status" aria-live="polite" style={{ padding: 24, color: "var(--wds-muted)", fontSize: 13 }}>Loading chat...</div>}>
            <ChatShell
              view={view}
              config={config}
              messages={messages}
              hasHistory={hasHistory}
              isExpanded={isExpanded}
              status={status}
              error={error}
              isClosed={isClosed}
              typingActor={typingActor}
              onStartChat={handleNewConversation}
              onContinueChat={handleContinueChat}
              onBack={() => setView("home")}
              onExpand={() => setIsExpanded((p) => !p)}
              onClose={close}
              onSendText={sendMessage}
              onSendFile={sendFile}
              onTyping={sendTyping}
            />
          </Suspense>
        )}
      </ChatPanel>
    </>
  );
};

injectGlobal`
  [data-wds-root] * {
    box-sizing: border-box;
    text-align: left;
  }
`;