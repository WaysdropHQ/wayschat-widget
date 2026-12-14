import React, { createContext, useContext, useMemo, useRef } from 'react'
import { v4 as uuid } from 'uuid'
import { useChatStore } from '../store/chatStore'
import { createWaysAiApi, WaysAiApiError, type ActionResult, type ChatPage, type WaysAiApi } from './api'
import { openLink } from './links'
import { useWaysAiStore } from './store'
import type { Action, ActionValue, ChatSummary } from './types'
import type { ChatConfig, ChatMessage } from '../types'

/**
 * Everything a card can do. Components never talk to the network: they call
 * `tap` (a button was pressed) or `run` (the person answered what it asked).
 */
export type WaysAiController = {
  api: WaysAiApi
  /** A button was pressed: runs, opens a screen, or opens the tray to ask first. */
  tap: (action: Action, value?: ActionValue) => void
  /** Sends an action with the person's answer. Resolves true when the server accepted it. */
  run: (action: Action, value: ActionValue | null) => Promise<boolean>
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
      chat.getState().setMessages(replace ? page.messages : mergeMessages(page.messages, chat.getState().messages))
      cursor.current = page.nextCursor
    }

    const run: WaysAiController['run'] = async (action, value) => {
      const s = store.getState()
      if (s.busy[action.id]) return false
      // One key per tap: the same action with the same answer retried is the same tap.
      const signature = `${action.id}|${value ? JSON.stringify(value) : ''}`
      const key = keys.current.get(signature) ?? uuid()
      keys.current.set(signature, key)
      s.setBusy(action.id, true)
      s.setProblem(action.id, null)
      try {
        apply(await api.runAction(action.id, value, key))
        keys.current.delete(signature)
        return true
      } catch (e) {
        const failure = e instanceof WaysAiApiError ? e.failure : null
        if (failure?.kind === 'PROBLEM') {
          keys.current.delete(signature)
          const { problem } = failure
          // The server sends the new card with ACTION_CHANGED: show it now.
          store.getState().applyCards(problem.cards)
          if (problem.strip) store.getState().setStrip(problem.strip)
          store.getState().setProblem(action.id, { problem })
          store.getState().announce(problem.message ?? 'That did not go through.')
        } else if (failure?.kind === 'OFFLINE' || failure?.kind === 'TIMEOUT') {
          // Keep the key: the request may have reached the server.
          store.getState().setProblem(action.id, { problem: { code: failure.kind } })
        } else {
          if (failure?.kind === 'HTTP' && failure.status < 500) keys.current.delete(signature)
          store.getState().setProblem(action.id, { problem: { code: 'FAILED' } })
        }
        return false
      } finally {
        store.getState().setBusy(action.id, false)
      }
    }

    const closeTray = (): void => {
      store.getState().openTray(null)
      const el = returnFocus.current
      returnFocus.current = null
      if (el && el.isConnected) el.focus()
    }

    return {
      api,
      run: async (action, value) => {
        const ok = await run(action, value)
        if (ok && store.getState().tray?.action.id === action.id) closeTray()
        return ok
      },
      tap: (action, value) => {
        const d = action.do
        if (d.type === 'OPEN') {
          if (d.url) openLink(d.url)
          return
        }
        if (d.type === 'RUN') {
          void run(action, value ?? null)
          return
        }
        const active = document.activeElement
        returnFocus.current = active instanceof HTMLElement ? active : null
        store.getState().setProblem(action.id, null)
        store.getState().openTray({ action, value: value ?? null })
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
        const home = store.getState().home
        const before = cursor.current
        if (!home?.chat || !before) return
        const page = await api.chat(home.chat.id, before)
        chat.getState().prependMessages(page.messages)
        cursor.current = page.nextCursor
      },
    }
  }, [])

  return <Ctx.Provider value={controller}>{children}</Ctx.Provider>
}
