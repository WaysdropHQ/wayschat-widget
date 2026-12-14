import React from 'react'
import type { ItemKind } from '../types'

/**
 * The fixed icon list (CONTRACT: `Icon`) drawn as 24px strokes. Each entry is
 * the inner markup of an svg; a name not in the table shows the item's kind
 * icon instead. Never a URL, never markup from the server.
 */
const P = (d: string) => <path d={d} />

const ICONS: Readonly<Record<string, React.ReactNode>> = {
  order: <><rect x="5" y="3" width="14" height="18" rx="2" />{P('M9 8h6M9 12h6M9 16h3')}</>,
  delivery: <>{P('M3 7h11v9H3z')}{P('M14 10h4l3 3v3h-7')}<circle cx="7" cy="18" r="1.6" /><circle cx="17" cy="18" r="1.6" /></>,
  job: <><rect x="3" y="7" width="18" height="13" rx="2" />{P('M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18')}</>,
  route: <><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" />{P('M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7')}</>,
  stop: <>{P('M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z')}<circle cx="12" cy="9.5" r="2.5" /></>,
  product: <>{P('M12 3l8 4.5v9L12 21l-8-4.5v-9z')}{P('M4 7.5l8 4.5 8-4.5M12 12v9')}</>,
  draft: <>{P('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z')}{P('M14 3v5h5M9 13h6M9 17h4')}</>,
  offer: <>{P('M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z')}<circle cx="7.5" cy="7.5" r="1.2" /></>,
  person: <><circle cx="12" cy="8" r="4" />{P('M4 21a8 8 0 0 1 16 0')}</>,
  channel: <>{P('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1')}{P('M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1')}</>,
  post: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="1.6" />{P('M21 16l-5-5-9 9')}</>,
  place: <>{P('M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z')}<circle cx="12" cy="9.5" r="2.5" /></>,
  package: <>{P('M12 3l8 4.5v9L12 21l-8-4.5v-9z')}{P('M4 7.5l8 4.5 8-4.5M12 12v9')}</>,
  fleet: <>{P('M2 17V8h11v9M13 11h4l3 3v3h-7')}<circle cx="6" cy="18" r="1.6" /><circle cx="17" cy="18" r="1.6" /></>,
  transaction: <>{P('M7 7h13l-3-3M17 17H4l3 3')}</>,
  wallet: <>{P('M3 7a2 2 0 0 1 2-2h12v4')}<rect x="3" y="7" width="18" height="13" rx="2" />{P('M16 13.5h2')}</>,
  withdraw: <>{P('M12 3v12M7 10l5 5 5-5M4 20h16')}</>,
  'send-money': <>{P('M21 3L10 14M21 3l-7 18-4-7-7-4z')}</>,
  'top-up': <><circle cx="12" cy="12" r="9" />{P('M12 8v8M8 12h8')}</>,
  cart: <><circle cx="9" cy="20" r="1.4" /><circle cx="18" cy="20" r="1.4" />{P('M2 3h3l2.6 12.4a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 7H6')}</>,
  checkout: <><rect x="2" y="5" width="20" height="14" rx="2" />{P('M2 10h20M6 15h4')}</>,
  return: <>{P('M9 14L4 9l5-5')}{P('M4 9h10a6 6 0 0 1 0 12h-3')}</>,
  review: <>{P('M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z')}</>,
  star: <>{P('M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z')}</>,
  chat: <>{P('M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z')}</>,
  phone: <>{P('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z')}</>,
  share: <><circle cx="18" cy="5" r="2.4" /><circle cx="6" cy="12" r="2.4" /><circle cx="18" cy="19" r="2.4" />{P('M8.1 10.8l7.8-4.6M8.1 13.2l7.8 4.6')}</>,
  link: <>{P('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1')}{P('M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1')}</>,
  upload: <>{P('M12 16V4M7 9l5-5 5 5M4 20h16')}</>,
  file: <>{P('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z')}{P('M14 3v5h5')}</>,
  photo: <><rect x="3" y="5" width="18" height="15" rx="2" /><circle cx="12" cy="12.5" r="3.5" />{P('M8 5l1.5-2h5L16 5')}</>,
  voice: <><rect x="9" y="3" width="6" height="11" rx="3" />{P('M5 11a7 7 0 0 0 14 0M12 18v3')}</>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" />{P('M3 10h18M8 3v4M16 3v4')}</>,
  clock: <><circle cx="12" cy="12" r="9" />{P('M12 7v5l3 2')}</>,
  stock: <>{P('M3 8l9-5 9 5v8l-9 5-9-5z')}{P('M12 12V21M3 8l9 4 9-4')}</>,
  price: <>{P('M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z')}<circle cx="7.5" cy="7.5" r="1.2" /></>,
  weight: <>{P('M6 8h12l2 12H4z')}<circle cx="12" cy="5" r="2" /></>,
  tag: <>{P('M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z')}<circle cx="7.5" cy="7.5" r="1.2" /></>,
  settings: <><circle cx="12" cy="12" r="3" />{P('M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z')}</>,
  bell: <>{P('M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0')}</>,
  insights: <>{P('M4 20V10M10 20V4M16 20v-7M22 20H2')}</>,
  search: <><circle cx="11" cy="11" r="7" />{P('M21 21l-4.3-4.3')}</>,
  add: <>{P('M12 5v14M5 12h14')}</>,
  edit: <>{P('M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z')}</>,
  remove: <>{P('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3')}</>,
  check: <>{P('M5 12.5l4.5 4.5L19 7')}</>,
  close: <>{P('M6 6l12 12M18 6L6 18')}</>,
  refresh: <>{P('M20 11a8 8 0 0 0-14.5-3.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14.5 3.5L20 15M20 20v-5h-5')}</>,
  warning: <>{P('M12 3l10 18H2z')}{P('M12 10v5M12 18h.01')}</>,
  info: <><circle cx="12" cy="12" r="9" />{P('M12 11v6M12 7.5h.01')}</>,
  help: <><circle cx="12" cy="12" r="9" />{P('M9.5 9.5a2.5 2.5 0 1 1 3.6 2.3c-.7.4-1.1 1-1.1 1.7M12 17h.01')}</>,
  more: <><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></>,
  navigate: <>{P('M3 11l18-8-8 18-2-8z')}</>,
  earnings: <><circle cx="12" cy="12" r="9" />{P('M14.5 9a2.5 2 0 0 0-2.5-1.5c-1.7 0-2.5.8-2.5 2s.8 1.8 2.5 2 2.5.8 2.5 2-.8 2-2.5 2A2.5 2 0 0 1 9.5 15M12 6v1.5M12 16.5V18')}</>,
  vehicle: <>{P('M5 16V9l2-4h10l2 4v7M3 16h18')}<circle cx="7.5" cy="17.5" r="1.5" /><circle cx="16.5" cy="17.5" r="1.5" /></>,
  document: <>{P('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z')}{P('M14 3v5h5M9 13h6M9 17h6')}</>,
  store: <>{P('M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9a3 3 0 0 0 5.3 1.9A3 3 0 0 0 12 12a3 3 0 0 0 2.7-1.1A3 3 0 0 0 20 9M9 20v-5h6v5')}</>,
  team: <><circle cx="9" cy="8" r="3.5" />{P('M2 20a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a7 7 0 0 1 4 5.5')}</>,
  gift: <><rect x="3" y="8" width="18" height="4" rx="1" />{P('M5 12v9h14v-9M12 8v13M12 8c-2.5 0-4-1-4-2.5S9 3 10 3c1.5 0 2 2.5 2 5zM12 8c2.5 0 4-1 4-2.5S15 3 14 3c-1.5 0-2 2.5-2 5z')}</>,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" />{P('M8 11V7a4 4 0 0 1 8 0v4')}</>,
}

