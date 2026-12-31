import React, { useEffect, useRef } from 'react'
import { css } from '@emotion/css'

interface Props {
  isOpen: boolean
  isExpanded: boolean
  onClose: () => void
  children: React.ReactNode
}

export const ChatPanel: React.FC<Props> = ({ isOpen, isExpanded, onClose, children }) => {
  const panel = useRef<HTMLDivElement>(null)

  // Where the chat is the whole screen, a phone's keyboard covers its foot: fit it to what is left.
  useEffect(() => {
    const seen = window.visualViewport
    const el = panel.current
    if (!isOpen || !seen || !el) return undefined
    const fit = () => {
      // A keyboard, not a pinch zoom or a browser bar.
      const covered = seen.scale <= 1.01 && window.innerHeight - seen.height > 120
      if (covered) {
        el.style.setProperty('--wds-seen', `${seen.height}px`)
        el.style.setProperty('--wds-top', `${seen.offsetTop}px`)
      } else {
        el.style.removeProperty('--wds-seen')
        el.style.removeProperty('--wds-top')
      }
    }
    fit()
    seen.addEventListener('resize', fit)
    seen.addEventListener('scroll', fit)
    return () => {
      seen.removeEventListener('resize', fit)
      seen.removeEventListener('scroll', fit)
    }
  }, [isOpen])

  // Move focus into the chat when it opens, so a keyboard or screen-reader user starts there.
  useEffect(() => {
    if (isOpen) panel.current?.focus({ preventScroll: true })
  }, [isOpen])

  return (
    <div
      ref={panel}
      data-wds-root
      role="dialog"
      aria-label="Chat"
      aria-modal="false"
      aria-hidden={!isOpen}
      tabIndex={-1}
      className={styles.panel(isOpen, isExpanded)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) {
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <div className={styles.inner}>{children}</div>
    </div>
  )
}

const styles = {
  panel: (isOpen: boolean, isExpanded: boolean) => css`
    position: fixed;
    outline: none;
    background: var(--wds-bg);
    color: var(--wds-fg);
    font-family: inherit;
    z-index: 999998;
    transition: opacity 0.2s, transform 0.25s cubic-bezier(0.34, 1.2, 0.64, 1), visibility 0s linear ${isOpen ? '0s' : '0.25s'};
    opacity: ${isOpen ? 1 : 0};
    /* Hidden, not just transparent: a closed chat must not be reachable with Tab. */
    visibility: ${isOpen ? 'visible' : 'hidden'};
    pointer-events: ${isOpen ? 'auto' : 'none'};

    ${isExpanded
      ? `
      width: min(760px, calc(100vw - 32px));
      height: min(780px, calc(100vh - 120px));
      border-radius: 20px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.2), 0 4px 16px rgba(0,0,0,0.1);
      left: 50%;
      bottom: 60px;
      right: auto;
      translate: -50% 0%;
      transform: ${isOpen ? 'scale(1)' : 'scale(0.95)'};
      transform-origin: bottom center;
    `
      : `
      width: 400px;
      height: 620px;
      border-radius: 20px;
      box-shadow: 0 12px 48px rgba(0,0,0,0.16), 0 2px 8px rgba(0,0,0,0.08);
      right: 24px;
      bottom: 110px;
      transform: ${isOpen ? 'translateY(0) scale(1)' : 'translateY(16px) scale(0.97)'};
    `}

    overflow: hidden;

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }

    @media (max-width: 480px) {
      top: var(--wds-top, 0px) !important;
      left: 0 !important;
      right: 0 !important;
      bottom: auto !important;
      width: 100% !important;
      height: var(--wds-seen, 100%) !important;
      border-radius: 0 !important;
      translate: none !important;
    }
  `,
  inner: css`
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: inherit;
  `,
}
