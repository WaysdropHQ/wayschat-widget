import { useEffect, useCallback, useRef } from 'react'
import { createSocket, getSocket, getCurrentSocket, destroySocket } from '../lib/socket'
import { saveVisitorId, uploadFile } from '../lib/upload'
import { toChatMessage } from '../lib/attachments'
import { useChatStore } from '../store/chatStore'
import { useWaysAiStore } from '../waysai/store'
import { parseCardUpdates, parseStrip, parseTurnNews } from '../waysai/parse'
import { turnNews, turnWrote } from '../waysai/turn'
import type {
  ChatConfig,
  ConnectedPayload,
  SupportMessageSentPayload,
  SupportNewMessagePayload,
  SupportChatUpdatedPayload,
  SupportTypingServerPayload,
  SocketError,
  SupportSendMessageDTO,
  VisitorInfo,
  ChatStatus,
} from '../types'

/** A WaysAI event is for the open chat when its chatId is the support chat's or WaysAI's current one (or neither is known yet). */
const isCurrentChat = (chatId: unknown): boolean => {
  if (typeof chatId !== 'string') return false
  const known = [useChatStore.getState().chatId, useWaysAiStore.getState().home?.chat?.id].filter(
    (id): id is string => typeof id === 'string',
  )
  return known.length === 0 || known.includes(chatId)
}

/** An answer being made belongs on screen only when its chat is the one shown: not after another was opened. */
const isShownChat = (chatId: unknown): boolean => {
  const shown = useWaysAiStore.getState().shownChatId
  return shown === null ? isCurrentChat(chatId) : chatId === shown
}

const MAX_STREAMED_CHARS = 20_000

const RESOLVED_ACTIONS = new Set(['RESOLVED', 'AI_RESOLVED'])

