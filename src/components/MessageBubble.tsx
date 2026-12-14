import React from 'react'
import { css } from '@emotion/css'
import type { ChatMessage, ChatProductCard } from '../types'
import { safeFileHref } from '../lib/attachments'
import { MarkdownRenderer } from './MarkdownRenderer'
import { ProductCards } from './ProductCards'
import { CardView } from '../waysai/ui/CardView'
import { useWaysAiStore } from '../waysai/store'

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/** All product cards across a message's attachments, in display order. O(total items). */
function productsOf(message: ChatMessage): ChatProductCard[] {
  const out: ChatProductCard[] = []
  for (const attachment of message.attachments ?? []) out.push(...attachment.items)
  return out
}

interface Props {
  message: ChatMessage
}

export const MessageBubble: React.FC<Props> = ({ message }) => {
  const isCustomer = message.direction === 'OUTBOUND'
  const isBot = message.senderRole === 'BOT'
  // Contract: only WaysAI bot messages carry product cards.
  const products = isBot ? productsOf(message) : []
  const hasProducts = products.length > 0
  // Never link a javascript:/data: (or any non-https, cross-origin) file.
  const fileHref = safeFileHref(message.file)
  const cards = isBot ? (message.cards ?? []) : []
  const hasCards = cards.length > 0
  const waysai = useWaysAiStore((s) => s.homeStatus === 'ready')
  const wide = hasProducts || hasCards
  const hasBubble = !!(fileHref || message.content) || !wide

  return (
    <div id={`wds-msg-${message.id}`} tabIndex={-1} className={styles.row(isCustomer)}>
      <div className={styles.group(isCustomer, wide)}>
        {isBot && <span className={styles.botLabel}>{waysai ? 'WaysAI' : 'Support'}</span>}
        {hasBubble && <div className={styles.bubble(isCustomer, wide)}>
          {fileHref && (
            <a href={fileHref} target="_blank" rel="noopener noreferrer" className={styles.fileLink(!!message.content)}>
              📎 View attachment
            </a>
          )}
          {message.content && (
            isBot
              ? <MarkdownRenderer content={message.content} />
              : <p className={styles.text}>{message.content}</p>
          )}
        </div>}
        {hasProducts && <ProductCards items={products} />}
        {cards.map((card) => (
          <CardView key={card.cardId} card={card} />
        ))}
        <span className={styles.time}>{formatTime(message.createdAt)}</span>
      </div>
    </div>
  )
}

const styles = {
  row: (isCustomer: boolean) => css`
    outline: none;
    display: flex;
    width: 100%;
    justify-content: ${isCustomer ? 'flex-start' : 'flex-end'};
  `,
  group: (isCustomer: boolean, hasProducts: boolean) => css`
    display: flex;
    flex-direction: column;
    /* Product cards need the full row to scroll; the bubble keeps its 78% cap. */
    ${hasProducts ? 'width: 100%; min-width: 0;' : 'max-width: 78%;'}
    gap: 4px;
    align-items: ${isCustomer ? 'flex-start' : 'flex-end'};
  `,
  botLabel: css`
    font-size: 10px;
    color: var(--wds-muted);
    padding: 0 4px;
    font-weight: 500;
    letter-spacing: 0.03em;
  `,
  bubble: (isCustomer: boolean, hasProducts: boolean) => css`
    ${hasProducts ? 'max-width: 78%;' : ''}
    border-radius: 16px;
    padding: 10px 14px;
    word-break: break-word;
    text-align: left;
    border-top-left-radius: ${isCustomer ? '4px' : '16px'};
    border-top-right-radius: ${isCustomer ? '16px' : '4px'};
    background: ${isCustomer ? 'var(--wds-surface)' : 'var(--wds-primary)'};
    color: ${isCustomer ? 'var(--wds-fg)' : 'var(--wds-on-primary)'};
    ${isCustomer ? 'border: 1px solid var(--wds-border);' : ''}
  `,
  text: css`
    font-size: 0.875rem;
    line-height: 1.5;
    margin: 0;
    white-space: pre-wrap;
    text-align: left;
  `,
  fileLink: (hasContent: boolean) => css`
    font-size: 0.875rem;
    color: inherit;
    text-decoration: underline;
    display: block;
    text-align: left;
    ${hasContent ? 'margin-bottom: 6px;' : ''}
  `,
  time: css`
    font-size: 10px;
    color: var(--wds-muted);
    padding: 0 4px;
  `,
}