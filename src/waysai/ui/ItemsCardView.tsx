import React, { useCallback, useId, useMemo, useRef, useState } from 'react'
import { css } from '@emotion/css'
import { formatMoney } from '../../lib/money'
import { useWaysAi } from '../controller'
import { useWaysAiStore } from '../store'
import type { Item, ItemsCard } from '../types'
import { ActionButton, ActionRow, ProblemNote } from './ActionButton'
import { Icon } from './icons'
import { cardCss, focusRing, noMotion, tone, ui } from './styles'

const imageFailed = (el: HTMLImageElement) => {
  el.style.display = 'none'
}

/** The picture, the item's icon, or its initials: whichever the server sent, in that order. */
const Media: React.FC<{ item: Item; kind: ItemsCard['kind']; tile?: boolean }> = ({ item, kind, tile }) => {
  const [failed, setFailed] = useState(false)
  if (item.imageUrl && !failed) {
    return (
      <img
        className={styles.image(!!tile)}
        src={item.imageUrl}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={(e) => {
          imageFailed(e.currentTarget)
          setFailed(true)
        }}
      />
    )
  }
  return (
    <span className={styles.glyph(!!tile)} aria-hidden="true">
      {item.initials ? <b>{item.initials}</b> : <Icon name={item.icon} kind={kind} size={tile ? 30 : 18} />}
    </span>
  )
}

const itemLabel = (item: Item): string =>
  [item.eyebrow, item.title, item.subtitle, item.status?.label, item.amount ? formatMoney(item.amount) : null, item.notice?.text]
    .filter((p): p is string => !!p)
    .join(', ')

const Body: React.FC<{ item: Item; tile?: boolean }> = ({ item, tile }) => (
  <>
    {item.eyebrow && <span className={styles.eyebrow}>{item.eyebrow}</span>}
    <span className={styles.titleRow}>
      <span className={styles.title}>{item.title}</span>
      {item.status && <span className={ui.pill(item.status.tone)}>{item.status.label}</span>}
    </span>
    {item.subtitle && <span className={styles.subtitle}>{item.subtitle}</span>}
    {item.lines.map((l, i) => (
      <span key={i} className={styles.line}>{l}</span>
    ))}
    {(item.amount || item.amountNote) && (
      <span className={styles.amountRow(!!tile)}>
        {!tile && <span className={styles.amountNote}>{item.amountNote}</span>}
        {item.amount && (
          <span className={styles.amount(!!tile)}>
            {item.oldAmount && <s className={styles.old}>{formatMoney(item.oldAmount)}</s>}
            {formatMoney(item.amount)}
          </span>
        )}
        {tile && item.amountNote && <span className={styles.amountNote}>{item.amountNote}</span>}
      </span>
    )}
    {item.notice && <span className={styles.notice(item.notice.tone)}>{item.notice.text}</span>}
    {item.tags.length > 0 && (
      <span className={styles.tags}>
        {item.tags.map((t, i) => (
          <span key={i} className={styles.tag}>{t}</span>
        ))}
      </span>
    )}
  </>
)

type ItemProps = {
  item: Item
  card: ItemsCard
  /** Present: the item is a picker choice. */
  pick?: { mode: 'ONE' | 'MANY'; selected: boolean; onToggle: () => void }
}

const ItemView: React.FC<ItemProps> = ({ item, card, pick }) => {
  const tile = card.layout === 'GRID'
  if (pick) {
    const role = pick.mode === 'ONE' ? 'radio' : 'checkbox'
    return (
      <button
        type="button"
        role={role}
        aria-checked={pick.selected}
        aria-label={itemLabel(item)}
        disabled={item.disabled}
        className={styles.pick(tile, pick.selected)}
        onClick={pick.onToggle}
      >
        <span className={styles.pickMark(pick.mode, pick.selected, tile)} aria-hidden="true">
          {pick.selected && <Icon name="check" size={12} />}
        </span>
        <Media item={item} kind={card.kind} tile={tile} />
        <span className={styles.body}>
          <Body item={item} tile={tile} />
        </span>
      </button>
    )
  }
  return (
    <article className={styles.item(tile, card.layout === 'CAROUSEL')} aria-label={itemLabel(item)}>
      {tile ? (
        <>
          <Media item={item} kind={card.kind} tile />
          <div className={styles.body}>
            <Body item={item} tile={tile} />
          </div>
        </>
      ) : (
        <div className={styles.row}>
          {(item.imageUrl || item.icon || item.initials || card.layout === 'LIST') && <Media item={item} kind={card.kind} />}
          <div className={styles.body}>
            <Body item={item} tile={tile} />
          </div>
        </div>
      )}
      <ActionRow actions={item.actions} />
    </article>
  )
}

