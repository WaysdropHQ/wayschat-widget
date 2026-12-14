import React from "react";
import type { ChatConfig, ChatMessage, SupportTypingActor } from "../types";
import { HomeScreen } from "./HomeScreen";
import { ChatScreen } from "./ChatScreen";

export type View = "home" | "chat";

type Props = {
  view: View;
  config: ChatConfig;
  messages: ChatMessage[];
  hasHistory: boolean;
  isExpanded: boolean;
  status: string;
  error: { code: number; message: string } | null;
  isClosed: boolean;
  typingActor: Exclude<SupportTypingActor, "USER"> | null;
  onStartChat: () => void;
  onContinueChat: () => void;
  onBack: () => void;
  onExpand: () => void;
  onClose: () => void;
  onSendText: (content: string) => void;
  onSendFile: (file: File, content?: string) => Promise<void>;
  onTyping: (isTyping: boolean) => void;
};

/**
 * Everything inside the open panel. It is a separate chunk: the bubble on every
 * page costs only the socket and the store, and this (cards, markdown, the
 * pad) loads when the chat is first opened.
 */
const ChatShell: React.FC<Props> = (p) =>
  p.view === "home" ? (
    <HomeScreen
      onStartChat={p.onStartChat}
      onContinueChat={p.onContinueChat}
      hasHistory={p.hasHistory}
      onExpand={p.onExpand}
      onClose={p.onClose}
      isExpanded={p.isExpanded}
      logo={p.config.logo}
      title={p.config.title}
      subtitle={p.config.subtitle}
    />
  ) : (
    <ChatScreen
      messages={p.messages}
      onSendText={p.onSendText}
      onSendFile={p.onSendFile}
      onTyping={p.onTyping}
      onBack={p.onBack}
      onExpand={p.onExpand}
      onClose={p.onClose}
      isExpanded={p.isExpanded}
      status={p.status}
      error={p.error}
      typingActor={p.typingActor}
      isClosed={p.isClosed}
      acceptedFileTypes={p.config.acceptedFileTypes}
    />
  );

export default ChatShell;
