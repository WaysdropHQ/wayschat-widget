import React from 'react'
import { css, keyframes } from '@emotion/css'
import type { RunningTurn } from '../turn'
import { ui } from './styles'
import { useReached } from './useReached'

/** Dots only for this long, then the server's words (contract 3.2). */
const WORDS_AFTER_MS = 1000

/** The working line: dots, then what is being done. Read out once per change. */
export const WorkingLine: React.FC<{ turn: RunningTurn }> = ({ turn }) => {
  const late = useReached(turn.since + WORDS_AFTER_MS)
  const words = turn.stopping ? 'Stopping' : late ? turn.words : null
  return (
    <div className={styles.line} role="status">
      <span className={styles.dots} aria-hidden="true">
        <i /><i /><i />
      </span>
      {words ? <span className={styles.words}>{words}</span> : <span className={ui.srOnly}>WaysAI is thinking</span>}
    </div>
  )
}

const bounce = keyframes`
  0%, 60%, 100% { transform: translateY(0); }
  30% { transform: translateY(-4px); }
`

const styles = {
  line: css`
    align-self: flex-start;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: 100%;
    padding: 10px 14px;
    border-radius: 16px;
    border-top-left-radius: 4px;
    border: 1px solid var(--wds-border);
    background: var(--wds-surface);
    color: var(--wds-muted);
    font-size: 0.875rem;
    line-height: 1.5;
  `,
  dots: css`
    display: flex;
    gap: 4px;
    i {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--wds-muted);
      animation: ${bounce} 1.2s ease-in-out infinite;
    }
    i:nth-child(2) { animation-delay: 0.12s; }
    i:nth-child(3) { animation-delay: 0.24s; }
    @media (prefers-reduced-motion: reduce) { i { animation: none; } }
  `,
  words: css`overflow-wrap: anywhere;`,
}
