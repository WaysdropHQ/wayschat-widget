import { css, keyframes } from '@emotion/css'
import type { Tone } from '../types'

/**
 * Shared look for every WaysAI surface. Colours are only the widget's
 * `--wds-*` variables (set in ChatWidget for light and dark); sizes follow the
 * V2 prototype (12px cards, 8px buttons, 16px bubbles) with 44px touch
 * targets. Motion is off when the person asks for reduced motion.
 */

export const TARGET = 44

const spin = keyframes`to { transform: rotate(360deg); }`

export const tone = (t: Tone): { fg: string; bg: string } => {
  switch (t) {
    case 'GOOD': return { fg: 'var(--wds-good)', bg: 'color-mix(in oklch, var(--wds-good) 14%, transparent)' }
    case 'WARN': return { fg: 'var(--wds-warn)', bg: 'color-mix(in oklch, var(--wds-warn) 16%, transparent)' }
    case 'BAD': return { fg: 'var(--wds-bad)', bg: 'color-mix(in oklch, var(--wds-bad) 12%, transparent)' }
    case 'INFO': return { fg: 'var(--wds-primary)', bg: 'var(--wds-primary-soft)' }
    default: return { fg: 'var(--wds-muted)', bg: 'var(--wds-page)' }
  }
}

export const focusRing = `
  &:focus-visible {
    outline: 2px solid var(--wds-primary);
    outline-offset: 2px;
  }
`

export const noMotion = `
  @media (prefers-reduced-motion: reduce) {
    animation: none !important;
    transition: none !important;
  }
`

export const cardCss = `
  background: var(--wds-surface);
  border: 1px solid var(--wds-border);
  border-radius: 12px;
  padding: 12px;
  min-width: 0;
`

export const ui = {
  srOnly: css`
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  `,

  card: css(cardCss),

  btn: (style: 'PRIMARY' | 'DEFAULT' | 'DANGER') => css`
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: ${TARGET}px;
    padding: 0 11px;
    border-radius: 8px;
    border: 1px solid ${style === 'PRIMARY' ? 'transparent' : 'var(--wds-border)'};
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.2;
    cursor: pointer;
    white-space: nowrap;
    max-width: 100%;
    background: ${style === 'PRIMARY' ? 'var(--wds-primary)' : 'var(--wds-muted-bg)'};
    color: ${style === 'PRIMARY' ? 'var(--wds-on-primary)' : style === 'DANGER' ? 'var(--wds-bad)' : 'var(--wds-fg)'};
    transition: filter 0.15s, background 0.15s;
    &:hover:not(:disabled) { filter: ${style === 'PRIMARY' ? 'brightness(1.08)' : 'brightness(0.97)'}; }
    &:disabled { opacity: 0.55; cursor: default; }
    &[aria-busy='true'] { cursor: progress; }
    ${focusRing}
    ${noMotion}
  `,

  spinner: css`
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid currentColor;
    border-top-color: transparent;
    animation: ${spin} 0.7s linear infinite;
    @media (prefers-reduced-motion: reduce) { animation-duration: 2.4s; }
  `,

  pill: (t: Tone) => css`
    display: inline-flex;
    align-items: center;
    padding: 3px 9px;
    border-radius: 20px;
    font-size: 11.5px;
    font-weight: 600;
    line-height: 1.2;
    white-space: nowrap;
    color: ${tone(t).fg};
    background: ${tone(t).bg};
  `,

  /** An inline note under a button row: expired, changed, no permission, offline. */
  problem: css`
    margin: 8px 0 0;
    font-size: 12.5px;
    line-height: 1.4;
    color: var(--wds-bad);
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: center;
  `,

  heading: css`
    margin: 0;
    font-size: 13.5px;
    font-weight: 700;
    color: var(--wds-fg);
    line-height: 1.3;
  `,

  note: css`
    margin: 0;
    font-size: 12px;
    color: var(--wds-muted);
    line-height: 1.4;
  `,

  iconBtn: css`
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: ${TARGET}px;
    height: ${TARGET}px;
    flex-shrink: 0;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--wds-muted);
    cursor: pointer;
    transition: color 0.15s, background 0.15s;
    &:hover:not(:disabled) { color: var(--wds-fg); background: var(--wds-muted-bg); }
    &:disabled { opacity: 0.5; cursor: default; }
    &[aria-pressed='true'], &[aria-expanded='true'] { color: var(--wds-primary); background: var(--wds-primary-soft); }
    ${focusRing}
    ${noMotion}
  `,

  field: css`
    width: 100%;
    min-height: ${TARGET}px;
    padding: 0 12px;
    border-radius: 10px;
    border: 1px solid var(--wds-border);
    background: var(--wds-bg);
    color: var(--wds-fg);
    font: inherit;
    font-size: 14px;
    &::placeholder { color: var(--wds-muted); }
    &:focus-visible { outline: 2px solid var(--wds-primary); outline-offset: 0; border-color: var(--wds-primary); }
    &[aria-invalid='true'] { border-color: var(--wds-bad); }
  `,
}
