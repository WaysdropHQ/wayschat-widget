# @waysdrop/chat

A floating support chat widget for React apps, backed by Socket.IO.

---

## Installation

```bash
npm install @waysdrop/chat
```

**Peer dependencies** — install these if not already in your project:

```bash
npm install react react-dom
```

---

## Usage

```tsx
import { ChatWidget } from '@waysdrop/chat'

export default function App() {
  return (
    <ChatWidget
      config={{
        serverUrl: 'https://socket.waysdrop.com',
        apiUrl: 'https://api.waysdrop.com',
      }}
    />
  )
}
```

Mount `<ChatWidget />` once at the root of your app. It renders a floating button and manages its own panel state internally.

---

## Config

```ts
type ChatConfig = {
  serverUrl: string       // Socket.IO server URL
  apiUrl: string          // REST base URL (used for file uploads)
  token?: string          // JWT for authenticated users — omit for visitor flow
  visitorId?: string      // Pass a returning visitor's ID to restore chat history
  theme?: 'light' | 'dark' | 'system'  // defaults to 'system'
  primaryColor?: string   // any valid CSS color — defaults to Waysdrop blue
  webSession?: boolean    // signed in by an httpOnly cookie (no token): send it, and X-Waysdrop-Client: web, to apiUrl only
}
```

## WaysAI

When the server has WaysAI for the person, the chat becomes WaysAI. It works for signed-in customers, stores and couriers (one profile switcher), and for guests with guest tasks only.

- **Cards.** The server sends cards (`ITEMS` as carousel, list, grid or picker, `CHANGES`, `STATS`, `QUESTION`, `BUTTONS`, `UPLOAD`, `FORM`, `LINK`) in a message's `attachments`. They go through a strict parser (`src/waysai/parse.ts`): what it does not understand is dropped, it never throws, and server text is only ever rendered as text. A card with a higher `rev` replaces the older one by `cardId`.
- **Actions.** One tap sends one request with one `Idempotency-Key`; a retry of the same tap sends the same key. Problems (expired, changed, no permission, offline) show where the tap was made. `OPEN` links open in the same tab for our own site and only `https` links otherwise.
- **While it works.** The chat says what WaysAI is doing (socket event `waysai-turn`), and Send becomes Stop after two seconds. An answer that goes quiet is read again, then offers "Try again".
- **Buttons that ran out** ask for a fresh one (`POST /v2/waysai/actions/:id/renew`). The first tap never does the action.
- **Phones** (under 640 px) type numbers with their own keyboard, and no answer tray opens by itself.
- **Guests** prove who they are with `X-Visitor-Id` on every `/v2/waysai/*` call. Signed-in people use the `token`, or the cookie with `webSession: true`.
- The panel, the answer tray and the history are loaded when the chat first opens, so the closed widget stays small.

### Try it without a server

`dev/` holds a mock server with a fixture for every card and problem, and a harness page:

```bash
node dev/build.mjs         # bundles dev/harness.tsx into dev/.out
node dev/mock-server.mjs   # port 4010 (needs socket.io from a sibling checkout, see the file)
```

Open http://localhost:4010; `?theme=dark` and `?as=guest` switch the mode. Messages with "slow", "rounds", "failed", "lost" or "question" show those cases, and `/__set?renew=gone` or `none` change how buttons are renewed.

### Tests

`npm test` runs the unit tests (`src/**/*.test.ts`) with node's own runner; `npm run typecheck` checks all code, tests included.

**Visitor flow** — when `token` is omitted, the widget assigns the user a `visitorId` on first connect and persists it to `localStorage` automatically. On subsequent loads, it reads it back. You can also manage this yourself:

```ts
import { loadVisitorId, saveVisitorId, clearVisitorId } from '@waysdrop/chat'

loadVisitorId()        // reads from localStorage
saveVisitorId(id)      // writes to localStorage
clearVisitorId()       // clears — use on logout
```

**Authenticated flow** — pass a `token` (JWT). The socket server resolves the user from it. No `visitorId` needed. If the token changes at runtime (user logs in after mount), the widget automatically destroys the old socket connection and reconnects with the new token.

**Theming** — `theme` controls the color scheme. `system` follows the OS `prefers-color-scheme`. `light` and `dark` force it regardless of the OS setting. `primaryColor` accepts any valid CSS color value:

```tsx
<ChatWidget
  config={{
    serverUrl: '...',
    apiUrl: '...',
    theme: 'dark',
    primaryColor: '#7c3aed',
  }}
/>
```

---

## Hooks

### `useChat(config)`

The underlying hook `ChatWidget` uses internally. Expose it if you want to build a custom UI on top of the same socket logic.

```ts
const {
  status,       // 'idle' | 'connecting' | 'connected' | 'error'
  role,         // 'VISITOR' | 'USER' | 'ADMIN'
  messages,     // ChatMessage[]
  error,        // SocketError | null
  visitorId,    // string | null
  chatId,       // string | null
  visitorInfo,  // VisitorInfo | null
  setVisitorInfo,
  sendMessage,  // (content: string, info?: VisitorInfo) => void
  sendFile,     // (file: File, content?: string, info?: VisitorInfo) => Promise<void>
} = useChat(config)
```

`sendMessage` and `sendFile` accept an optional `VisitorInfo` argument for the first message in a visitor session. `sendFile` also accepts an optional `content` string to send text alongside the file in a single message.

---

## Types

```ts
type ChatMessage = {
  id: string
  content?: string | null
  file?: string | null
  externalId?: string | null
  direction: 'INBOUND' | 'OUTBOUND'
  senderRole: 'VISITOR' | 'USER' | 'MEMBER' | 'BOT'
  type: string
  createdAt: string
}

type VisitorInfo = {
  email: string
  name?: string
  phone?: string
}

type SocketError = {
  code: number
  message: string
}
```

---

## Versioning

After changes, bump the version and publish:

```bash
npm version patch   # bug fix
npm version minor   # new feature
npm version major   # breaking change

npm publish --access public
git push origin main --tags
```

---

## Socket Events

For reference — what the widget sends and listens to.

| Direction        | Event                   | Payload                     |
|------------------|-------------------------|-----------------------------|
| Client → Server  | `support-send-message`  | `SupportSendMessageDTO`     |
| Server → Client  | `connected`             | `ConnectedPayload`          |
| Server → Client  | `support-message-sent`  | `SupportMessageSentPayload` |
| Server → Client  | `support-new-message`   | `SupportNewMessagePayload`  |
| Server → Client  | `error`                 | `SocketError`               |