import React, { createContext, useContext, useMemo, useRef } from 'react'
import { v4 as uuid } from 'uuid'
import { useChatStore } from '../store/chatStore'
import { createWaysAiApi, WaysAiApiError, type ActionResult, type ChatPage, type WaysAiApi } from './api'
import { askAfterRenew, pastDue } from './fresh'
import { openLink } from './links'
import { useWaysAiStore } from './store'
import { turnLost, turnStopping } from './turn'
import type { Action, ActionValue, ChatSummary } from './types'
import type { ChatConfig, ChatMessage } from '../types'

/**
 * Everything a card can do. Components never talk to the network: they call
 * `tap` (a button was pressed) or `run` (the person answered what it asked).
 */
export type WaysAiController = {
  api: WaysAiApi
  /** A button was pressed: runs, opens a screen, or opens the tray to ask first. One that ran out is renewed instead. */
  tap: (action: Action, value?: ActionValue) => void
  /** Sends an action with the person's answer. Resolves true when the server accepted it. */
  run: (action: Action, value: ActionValue | null) => Promise<boolean>
  /** Past its `expiresAt` and not renewed here: it is renewed before anything is done. */
  expired: (action: Action) => boolean
  /** Stops the answer being made. */
  stop: () => Promise<void>
  /** Reads the chat again: an answer went quiet or was missed, or the connection came back. */
  catchUp: (chatId?: string) => Promise<void>
  loadHome: () => Promise<void>
  /** Asks the server again (after the current chat was deleted). */
  refresh: () => Promise<void>
  switchProfile: (profileId: string) => Promise<void>
  startNewChat: () => Promise<void>
  openChat: (chat: ChatSummary, makeCurrent: boolean) => Promise<void>
  loadOlder: () => Promise<void>
  olderCursor: () => string | null
  closeTray: () => void
}

const Ctx = createContext<WaysAiController | null>(null)

export const useWaysAi = (): WaysAiController => {
  const c = useContext(Ctx)
  if (!c) throw new Error('useWaysAi must be used inside <WaysAiProvider>')
  return c
}

/** How a tap on the server ended. */
type Ran = 'OK' | 'EXPIRED' | 'FAILED'

/** What renewing a button gave. `OLD`: this server has no renewing, the button goes as it is. */
type Renewed =
  | { readonly kind: 'FRESH'; readonly action: Action }
  | { readonly kind: 'GONE' | 'OLD' | 'FAILED' }

/** The messages that are the person's own words end a thread that is still waiting. */
const waitingOnUs = (messages: readonly ChatMessage[]): boolean => messages[messages.length - 1]?.direction === 'INBOUND'

