/**
 * WaysAI cards as the widget understands them: the wire contract
 * (`.v2-review/waysai/CONTRACT.md`, server `src/modules/assistant/contract/cards.ts`)
 * after `parse.ts` has validated it. Nothing in here is raw server data:
 * unknown tones, icons and card types never reach these types.
 */
import type { Money } from '../types'

export type { Money }

export type Tone = 'NEUTRAL' | 'INFO' | 'GOOD' | 'WARN' | 'BAD'

/** A fixed list of names; the widget maps each to its own drawing. Unknown names parse to null. */
export type IconName = string

export type ItemKind =
  | 'ORDER' | 'DELIVERY' | 'JOB' | 'STOP' | 'ROUTE' | 'PRODUCT' | 'DRAFT' | 'OFFER'
  | 'PERSON' | 'CHANNEL' | 'POST' | 'PLACE' | 'PACKAGE' | 'FLEET' | 'TRANSACTION' | 'OTHER'

export type Status = { readonly label: string; readonly tone: Tone }
export type Notice = { readonly text: string; readonly tone: Tone }

export type Choice = { readonly value: string; readonly label: string }

export type NumberUnit = 'MONEY' | 'WEIGHT' | 'COUNT' | 'PERCENT' | 'DAYS'

export type NumberInput = {
  readonly type: 'NUMBER'
  readonly unit: NumberUnit
  readonly currency: string | null
  readonly scale: number
  /** Whole-number strings at `scale`. */
  readonly min: string
  readonly max: string
  readonly suffix: string | null
  /** Empty: one value. Otherwise one value per row. */
  readonly rows: readonly { readonly key: string; readonly label: string }[]
}
export type TextInput = {
  readonly type: 'TEXT'
  readonly maxLength: number
  readonly placeholder: string | null
  readonly suggestions: readonly string[]
}
export type ChoiceInput = {
  readonly type: 'CHOICE'
  readonly options: readonly Choice[]
  readonly many: boolean
}
export type FileInput = {
  readonly type: 'FILE'
  readonly accept: readonly string[]
  readonly maxBytes: number
}
export type SimpleInput = NumberInput | TextInput | ChoiceInput | FileInput

export type Field = {
  readonly key: string
  readonly label: string
  readonly hint: string | null
  readonly required: boolean
  readonly secret: boolean
  readonly value: string | null
  readonly input: SimpleInput
}

export type FormInput = {
  readonly type: 'FORM'
  readonly title: string
  readonly fields: readonly Field[]
  readonly submitLabel: string
}
export type Input = SimpleInput | FormInput

export type ActionDo =
  | { readonly type: 'RUN' }
  | { readonly type: 'INPUT'; readonly input: Input }
  | {
      readonly type: 'CONFIRM'
      readonly title: string
      readonly body: string
      readonly yes: string
      readonly no: string
      readonly input: Input | null
    }
  | {
      readonly type: 'OPEN'
      readonly screen: string
      readonly params: Readonly<Record<string, string>>
      /** https, or a path on the page's own site; null when the server sent none. */
      readonly url: string | null
    }

export type Action = {
  readonly id: string
  readonly label: string
  readonly style: 'PRIMARY' | 'DEFAULT' | 'DANGER'
  readonly icon: IconName | null
  readonly do: ActionDo
  /** ISO-8601 UTC, or null. */
  readonly expiresAt: string | null
}

export type Item = {
  readonly id: string
  readonly imageUrl: string | null
  readonly icon: IconName | null
  readonly initials: string | null
  readonly eyebrow: string | null
  readonly title: string
  readonly subtitle: string | null
  readonly lines: readonly string[]
  readonly amount: Money | null
  readonly oldAmount: Money | null
  readonly amountNote: string | null
  readonly status: Status | null
  readonly notice: Notice | null
  readonly tags: readonly string[]
  readonly selected: boolean
  readonly disabled: boolean
  readonly actions: readonly Action[]
}

type CardBase = { readonly cardId: string; readonly rev: number }

export type ItemsCard = CardBase & {
  readonly type: 'ITEMS'
  readonly kind: ItemKind
  readonly title: string | null
  readonly note: string | null
  readonly layout: 'CAROUSEL' | 'LIST' | 'GRID'
  readonly items: readonly Item[]
  readonly selection: {
    readonly mode: 'ONE' | 'MANY'
    readonly min: number
    readonly max: number
    readonly submit: Action
  } | null
  readonly footer: readonly Action[]
}