export const ItemsCardView: React.FC<{ card: ItemsCard }> = ({ card }) => {
  const waysai = useWaysAi()
  const headingId = useId()
  const picker = card.selection
  const initial = useMemo(() => new Set(card.items.filter((i) => i.selected && !i.disabled).map((i) => i.id)), [card.items])
  const [chosen, setChosen] = useState<ReadonlySet<string>>(initial)
  const busy = useWaysAiStore((s) => (picker ? picker.submit.id in s.busy : false))

  const toggle = useCallback(
    (id: string) => {
      if (!picker) return
      setChosen((prev) => {
        const next = new Set(prev)
        if (picker.mode === 'ONE') return prev.has(id) ? new Set<string>() : new Set([id])
        if (next.has(id)) next.delete(id)
        else if (next.size < picker.max) next.add(id)
        return next
      })
    },
    [picker],
  )

  const scroller = useRef<HTMLDivElement>(null)
  const scrollBy = (dir: 1 | -1) => {
    const el = scroller.current
    if (el) el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  const count = chosen.size
  const ok = picker ? count >= picker.min && count <= picker.max : false
  const heading = card.title ?? null
  const list = (
    <ul
      className={card.layout === 'GRID' ? styles.grid : card.layout === 'LIST' ? styles.list : styles.carousel}
      role={picker?.mode === 'ONE' ? 'radiogroup' : 'list'}
      aria-labelledby={heading ? headingId : undefined}
      aria-label={heading ? undefined : 'Items'}
    >
      {card.items.map((item) => (
        <li key={item.id} className={styles.li(card.layout === 'CAROUSEL')}>
          <ItemView
            item={item}
            card={card}
            pick={picker ? { mode: picker.mode, selected: chosen.has(item.id), onToggle: () => toggle(item.id) } : undefined}
          />
        </li>
      ))}
    </ul>
  )

  return (
    <section className={styles.card} aria-labelledby={heading ? headingId : undefined} aria-label={heading ? undefined : 'Items'}>
      {(heading || card.note || picker || card.layout === 'CAROUSEL') && (
        <header className={styles.head}>
          {heading && <h3 id={headingId} className={ui.heading}>{heading}</h3>}
          <span className={styles.headNote}>
            {picker ? `${count} selected` : card.note}
          </span>
          {card.layout === 'CAROUSEL' && card.items.length > 1 && (
            <span className={styles.arrows}>
              <button type="button" className={ui.iconBtn} aria-label="Previous" onClick={() => scrollBy(-1)}>
                <Icon name="back" size={16} />
              </button>
              <button type="button" className={ui.iconBtn} aria-label="Next" onClick={() => scrollBy(1)}>
                <Icon name="chevron-right" size={16} />
              </button>
            </span>
          )}
        </header>
      )}
      {picker && card.note && <p className={ui.note}>{card.note}</p>}
      {card.layout === 'CAROUSEL' ? (
        <div ref={scroller} className={styles.scroller} role="region" aria-label={heading ? `${heading}, scrolls sideways` : 'Items, scrolls sideways'} tabIndex={0}>
          {list}
        </div>
      ) : (
        list
      )}
      {picker && (
        <div className={styles.footer}>
          <ActionButton
            action={picker.submit}
            style="PRIMARY"
            disabled={!ok}
            onPress={() => waysai.tap(picker.submit, { type: 'ITEMS', ids: card.items.filter((i) => chosen.has(i.id)).map((i) => i.id) })}
            className={styles.submit}
          />
          <ProblemNote actions={[picker.submit]} />
          {busy && <span className={ui.srOnly} role="status">Working</span>}
        </div>
      )}
      {card.footer.length > 0 && <ActionRow actions={card.footer} className={styles.footer} />}
    </section>
  )
}

const ITEM_W = 296

const styles = {
  card: css`
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    width: 100%;
  `,
  head: css`
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 2px;
  `,
  headNote: css`
    margin-left: auto;
    font-size: 12px;
    color: var(--wds-muted);
  `,
  arrows: css`
    display: inline-flex;
    gap: 2px;
    margin-right: -8px;
  `,
  scroller: css`
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
    &::-webkit-scrollbar { display: none; }
    padding: 3px;
    margin: -3px;
    border-radius: 14px;
    ${focusRing}
  `,
  carousel: css`
    display: flex;
    gap: 10px;
    list-style: none;
    margin: 0;
    padding: 0;
  `,
  list: css`
    display: flex;
    flex-direction: column;
    gap: 8px;
    list-style: none;
    margin: 0;
    padding: 0;
  `,
  grid: css`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: 8px;
    list-style: none;
    margin: 0;
    padding: 0;
  `,
  li: (carousel: boolean) => css`
    min-width: 0;
    ${carousel ? `flex: 0 0 min(${ITEM_W}px, 84%); scroll-snap-align: start; display: flex;` : 'display: flex; flex-direction: column;'}
  `,
  item: (tile: boolean, carousel: boolean) => css`
    ${cardCss}
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    ${tile ? 'padding: 0; overflow: hidden; gap: 0;' : ''}
    ${carousel ? 'justify-content: space-between;' : ''}
  `,
  row: css`
    display: flex;
    gap: 10px;
    align-items: flex-start;
  `,
  body: css`
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    flex: 1;
    text-align: left;
    padding: 0;
  `,
  eyebrow: css`
    font-size: 11.5px;
    color: var(--wds-muted);
  `,
  titleRow: css`
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  `,
  title: css`
    font-size: 14px;
    font-weight: 700;
    color: var(--wds-fg);
    line-height: 1.3;
    overflow-wrap: anywhere;
  `,
  subtitle: css`
    font-size: 12.5px;
    color: var(--wds-muted);
  `,
  line: css`
    font-size: 13px;
    color: var(--wds-fg);
    line-height: 1.4;
  `,
  amountRow: (tile: boolean) => css`
    display: flex;
    ${tile ? 'flex-direction: column; align-items: flex-start; gap: 0;' : 'align-items: baseline; justify-content: space-between; gap: 8px;'}
    margin-top: 2px;
  `,
  amountNote: css`
    font-size: 12px;
    color: var(--wds-muted);
  `,
  amount: (tile: boolean) => css`
    ${tile ? '' : 'margin-left: auto;'}
    font-size: 14px;
    font-weight: 700;
    color: ${tile ? 'var(--wds-primary)' : 'var(--wds-fg)'};
    display: inline-flex;
    gap: 6px;
    align-items: baseline;
  `,
  old: css`
    font-size: 12px;
    font-weight: 400;
    color: var(--wds-muted);
  `,
  notice: (t: Parameters<typeof tone>[0]) => css`
    align-self: flex-start;
    padding: 3px 9px;
    border-radius: 20px;
    font-size: 11.5px;
    font-weight: 600;
    color: ${tone(t).fg};
    background: ${tone(t).bg};
  `,
  tags: css`
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 2px;
  `,
  tag: css`
    padding: 2px 8px;
    border-radius: 20px;
    font-size: 11.5px;
    color: var(--wds-muted);
    background: var(--wds-page);
    border: 1px solid var(--wds-border);
  `,
  image: (tile: boolean) => css`
    display: block;
    flex-shrink: 0;
    object-fit: cover;
    background: var(--wds-page);
    ${tile ? 'width: 100%; aspect-ratio: 4 / 3;' : 'width: 44px; height: 44px; border-radius: 10px;'}
  `,
  glyph: (tile: boolean) => css`
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: var(--wds-primary);
    background: var(--wds-primary-soft);
    font-size: 13px;
    ${tile ? 'width: 100%; aspect-ratio: 4 / 3;' : 'width: 44px; height: 44px; border-radius: 10px;'}
  `,
  pick: (tile: boolean, selected: boolean) => css`
    ${cardCss}
    position: relative;
    display: flex;
    flex-direction: ${tile ? 'column' : 'row'};
    align-items: ${tile ? 'stretch' : 'flex-start'};
    gap: ${tile ? '0' : '10px'};
    width: 100%;
    font: inherit;
    cursor: pointer;
    text-align: left;
    ${tile ? 'padding: 0; overflow: hidden;' : ''}
    border-color: ${selected ? 'var(--wds-primary)' : 'var(--wds-border)'};
    box-shadow: ${selected ? '0 0 0 1px var(--wds-primary)' : 'none'};
    &:disabled { opacity: 0.55; cursor: default; }
    ${tile ? '& > span:last-of-type { padding: 8px 10px 10px; }' : ''}
    ${focusRing}
    ${noMotion}
  `,
  pickMark: (mode: 'ONE' | 'MANY', selected: boolean, tile: boolean) => css`
    ${tile ? 'position: absolute; top: 8px; right: 8px; z-index: 1;' : 'flex-shrink: 0; margin-top: 2px;'}
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: ${mode === 'ONE' ? '50%' : '6px'};
    border: 2px solid ${selected ? 'var(--wds-primary)' : 'var(--wds-border)'};
    background: ${selected ? 'var(--wds-primary)' : 'var(--wds-surface)'};
    color: var(--wds-on-primary);
  `,
  footer: css`
    margin-top: 2px;
  `,
  submit: css`
    width: 100%;
  `,
}
