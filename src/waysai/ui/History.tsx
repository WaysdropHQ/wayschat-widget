import React, { useCallback, useEffect, useRef, useState } from 'react'
import { css } from '@emotion/css'
import { useWaysAi } from '../controller'
import { WaysAiApiError } from '../api'
import type { ChatSummary } from '../types'
import { Icon } from './icons'
import { focusRing, ui } from './styles'

const SEARCH_DELAY_MS = 250

const when = (iso: string): string => {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  const d = new Date(t)
  const now = new Date()
  const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000)
  if (days <= 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (days === 1) return 'Yesterday'
  if (days < 7) return d.toLocaleDateString([], { weekday: 'short' })
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready' }

/** Past chats: search, start a new one, pick one up again, delete. */
const History: React.FC<{ currentId: string | null; onDone: () => void }> = ({ currentId, onDone }) => {
  const waysai = useWaysAi()
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<readonly ChatSummary[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [opening, setOpening] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const seq = useRef(0)
  const search = useRef<HTMLInputElement>(null)

  const fetchPage = useCallback(
    async (q: string, cursor: string | null) => {
      const mine = ++seq.current
      if (!cursor) setLoad({ state: 'loading' })
      try {
        const page = await waysai.api.chats(q, cursor)
        // A slower, older answer must not overwrite a newer search.
        if (mine !== seq.current) return
        setItems((prev) => (cursor ? [...prev, ...page.items.filter((c) => !prev.some((p) => p.id === c.id))] : page.items))
        setNext(page.nextCursor)
        setLoad({ state: 'ready' })
      } catch {
        if (mine === seq.current) setLoad({ state: 'error' })
      }
    },
    [waysai],
  )

  useEffect(() => {
    const t = setTimeout(() => void fetchPage(query.trim(), null), query === '' ? 0 : SEARCH_DELAY_MS)
    return () => clearTimeout(t)
  }, [query, fetchPage])

  useEffect(() => search.current?.focus({ preventScroll: true }), [])

  const guard = async (fn: () => Promise<void>) => {
    setNotice(null)
    try {
      await fn()
    } catch (e) {
      setNotice(e instanceof WaysAiApiError && e.failure.kind === 'OFFLINE' ? 'No connection. Check your network and try again.' : 'That did not go through. Try again.')
    }
  }

  const open = (c: ChatSummary) =>
    guard(async () => {
      setOpening(c.id)
      try {
        await waysai.openChat(c, true)
        onDone()
      } finally {
        setOpening(null)
      }
    })

  const remove = (c: ChatSummary) =>
    guard(async () => {
      await waysai.api.deleteChat(c.id)
      setItems((prev) => prev.filter((p) => p.id !== c.id))
      setDeleting(null)
      if (c.id === currentId) await waysai.refresh()
    })

  const start = () =>
    guard(async () => {
      await waysai.startNewChat()
      onDone()
    })

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <h2 className={styles.title}>Chat history</h2>
        <button type="button" className={ui.btn('PRIMARY')} onClick={() => void start()}>
          <Icon name="new-chat" size={16} />
          <span>New chat</span>
        </button>
      </div>
      <div className={styles.searchWrap}>
        <Icon name="search" size={16} className={styles.searchIcon} />
        <input
          ref={search}
          type="search"
          className={`${ui.field} ${styles.search}`}
          placeholder="Search your chats"
          aria-label="Search your chats"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {notice && <p className={ui.problem} role="alert">{notice}</p>}
      <div className={styles.list} aria-busy={load.state === 'loading'}>
        {load.state === 'loading' && items.length === 0 && (
          <div aria-hidden="true">
            {[0, 1, 2].map((i) => <div key={i} className={styles.skeleton} />)}
          </div>
        )}
        {load.state === 'error' && (
          <p className={styles.empty} role="alert">
            Could not load your chats.{' '}
            <button type="button" className={styles.link} onClick={() => void fetchPage(query.trim(), null)}>Try again</button>
          </p>
        )}
        {load.state === 'ready' && items.length === 0 && (
          <p className={styles.empty}>{query.trim() ? `No chats match "${query.trim()}".` : 'No chats yet. Ask WaysAI anything to start one.'}</p>
        )}
        <ul className={styles.ul}>
          {items.map((c) => (
            <li key={c.id} className={styles.row(c.id === currentId)}>
              {deleting === c.id ? (
                <div className={styles.confirm} role="group" aria-label={`Delete ${c.title}`}>
                  <span>Delete this chat?</span>
                  <button type="button" className={ui.btn('DANGER')} onClick={() => void remove(c)}>Delete</button>
                  <button type="button" className={ui.btn('DEFAULT')} onClick={() => setDeleting(null)}>Keep</button>
                </div>
              ) : (
                <>
                  <button type="button" className={styles.open} disabled={opening !== null} aria-current={c.id === currentId ? 'true' : undefined} onClick={() => void open(c)}>
                    <span className={styles.glyph} aria-hidden="true">
                      {opening === c.id ? <span className={ui.spinner} /> : <Icon name="chat" size={16} />}
                    </span>
                    <span className={styles.text}>
                      <b>{c.title}</b>
                      {c.preview && <span>{c.preview}</span>}
                    </span>
                    <time className={styles.time} dateTime={c.updatedAt}>{when(c.updatedAt)}</time>
                  </button>
                  <button type="button" className={ui.iconBtn} aria-label={`Delete ${c.title}`} onClick={() => setDeleting(c.id)}>
                    <Icon name="remove" size={18} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        {next && (
          <button type="button" className={`${ui.btn('DEFAULT')} ${styles.more}`} onClick={() => void fetchPage(query.trim(), next)}>
            Show more
          </button>
        )}
      </div>
    </div>
  )
}

export default History

const styles = {
  wrap: css`display: flex; flex-direction: column; gap: 10px; height: 100%; padding: 14px; background: var(--wds-page); overflow: hidden;`,
  head: css`display: flex; align-items: center; justify-content: space-between; gap: 8px;`,
  title: css`margin: 0; font-size: 15px; font-weight: 700; color: var(--wds-fg);`,
  searchWrap: css`position: relative;`,
  searchIcon: css`position: absolute; left: 12px; top: 14px; color: var(--wds-muted); pointer-events: none;`,
  search: css`padding-left: 36px; background: var(--wds-surface);`,
  list: css`flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;`,
  ul: css`list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px;`,
  row: (current: boolean) => css`
    display: flex; align-items: center; gap: 2px; padding: 4px 4px 4px 8px; border-radius: 12px; background: var(--wds-surface);
    border: 1px solid ${current ? 'var(--wds-primary-border)' : 'var(--wds-border)'};
  `,
  open: css`
    display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; min-height: 52px; padding: 0; border: none; background: none; font: inherit; color: var(--wds-fg); text-align: left; cursor: pointer; border-radius: 8px;
    &:disabled { cursor: progress; opacity: 0.7; }
    ${focusRing}
  `,
  glyph: css`display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 50%; flex-shrink: 0; color: var(--wds-primary); background: var(--wds-primary-soft);`,
  text: css`
    display: flex; flex-direction: column; min-width: 0; flex: 1;
    b { font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    span { font-size: 12px; color: var(--wds-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
  time: css`font-size: 11.5px; color: var(--wds-muted); flex-shrink: 0;`,
  confirm: css`display: flex; align-items: center; flex-wrap: wrap; gap: 8px; width: 100%; padding: 4px 0; font-size: 13px; color: var(--wds-fg);`,
  empty: css`margin: 24px 8px; text-align: center; font-size: 13px; color: var(--wds-muted);`,
  link: css`min-height: 44px; padding: 0 4px; border: none; background: none; color: var(--wds-primary); font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; ${focusRing}`,
  more: css`align-self: center;`,
  skeleton: css`
    height: 60px; margin-bottom: 8px; border-radius: 12px; background: var(--wds-muted-bg);
    @media (prefers-reduced-motion: no-preference) { animation: wds-pulse 1.2s ease-in-out infinite; }
    @keyframes wds-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
  `,
}
