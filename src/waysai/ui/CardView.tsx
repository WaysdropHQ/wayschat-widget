import React from 'react'
import { latestCard, useWaysAiStore } from '../store'
import type { Card } from '../types'
import { ItemsCardView } from './ItemsCardView'
import { ButtonsCardView, ChangesCardView, FormCardView, LinkCardView, QuestionCardView, StatsCardView, UploadCardView } from './OtherCards'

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
  return <div id={`wds-card-${current.cardId}`} data-wds-card={current.cardId} style={{ width: '100%', minWidth: 0 }}>{body}</div>
})
CardView.displayName = 'CardView'