const plainText = (m: ChatMessage): string => (m.content ?? '').replace(/[*_`#>]/g, '').trim()

/** Puts a server page's messages together with any that arrived on the socket while it loaded. O(n log n). */
const mergeMessages = (page: ChatMessage[], local: ChatMessage[]): ChatMessage[] => {
  const have = new Set(page.map((m) => m.id))
  const all = [...page, ...local.filter((m) => !have.has(m.id))]
  return all.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
}

export const WaysAiProvider: React.FC<{
  config: ChatConfig
  /** The widget is open: the first time this is true, home is fetched. */
  children: React.ReactNode
}> = ({ config, children }) => {
  const configRef = useRef(config)
  configRef.current = config
  const keys = useRef(new Map<string, string>())
  const cursor = useRef<string | null>(null)
  const returnFocus = useRef<HTMLElement | null>(null)

  const controller = useMemo<WaysAiController>(() => {
    const store = useWaysAiStore
    const chat = useChatStore
    const api = createWaysAiApi(
      {
        get apiUrl() { return configRef.current.apiUrl },
        get token() { return configRef.current.token },
        get webSession() { return configRef.current.webSession },
      },
      {
        getProfileId: () => store.getState().profileId,
        isGuest: () => chat.getState().role !== 'USER' && chat.getState().role !== 'ADMIN',
        getVisitorId: () => chat.getState().visitorId ?? configRef.current.visitorId ?? null,
      },
    )

    const apply = (result: ActionResult): void => {
      const s = store.getState()
      for (const m of result.messages) chat.getState().addMessage(m)
      s.applyCards(result.cards)
      if (result.strip) s.setStrip(result.strip)
      const last = [...result.messages].reverse().find((m) => m.senderRole === 'BOT')
      if (last) s.announce(plainText(last).slice(0, 300))
    }

    const showPage = (page: ChatPage, replace: boolean): void => {
      const s = store.getState()
      s.resetThread()
      store.getState().setShownChat(page.chat?.id ?? null)
      chat.getState().setMessages(replace ? page.messages : mergeMessages(page.messages, chat.getState().messages))
      cursor.current = page.nextCursor
    }

    const expired = (action: Action): boolean => pastDue(action, Date.now()) && !(action.id in store.getState().renewed)

    const run = async (action: Action, value: ActionValue | null): Promise<Ran> => {
      const s = store.getState()
      if (s.busy[action.id]) return 'FAILED'
      // One key per tap: the same action with the same answer retried is the same tap.
      const signature = `${action.id}|${value ? JSON.stringify(value) : ''}`
      const key = keys.current.get(signature) ?? uuid()
      keys.current.set(signature, key)
      s.setBusy(action.id, true)
      s.setProblem(action.id, null)
      try {
        apply(await api.runAction(action.id, value, key))
        keys.current.delete(signature)
        return 'OK'
      } catch (e) {
        const failure = e instanceof WaysAiApiError ? e.failure : null
        if (failure?.kind === 'PROBLEM') {
          keys.current.delete(signature)
          const { problem } = failure
          // The server sends the new card with ACTION_CHANGED: show it now.
          store.getState().applyCards(problem.cards)
          if (problem.strip) store.getState().setStrip(problem.strip)
          // This device's clock was behind: the server says it ran out, so it is renewed like any other.
          if (problem.code === 'ACTION_EXPIRED' && !(action.id in store.getState().renewed)) return 'EXPIRED'
          store.getState().setProblem(action.id, problem)
          store.getState().announce(problem.message ?? 'That did not go through.')
        } else if (failure?.kind === 'OFFLINE' || failure?.kind === 'TIMEOUT') {
          // Keep the key: the request may have reached the server.
          store.getState().setProblem(action.id, { code: failure.kind })
        } else {
          if (failure?.kind === 'HTTP' && failure.status < 500) keys.current.delete(signature)
          store.getState().setProblem(action.id, { code: 'FAILED' })
        }
        return 'FAILED'
      } finally {
        store.getState().setBusy(action.id, false)
      }
    }

    const renew = async (action: Action): Promise<Renewed> => {
      const s = store.getState()
      if (s.busy[action.id]) return { kind: 'FAILED' }
      s.setBusy(action.id, true)
      s.setProblem(action.id, null)
      try {
        const result = await api.renew(action.id)
        apply(result)
        const fresh = result.action
        if (!fresh) return { kind: 'GONE' }
        // A clock that runs ahead: without this the fresh button would be renewed for ever.
        if (pastDue(fresh, Date.now())) store.getState().markRenewed(fresh.id)
        store.getState().setFresh(fresh.id)
        return { kind: 'FRESH', action: fresh }
      } catch (e) {
        const failure = e instanceof WaysAiApiError ? e.failure : null
        // A 404 with no action problem: the server has no renewing.
        if (failure?.kind === 'HTTP' && failure.status === 404) {
          store.getState().markRenewed(action.id)
          return { kind: 'OLD' }
        }
        if (failure?.kind === 'PROBLEM') {
          store.getState().applyCards(failure.problem.cards)
          store.getState().setProblem(action.id, failure.problem)
        } else {
          store.getState().setProblem(action.id, { code: failure?.kind === 'OFFLINE' || failure?.kind === 'TIMEOUT' ? failure.kind : 'FAILED' })
        }
        return { kind: 'FAILED' }
      } finally {
        store.getState().setBusy(action.id, false)
      }
    }

    const closeTray = (): void => {
      const actionId = store.getState().tray?.action.id
      store.getState().openTray(null)
      const el = returnFocus.current
      returnFocus.current = null
      if (el && el.isConnected) el.focus()
      // The button that opened it was replaced by a fresh one: that one takes the keyboard.
      else if (actionId) document.querySelector<HTMLElement>(`[data-wds-root] [data-wds-action="${CSS.escape(actionId)}"]`)?.focus()
    }

    const ask = (action: Action, value: ActionValue | null): void => {
      const active = document.activeElement
      returnFocus.current = active instanceof HTMLElement ? active : null
      store.getState().setProblem(action.id, null)
      store.getState().openTray({ action, value })
    }

    /** A button whose time has not run out. */
    const go = (action: Action, value: ActionValue | null): void => {
      if (action.do.type !== 'RUN') return ask(action, value)
      void run(action, value).then((ran) => {
        // Renewed, never run: the person taps the fresh one.
        if (ran === 'EXPIRED') void renew(action)
      })
    }

    /** The button behind the open sheet ran out: renew it and keep what was typed. */
    const renewUnderTray = async (action: Action, value: ActionValue | null): Promise<void> => {
      const renewed = await renew(action)
      if (store.getState().tray?.action.id !== action.id) return
      if (renewed.kind === 'GONE') return closeTray()
      // Without renewing the server's own answer ("This has expired") shows in the sheet.
      if (renewed.kind === 'OLD') return void run(action, value)
      if (renewed.kind !== 'FRESH') return
      const next = askAfterRenew(action, renewed.action)
      if (next) store.getState().retargetTray(next)
      else closeTray()
    }

    const catchUp = async (of?: string): Promise<void> => {
      const s = store.getState()
      const running = s.turns.running
      const shown = s.shownChatId
      const chatId = shown ?? of ?? running?.chatId
      if (s.homeStatus !== 'ready' || !chatId) return
      try {
        const page = await api.chat(chatId, null)
        // Another chat was opened while reading: these messages are not its own.
        if (store.getState().shownChatId !== shown) return
        chat.getState().setMessages(mergeMessages(page.messages, chat.getState().messages))
      } catch {
        // What is on screen stays; "Try again" below is still a way on.
      }
      if (!running) return
      // Newer news while reading: the answer is still coming.
      if (store.getState().turns.running?.heardAt !== running.heardAt) return
      store.getState().setTurns(turnLost)
      store.getState().clearStreaming(running.messageId)
      store.getState().setUnanswered(waitingOnUs(chat.getState().messages))
    }

    return {
      api,
      run: async (action, value) => {
        if (expired(action)) {
          await renewUnderTray(action, value)
          return false
        }
        const ran = await run(action, value)
        if (ran === 'EXPIRED') await renewUnderTray(action, value)
        if (ran === 'OK' && store.getState().tray?.action.id === action.id) closeTray()
        return ran === 'OK'
      },
      tap: (action, value) => {
        const d = action.do
        if (d.type === 'OPEN') {
          if (d.url) openLink(d.url)
          return
        }
        if (!expired(action)) return go(action, value ?? null)
        void renew(action).then((renewed) => {
          if (renewed.kind === 'OLD') return go(action, value ?? null)
          // A button with a question opens today's one; a plain button is only renewed.
          if (renewed.kind === 'FRESH' && renewed.action.do.type !== 'RUN') ask(renewed.action, value ?? null)
        })
      },
      expired,
      catchUp,
      stop: async () => {
        const turn = store.getState().turns.running
        if (!turn) return
        store.getState().setStopProblem(null)
        store.getState().setTurns((t) => turnStopping(t, turn.messageId, true))
        try {
          // False: it had already ended, so the chat holds how.
          if (!(await api.stop(turn.chatId, turn.messageId))) await catchUp()
        } catch {
          store.getState().setTurns((t) => turnStopping(t, turn.messageId, false))
          store.getState().setStopProblem("That didn't stop. Try again.")
        }
      },
      closeTray,
      olderCursor: () => cursor.current,

      loadHome: async () => {
        const s = store.getState()
        if (s.homeStatus === 'loading') return
        s.setHomeStatus('loading')
        try {
          const home = await api.home()
          store.getState().setHome(home)
          const current = home.profiles.find((p) => p.current)
          if (current && !store.getState().profileId) store.getState().setProfileId(current.profileId)
          if (home.chat) showPage(await api.chat(home.chat.id, null), false)
        } catch (e) {
          const f = e instanceof WaysAiApiError ? e.failure : null
          // No network: ask again next time it opens. Anything else: this server has no WaysAI, stay a plain chat.
          store.getState().setHomeStatus(f?.kind === 'OFFLINE' || f?.kind === 'TIMEOUT' ? 'idle' : 'unavailable')
        }
      },

      refresh: async () => {
        store.getState().setHomeStatus('idle')
        store.getState().resetThread()
        chat.getState().setMessages([])
        cursor.current = null
        await controller.loadHome()
      },

      switchProfile: async (profileId) => {
        const s = store.getState()
        s.setProfileId(profileId)
        s.setHomeStatus('idle')
        s.resetThread()
        chat.getState().setMessages([])
        cursor.current = null
        await controller.loadHome()
      },

      startNewChat: async () => {
        showPage(await api.newChat(), true)
        const home = store.getState().home
        const strip = await api.strip().catch(() => null)
        if (strip) store.getState().setStrip(strip)
        if (home) store.getState().setHome({ ...home, strip: strip ?? home.strip })
      },

      openChat: async (summary, makeCurrent) => {
        showPage(makeCurrent ? await api.resume(summary.id) : await api.chat(summary.id, null), true)
      },

      loadOlder: async () => {
        const { shownChatId } = store.getState()
        const before = cursor.current
        if (!shownChatId || !before) return
        const page = await api.chat(shownChatId, before)
        chat.getState().prependMessages(page.messages)
        cursor.current = page.nextCursor
      },
    }
  }, [])

  return <Ctx.Provider value={controller}>{children}</Ctx.Provider>
}