/** `onMissed`: something of a chat may have been lost (its id when known), so it should be read again. */
export const useChat = (config: ChatConfig, onMissed?: (chatId?: string) => void) => {
  const missed = useRef(onMissed)
  missed.current = onMissed
  const {
    status,
    role,
    visitorId,
    chatId,
    chatStatus,
    messages,
    error,
    visitorInfo,
    typingActor,
    setStatus,
    setRole,
    setVisitorId,
    setChatId,
    setChatStatus,
    addMessage,
    setError,
    setVisitorInfo,
    setTypingActor,
    reset,
    resetChat,
  } = useChatStore()

  useEffect(() => {
    const socket = createSocket(config)

    setStatus('connecting')
    socket.connect()

    socket.on('connect', () => {
      setStatus('connected')
      setError(null)
    })

    socket.on('connected', (payload: ConnectedPayload) => {
      setStatus('connected')
      setError(null)
      setRole(payload.role)

      if (payload.role === 'VISITOR') {
        saveVisitorId(payload.visitorId)
        setVisitorId(payload.visitorId)
      }
    })

    socket.on('support-message-sent', (payload: SupportMessageSentPayload) => {
      setChatId(payload.chatId)
      setChatStatus(null)
      useWaysAiStore.getState().setShownChat(payload.chatId)
      addMessage(toChatMessage(payload.message))
    })

    socket.on('support-new-message', (payload: SupportNewMessagePayload) => {
      setChatId(payload.chatId)
      setChatStatus(null)
      setTypingActor(null)
      const message = toChatMessage(payload.message)
      // The finished reply replaces what was streamed under the same id.
      useWaysAiStore.getState().clearStreaming(message.id)
      useWaysAiStore.getState().setUnanswered(false)
      addMessage(message)
    })

    // What WaysAI is doing about an answer. An older server never sends it.
    socket.on('waysai-turn', (payload: unknown) => {
      const news = parseTurnNews(payload)
      if (!news || !isShownChat(news.chatId)) return
      const waysai = useWaysAiStore.getState()
      waysai.setTurns((t) => turnNews(t, news, Date.now()))
      waysai.setUnanswered(false)
      if (news.state === 'WORKING') setTypingActor(null)
      else {
        waysai.setStopProblem(null)
        waysai.clearStreaming(news.messageId)
        // The answer is sent before its end: without it here, it was missed.
        if (!useChatStore.getState().messages.some((m) => m.id === news.messageId)) missed.current?.(news.chatId)
      }
    })

    // The reply as it is written: `text` is all of the round being written, so a lost or repeated event does no harm.
    socket.on('waysai-delta', (payload: unknown) => {
      if (typeof payload !== 'object' || payload === null) return
      const { chatId, messageId, text } = payload as Record<string, unknown>
      if (typeof messageId !== 'string' || typeof text !== 'string' || !isShownChat(chatId)) return
      setTypingActor(null)
      const waysai = useWaysAiStore.getState()
      waysai.setStreaming(messageId, text.slice(0, MAX_STREAMED_CHARS))
      waysai.setTurns((t) => turnWrote(t, messageId, Date.now()))
      waysai.setUnanswered(false)
    })

    // Another device or a background change: cards are replaced by cardId when the rev is higher.
    socket.on('waysai-updated', (payload: unknown) => {
      if (typeof payload !== 'object' || payload === null) return
      const { chatId, cards, strip } = payload as Record<string, unknown>
      const waysai = useWaysAiStore.getState()
      if (isCurrentChat(chatId)) waysai.applyCards(parseCardUpdates(cards))
      const nextStrip = strip == null ? null : parseStrip(strip)
      if (nextStrip) waysai.setStrip(nextStrip)
    })

    socket.on('support-typing', (payload: SupportTypingServerPayload) => {
      // Ignore the visitor/user's own typing echo — we only render the other party.
      if (payload.actor === 'USER') return
      setTypingActor(payload.isTyping ? payload.actor : null)
    })

    socket.on('support-chat-updated', (payload: SupportChatUpdatedPayload) => {
      // Read the store, not the render-time `chatId`: this handler is bound
      // once per socket, so a captured value stays stale (null) for good.
      const currentChatId = useChatStore.getState().chatId
      if (currentChatId && payload.chat.id !== currentChatId) return

      if (RESOLVED_ACTIONS.has(payload.action)) {
        setChatStatus('RESOLVED')
      } else {
        setChatStatus(payload.chat.status as ChatStatus)
      }
    })

    socket.on('error', (err: SocketError) => {
      setError(err)
      setStatus('error')
    })

    socket.on('disconnect', (reason: string) => {
      setTypingActor(null)
      if (reason !== 'io client disconnect') {
        setStatus('connecting')
      }
    })

    socket.io.on('reconnect_attempt', () => {
      setStatus('connecting')
    })

    socket.io.on('reconnect', () => {
      setStatus('connected')
      setError(null)
      missed.current?.()
    })

    socket.io.on('reconnect_error', () => {
      setStatus('connecting')
    })

    return () => {
      destroySocket()
      reset()
      useWaysAiStore.getState().reset()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.serverUrl, config.token])

  const sendMessage = useCallback(
    (content: string, info?: VisitorInfo) => {
      const socket = getSocket(config)

      const dto: SupportSendMessageDTO = {
        content,
        externalId: `msg-${Date.now()}`,
        ...(info ?? visitorInfo
          ? {
              email: (info ?? visitorInfo)!.email,
              name: (info ?? visitorInfo)?.name,
              phone: (info ?? visitorInfo)?.phone,
            }
          : {}),
      }

      socket.emit('support-send-message', dto)
    },
    [config, visitorInfo]
  )

  const sendFile = useCallback(
    async (file: File, content?: string, info?: VisitorInfo) => {
      const url = await uploadFile(file, config)

      const socket = getSocket(config)

      const dto: SupportSendMessageDTO = {
        file: url,
        ...(content ? { content } : {}),
        externalId: `file-${Date.now()}`,
        ...(info ?? visitorInfo
          ? {
              email: (info ?? visitorInfo)!.email,
              name: (info ?? visitorInfo)?.name,
              phone: (info ?? visitorInfo)?.phone,
            }
          : {}),
      }

      socket.emit('support-send-message', dto)
    },
    [config, visitorInfo]
  )

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      const currentChatId = useChatStore.getState().chatId
      if (!currentChatId) return
      const socket = getCurrentSocket()
      if (!socket?.connected) return
      socket.emit('support-typing', { chatId: currentChatId, isTyping })
    },
    []
  )

  return {
    status,
    role,
    visitorId,
    chatId,
    chatStatus,
    messages,
    error,
    visitorInfo,
    typingActor,
    setVisitorInfo,
    sendMessage,
    sendFile,
    sendTyping,
    resetChat,
  }
}