/** Not in the contract's list: the widget's own chrome. */
const CHROME: Readonly<Record<string, React.ReactNode>> = {
  history: <>{P('M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5')}{P('M12 7v5l3 2')}</>,
  'new-chat': <>{P('M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z')}</>,
  expand: <>{P('M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7')}</>,
  collapse: <>{P('M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7')}</>,
  back: <>{P('M15 18l-6-6 6-6')}</>,
  chevron: <>{P('M6 9l6 6 6-6')}</>,
  'chevron-right': <>{P('M9 6l6 6-6 6')}</>,
  send: <>{P('M12 19V5M5 12l7-7 7 7')}</>,
  backspace: <>{P('M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM17 9l-6 6M11 9l6 6')}</>,
  sparkle: <>{P('M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z')}</>,
  user: <><circle cx="12" cy="8" r="4" />{P('M4 21a8 8 0 0 1 16 0')}</>,
}

const KIND_ICON: Readonly<Record<ItemKind, string>> = {
  ORDER: 'order', DELIVERY: 'delivery', JOB: 'job', STOP: 'stop', ROUTE: 'route', PRODUCT: 'product',
  DRAFT: 'draft', OFFER: 'offer', PERSON: 'person', CHANNEL: 'channel', POST: 'post', PLACE: 'place',
  PACKAGE: 'package', FLEET: 'fleet', TRANSACTION: 'transaction', OTHER: 'info',
}

type Props = { name: string | null; kind?: ItemKind; size?: number; className?: string }

/** Decorative: the text beside it names the thing, so the svg is hidden from screen readers. */
export const Icon: React.FC<Props> = ({ name, kind = 'OTHER', size = 18, className }) => {
  const body = (name && (ICONS[name] ?? CHROME[name])) || ICONS[KIND_ICON[kind]]
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {body}
    </svg>
  )
}