export type ChangesCard = CardBase & {
  readonly type: 'CHANGES'
  readonly title: string
  readonly note: string | null
  readonly status: Status | null
  readonly rows: readonly {
    readonly id: string
    readonly title: string
    readonly changes: readonly { readonly label: string; readonly from: string | null; readonly to: string }[]
    readonly note: string | null
  }[]
  readonly actions: readonly Action[]
}

export type StatsCard = CardBase & {
  readonly type: 'STATS'
  readonly tiles: readonly {
    readonly label: string
    readonly value: string
    readonly note: string | null
    readonly tone: Tone
    readonly action: Action | null
  }[]
}

export type QuestionCard = CardBase & {
  readonly type: 'QUESTION'
  readonly about: Item | null
  readonly step: { readonly index: number; readonly total: number } | null
  readonly answered: string | null
  readonly choices: readonly Action[]
  readonly input: { readonly accepts: SimpleInput; readonly submit: Action } | null
}

export type ButtonsCard = CardBase & { readonly type: 'BUTTONS'; readonly actions: readonly Action[] }

export type UploadCard = CardBase & {
  readonly type: 'UPLOAD'
  readonly title: string
  readonly note: string | null
  readonly accept: readonly string[]
  readonly maxBytes: number
  readonly template: { readonly label: string; readonly url: string } | null
  readonly submit: Action
}

export type FormCard = CardBase & {
  readonly type: 'FORM'
  readonly title: string
  readonly note: string | null
  readonly fields: readonly Field[]
  readonly submit: Action
  readonly status: Status | null
}

export type LinkCard = CardBase & {
  readonly type: 'LINK'
  readonly icon: IconName
  readonly title: string
  readonly note: string | null
  readonly action: Action
}

export type Card =
  | ItemsCard
  | ChangesCard
  | StatsCard
  | QuestionCard
  | ButtonsCard
  | UploadCard
  | FormCard
  | LinkCard

export type StripItem = Item & {
  readonly jumpTo: { readonly messageId: string; readonly cardId: string } | null
}

export type Strip = {
  readonly count: number
  readonly summary: string
  readonly items: readonly StripItem[]
}

/** What a tap sends back. */
export type ActionValue =
  | { readonly type: 'NUMBER'; readonly value: string }
  | { readonly type: 'NUMBERS'; readonly values: Readonly<Record<string, string>> }
  | { readonly type: 'TEXT'; readonly value: string }
  | { readonly type: 'CHOICE'; readonly values: readonly string[] }
  | { readonly type: 'ITEMS'; readonly ids: readonly string[] }
  | { readonly type: 'FILE'; readonly uploadId: string }
  | { readonly type: 'FORM'; readonly fields: Readonly<Record<string, string>> }

export type CardUpdate = { readonly messageId: string; readonly card: Card }

export type TurnState = 'WORKING' | 'DONE' | 'STOPPED' | 'FAILED'

/** The `waysai-turn` socket event: what WaysAI is doing about one answer. */
export type TurnNews = {
  readonly chatId: string
  /** The id the answer will have. */
  readonly messageId: string
  readonly state: TurnState
  readonly text: string | null
  readonly canStop: boolean
  readonly canRetry: boolean
}

export type ActionProblemCode =
  | 'ACTION_EXPIRED'
  | 'ACTION_NOT_FOUND'
  | 'ACTION_CHANGED'
  | 'PERMISSION_REQUIRED'
  | 'VALUE_INVALID'

/** A problem the server named, with the details the contract gives it. */
export type ActionProblem = {
  readonly code: ActionProblemCode
  readonly message: string | null
  readonly field: string | null
  /** ACTION_EXPIRED: a looking action that shows it again. */
  readonly again: Action | null
  /** ACTION_CHANGED: the new cards (and the strip) that came with it. */
  readonly cards: readonly CardUpdate[]
  readonly strip: Strip | null
}

export type ProfileType = 'Personal' | 'Store' | 'Courier'

export type WaysAiProfile = {
  readonly profileId: string
  readonly type: string
  readonly name: string
  readonly imageUrl: string | null
  readonly current: boolean
}

export type ChatSummary = {
  readonly id: string
  readonly title: string
  readonly updatedAt: string
  readonly preview: string | null
}

export type WaysAiHome = {
  readonly chat: ChatSummary | null
  readonly profiles: readonly WaysAiProfile[]
  readonly suggestions: readonly Action[]
  readonly menu: readonly { readonly action: Action; readonly note: string | null }[]
  readonly strip: Strip
}

export type ChatPage<M> = { readonly chat: ChatSummary | null; readonly messages: M[]; readonly nextCursor: string | null }
export type ChatList = { readonly items: readonly ChatSummary[]; readonly nextCursor: string | null }
