import React from 'react'
import { css } from '@emotion/css'
import { useWaysAi } from '../controller'
import { actionsOf, ageNote, nextExpiry } from '../fresh'
import { latestCard, useWaysAiStore } from '../store'
import type { Card } from '../types'
import { ui } from './styles'
import { useReached } from './useReached'
import { ItemsCardView } from './ItemsCardView'
import { ButtonsCardView, ChangesCardView, FormCardView, LinkCardView, QuestionCardView, StatsCardView, UploadCardView } from './OtherCards'

/** Under a card whose buttons ran out, and after one was renewed. One line per card, however many buttons. */
const AgeNote: React.FC<{ card: Card }> = ({ card }) => {
  const waysai = useWaysAi()
  const freshId = useWaysAiStore((s) => s.freshId)
  const renewed = useWaysAiStore((s) => s.renewed)
  const actions = actionsOf(card)
  // Draw again when the next one runs out, to say so then.
  useReached(nextExpiry(actions, Date.now()))
  const words = ageNote(actions, freshId, (a) => !(a.id in renewed) && waysai.expired(a))
  // Always there, so a screen reader hears the words arrive.
  return (
    <p className={words ? note : ui.srOnly} role="status">
      {words}
    </p>
  )
}

const note = css`
  margin: 6px 0 0;
  padding: 0 4px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--wds-muted);
`

/** One card, at the newest version the widget has seen (replace by cardId when rev is higher). */
export const CardView: React.FC<{ card: Card }> = React.memo(({ card }) => {
  const current = useWaysAiStore((s) => latestCard(s.cards, card))
  let body: React.ReactNode
  switch (current.type) {
    case 'ITEMS': body = <ItemsCardView card={current} />; break
    case 'CHANGES': body = <ChangesCardView card={current} />; break
    case 'STATS': body = <StatsCardView card={current} />; break
    case 'QUESTION': body = <QuestionCardView card={current} />; break
    case 'BUTTONS': body = <ButtonsCardView card={current} />; break
    case 'UPLOAD': body = <UploadCardView card={current} />; break
    case 'FORM': body = <FormCardView card={current} />; break
    case 'LINK': body = <LinkCardView card={current} />; break
  }
  // The strip's "jump" finds the card by this id.
  return (
    <div id={`wds-card-${current.cardId}`} data-wds-card={current.cardId} style={{ width: '100%', minWidth: 0 }}>
      {body}
      <AgeNote card={current} />
    </div>
  )
})
CardView.displayName = 'CardView'
