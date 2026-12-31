import React, { useEffect, useId, useRef, useState } from 'react'
import { css } from '@emotion/css'
import { useWaysAi } from '../controller'
import { useWaysAiStore } from '../store'
import type { Action } from '../types'
import { Icon } from './icons'
import { focusRing, ui } from './styles'

/**
 * A small menu button: arrow keys move, Home/End jump, Escape closes and
 * puts focus back, Tab leaves, a click outside closes.
 */
export const useMenu = () => {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return undefined
    const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])
    items()[0]?.focus()
    const onDown = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const list = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])
    const at = list.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => {
      e.preventDefault()
      list[(i + list.length) % list.length]?.focus()
    }
    if (e.key === 'ArrowDown') go(at + 1)
    else if (e.key === 'ArrowUp') go(at - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(list.length - 1)
    else if (e.key === 'Escape') {
      e.stopPropagation()
      setOpen(false)
      button.current?.focus()
    } else if (e.key === 'Tab') setOpen(false)
  }

  const close = (restoreFocus = true) => {
    setOpen(false)
    if (restoreFocus) button.current?.focus()
  }
  return { open, setOpen, button, menu, onKeyDown, close }
}

// ─── The + menu ─────────────────────────────────────────────────────────────

export const PlusMenu: React.FC<{ onAttach: () => void; disabled?: boolean }> = ({ onAttach, disabled }) => {
  const waysai = useWaysAi()
  const home = useWaysAiStore((s) => s.home)
  const m = useMenu()
  const id = useId()
  const entries = home?.menu ?? []
  const pick = (run: () => void) => {
    m.close(false)
    run()
  }
  return (
    <div className={styles.anchor}>
      <button
        ref={m.button}
        type="button"
        className={styles.plus}
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={m.open}
        aria-controls={m.open ? id : undefined}
        disabled={disabled}
        onClick={() => m.setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            m.setOpen(true)
          }
        }}
      >
        <Icon name="add" size={20} />
      </button>
      {m.open && (
        <div id={id} ref={m.menu} className={styles.menu} role="menu" aria-label="More actions" onKeyDown={m.onKeyDown}>
          <button type="button" role="menuitem" className={styles.item} onClick={() => pick(onAttach)}>
            <span className={styles.itemIcon}><Icon name="upload" size={18} /></span>
            <span className={styles.itemText}><b>Attach a file or photo</b></span>
          </button>
          {entries.map(({ action, note }) => (
            <button key={action.id} type="button" role="menuitem" className={styles.item} onClick={() => pick(() => waysai.tap(action))}>
              <span className={styles.itemIcon}><Icon name={action.icon} size={18} /></span>
              <span className={styles.itemText}>
                <b>{action.label}</b>
                {note && <span className={ui.note}>{note}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Suggestions ────────────────────────────────────────────────────────────

export const Suggestions: React.FC<{ actions: readonly Action[] }> = ({ actions }) => {
  const waysai = useWaysAi()
  const busy = useWaysAiStore((s) => s.busy)
  if (actions.length === 0) return null
  return (
    <div className={styles.suggestions} role="group" aria-label="Suggestions">
      {actions.map((a) => (
        <button key={a.id} type="button" className={styles.suggestion} disabled={a.id in busy} onClick={() => waysai.tap(a)}>
          <Icon name={a.icon} size={16} />
          <span>{a.label}</span>
        </button>
      ))}
    </div>
  )
}

// ─── Profile switcher ───────────────────────────────────────────────────────

/** Who WaysAI is acting as, in the header: the title over the name, one button. */
export const ProfileSwitcher: React.FC<{ title: React.ReactNode }> = ({ title }) => {
  const waysai = useWaysAi()
  const profiles = useWaysAiStore((s) => s.home?.profiles ?? [])
  const m = useMenu()
  const id = useId()
  const [working, setWorking] = useState(false)
  if (profiles.length < 2) return null
  const current = profiles.find((p) => p.current) ?? profiles[0]
  if (!current) return null
  return (
    <div className={styles.anchor}>
      <button
        ref={m.button}
        type="button"
        className={styles.profile}
        aria-haspopup="menu"
        aria-expanded={m.open}
        aria-controls={m.open ? id : undefined}
        aria-label={`Acting as ${current.name}. Change profile`}
        disabled={working}
        onClick={() => m.setOpen((o) => !o)}
      >
        <span className={styles.profileTitle} aria-hidden="true">{title}</span>
        <span className={styles.profileRow}>
          <span className={styles.profileName}>{current.name}</span>
          <Icon name="chevron" size={14} />
        </span>
      </button>
      {m.open && (
        <div id={id} ref={m.menu} className={`${styles.menu} ${styles.down}`} role="menu" aria-label="Acting as" onKeyDown={m.onKeyDown}>
          {profiles.map((p) => (
            <button
              key={p.profileId}
              type="button"
              role="menuitemradio"
              aria-checked={p.profileId === current.profileId}
              className={styles.item}
              onClick={() => {
                m.close()
                if (p.profileId === current.profileId) return
                setWorking(true)
                void waysai.switchProfile(p.profileId).finally(() => setWorking(false))
              }}
            >
              <span className={styles.avatar} aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>
              <span className={styles.itemText}>
                <b>{p.name}</b>
                <span className={ui.note}>{p.type}</span>
              </span>
              {p.profileId === current.profileId && <Icon name="check" size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const styles = {
  anchor: css`position: relative; display: inline-flex; min-width: 0;`,
  plus: css`
    display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; flex-shrink: 0; border-radius: 50%;
    border: none; background: var(--wds-surface); color: var(--wds-fg); cursor: pointer;
    &:hover:not(:disabled) { background: var(--wds-muted-bg); }
    &:disabled { opacity: 0.5; cursor: default; }
    &[aria-expanded='true'] { color: var(--wds-primary); background: var(--wds-primary-soft); }
    ${focusRing}
  `,
  menu: css`
    position: absolute; bottom: calc(100% + 6px); left: 0; z-index: 5; min-width: 240px; max-width: min(320px, 80vw); max-height: 50vh; overflow-y: auto;
    padding: 6px; border-radius: 14px; background: var(--wds-surface); border: 1px solid var(--wds-border);
    box-shadow: 0 12px 32px color-mix(in oklch, var(--wds-fg) 16%, transparent);
  `,
  down: css`bottom: auto; top: calc(100% + 6px);`,
  item: css`
    display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 6px 8px; border: none; border-radius: 10px;
    background: none; color: var(--wds-fg); font: inherit; font-size: 13.5px; text-align: left; cursor: pointer;
    &:hover, &:focus-visible { background: var(--wds-muted-bg); outline: none; }
    &:focus-visible { box-shadow: inset 0 0 0 2px var(--wds-primary); }
  `,
  itemIcon: css`display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 8px; flex-shrink: 0; color: var(--wds-primary); background: var(--wds-primary-soft);`,
  itemText: css`display: flex; flex-direction: column; flex: 1; min-width: 0; b { font-weight: 600; }`,
  suggestions: css`
    display: flex; gap: 8px; padding: 0 12px 8px; overflow-x: auto; scrollbar-width: none; flex-shrink: 0;
    &::-webkit-scrollbar { display: none; }
  `,
  suggestion: css`
    display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; min-height: 44px; padding: 0 14px; border-radius: 22px;
    border: 1px solid var(--wds-primary-border); background: var(--wds-surface); color: var(--wds-primary); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap;
    &:disabled { opacity: 0.55; cursor: default; }
    ${focusRing}
  `,
  profile: css`
    display: inline-flex; flex-direction: column; justify-content: center; align-items: flex-start; min-width: 0; max-width: 100%; min-height: 44px; padding: 0 8px; border-radius: 10px;
    border: none; background: none; color: var(--wds-fg); font: inherit; cursor: pointer;
    &:hover:not(:disabled) { background: var(--wds-muted-bg); }
    &:disabled { opacity: 0.6; }
    ${focusRing}
  `,
  profileTitle: css`display: flex; align-items: center; gap: 6px; font-size: 0.9375rem; font-weight: 700; line-height: 1.25;`,
  profileRow: css`display: flex; align-items: center; gap: 4px; max-width: 100%; font-size: 12px; font-weight: 500; line-height: 1.25; color: var(--wds-muted);`,
  profileName: css`overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;`,
  avatar: css`display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; flex-shrink: 0; font-size: 12px; font-weight: 700; color: var(--wds-on-primary); background: var(--wds-primary);`,
}
