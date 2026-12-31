import React, { useId, useState } from 'react'
import { css } from '@emotion/css'
import { formatMoney } from '../../lib/money'
import { useWaysAiStore } from '../store'
import type { StripItem } from '../types'
import { ActionButton, ProblemNote } from './ActionButton'
import { Icon } from './icons'
import { cardCss, focusRing, ui } from './styles'

const subline = (item: StripItem): string =>
  [item.status?.label ?? item.subtitle, item.amount ? formatMoney(item.amount) : null].filter(Boolean).join(' · ')

const StripCard: React.FC<{ item: StripItem }> = ({ item }) => {
  const jump = useWaysAiStore((s) => s.jump)
  const action = item.actions[0] ?? null
  const label = [item.title, subline(item)].filter(Boolean).join(', ')
  const left = (
    <>
      <span className={styles.glyph} aria-hidden="true"><Icon name={item.icon} size={18} /></span>
      <span className={styles.text}>
        <span className={styles.title}>{item.title}</span>
        <span className={styles.sub}>{subline(item)}</span>
      </span>
    </>
  )
  return (
    <li className={styles.card}>
      {item.jumpTo ? (
        <button type="button" className={styles.main} aria-label={`${label}. Show in chat`} onClick={() => item.jumpTo && jump(item.jumpTo.messageId, item.jumpTo.cardId)}>
          {left}
        </button>
      ) : (
        <div className={styles.main} role="group" aria-label={label}>{left}</div>
      )}
      {action && <ActionButton action={action} />}
      {action && <ProblemNote actions={[action]} />}
    </li>
  )
}

/** "Needs your action": what is waiting, from live data. One line until the person opens it. */
export const StripView: React.FC = () => {
  const strip = useWaysAiStore((s) => s.strip)
  const [open, setOpen] = useState(false)
  const bodyId = useId()
  if (!strip || strip.count === 0) return null
  return (
    <section className={styles.wrap} aria-label="Needs your action">
      <button type="button" className={styles.head} aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((o) => !o)}>
        <Icon name="bell" size={16} />
        <b className={styles.headTitle}>Needs your action</b>
        <span className={styles.count} aria-label={`${strip.count} waiting`}>{strip.count}</span>
        <span className={styles.summary}>{strip.summary}</span>
        <span className={styles.chev(open)}><Icon name="chevron" size={16} /></span>
      </button>
      <ul id={bodyId} className={styles.list} hidden={!open}>
        {strip.items.map((item) => (
          <StripCard key={item.id} item={item} />
        ))}
      </ul>
    </section>
  )
}

const styles = {
  wrap: css`
    flex-shrink: 0;
    max-height: 40%;
    overflow-y: auto;
    background: var(--wds-surface);
    border-top: 1px solid var(--wds-border);
    border-radius: 16px 16px 0 0;
    box-shadow: 0 -6px 16px color-mix(in oklch, var(--wds-fg) 6%, transparent);
  `,
  head: css`
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    padding: 0 14px;
    border: none;
    background: none;
    color: var(--wds-primary);
    font: inherit;
    font-size: 13.5px;
    cursor: pointer;
    text-align: left;
    border-radius: 16px 16px 0 0;
    ${focusRing}
  `,
  headTitle: css`color: var(--wds-fg); white-space: nowrap;`,
  count: css`
    min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center;
    font-size: 11.5px; font-weight: 700; background: var(--wds-primary); color: var(--wds-on-primary);
  `,
  summary: css`flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--wds-muted);`,
  chev: (open: boolean) => css`display: inline-flex; color: var(--wds-muted); transform: rotate(${open ? 0 : 180}deg); @media (prefers-reduced-motion: no-preference) { transition: transform 0.2s; }`,
  list: css`
    display: flex; gap: 8px; list-style: none; margin: 0; padding: 0 14px 10px; overflow-x: auto; scrollbar-width: none;
    &::-webkit-scrollbar { display: none; }
    &[hidden] { display: none; }
  `,
  card: css`
    ${cardCss}
    flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 6px; background: var(--wds-page); border: none; border-radius: 12px; max-width: 86%; flex-wrap: wrap;
  `,
  main: css`
    display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 4px; border: none; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; border-radius: 8px; min-width: 0;
    ${focusRing}
  `,
  glyph: css`display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 8px; flex-shrink: 0; color: var(--wds-primary); background: var(--wds-primary-soft);`,
  text: css`display: flex; flex-direction: column; min-width: 0; max-width: 150px;`,
  title: css`font-size: 12.5px; font-weight: 700; color: var(--wds-fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`,
  sub: css`font-size: 11.5px; color: var(--wds-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`,
}
void ui
