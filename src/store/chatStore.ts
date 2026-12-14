import { create } from 'zustand'
import type {
  ChatState,
  ChatMessage,
  ChatStatus,
  UserRole,
  SocketError,
  VisitorInfo,
  ConnectionStatus,
} from '../types'

type TypingActor = ChatState['typingActor']

type ChatActions = {
  setStatus: (status: ConnectionStatus) => void
  setRole: (role: UserRole) => void
  setVisitorId: (id: string) => void
  setChatId: (id: string) => void
  setChatStatus: (status: ChatStatus | null) => void
  addMessage: (message: ChatMessage) => void
  /** Replace the whole thread (opening, resuming or starting a chat). */
  setMessages: (messages: ChatMessage[]) => void
  /** Older messages from a page, put in front without duplicates. */
  prependMessages: (messages: ChatMessage[]) => void
  setError: (error: SocketError | null) => void
  setVisitorInfo: (info: VisitorInfo) => void
  setTypingActor: (actor: TypingActor) => void
  resetChat: () => void
  reset: () => void
}

const initialState: ChatState = {
  status: 'idle',
  role: null,
  visitorId: null,
  chatId: null,
  chatStatus: null,
  messages: [],
  error: null,
  visitorInfo: null,
  typingActor: null,
}

export const useChatStore = create<ChatState & ChatActions>((set) => ({
  ...initialState,

  setStatus: (status) => set({ status }),
  setRole: (role) => set({ role }),
  setVisitorId: (id) => set({ visitorId: id }),
  setChatId: (id) => set({ chatId: id }),
  setChatStatus: (chatStatus) => set({ chatStatus }),
  // A message can arrive twice (the socket echo and an action's result), and a
  // streamed reply is finalised with the same id: replace by id, don't repeat.
  addMessage: (message) =>
    set((state) => {
      const at = state.messages.findIndex((m) => m.id === message.id)
      if (at === -1) return { messages: [...state.messages, message] }
      const next = state.messages.slice()
      next[at] = message
      return { messages: next }
    }),
  setMessages: (messages) => set({ messages }),
  prependMessages: (older) =>
    set((state) => {
      const have = new Set(state.messages.map((m) => m.id))
      return { messages: [...older.filter((m) => !have.has(m.id)), ...state.messages] }
    }),
  setError: (error) => set({ error }),
  setVisitorInfo: (info) => set({ visitorInfo: info }),
  setTypingActor: (actor) => set({ typingActor: actor }),

  resetChat: () =>
    set((state) => ({
      ...initialState,
      visitorId: state.visitorId,
      role: state.role,
      status: state.status,
    })),

  reset: () => set(initialState),
}))