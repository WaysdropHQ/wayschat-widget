// Fixtures for every WaysAI card and state, in the wire shape of CONTRACT.md.
// Used by dev/mock-server.mjs only; never shipped (package `files` is dist).

export const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const money = (minor) => ({ amountMinor: String(minor), currency: 'NGN', scale: 2 })
const iso = (offsetMin) => new Date(Date.now() + offsetMin * 60_000).toISOString()

const act = (id, label, style = 'DEFAULT', extra = {}) => ({ id, label, style, icon: null, do: { type: 'RUN' }, expiresAt: null, ...extra })
const open = (id, label, url) => ({ id, label, style: 'DEFAULT', icon: 'link', do: { type: 'OPEN', screen: 'ORDER', params: {}, url }, expiresAt: null })

const item = (o) => ({
  imageUrl: null, icon: null, initials: null, eyebrow: null, subtitle: null, lines: [], amount: null, oldAmount: null,
  amountNote: null, status: null, notice: null, tags: [], selected: false, disabled: false, actions: [], ...o,
})

/** A button that asks for a number first. */
export const priceButton = (id, expiresAt) => ({
  id, label: 'Set fee', style: 'DEFAULT', icon: 'wallet', expiresAt,
  do: { type: 'INPUT', input: { type: 'NUMBER', unit: 'MONEY', currency: 'NGN', scale: 2, min: '10000', max: '500000000', suffix: null, rows: [] } },
})

export const orders = (rev = 1, accepted = false) => ({
  type: 'ITEMS', cardId: uuid(1), rev, kind: 'ORDER', title: 'Orders', note: '2 orders', layout: 'CAROUSEL', selection: null, footer: [],
  items: [
    item({
      id: 'o1', icon: 'order', title: '#WD-10248', subtitle: 'Chiamaka Obi · Yaba · Today, 10:42',
      status: accepted ? { label: 'Accepted', tone: 'GOOD' } : { label: 'New', tone: 'INFO' },
      lines: ['2x Indomie Chicken Noodles 70g (40 pack), 1x Peak Full Cream Milk Tin 400g'],
      amountNote: 'Paid · Card', amount: money(2495000),
      actions: accepted
        ? [open('open-o1', 'Open', 'https://waysdrop.com/orders/WD-10248')]
        : [
            act('ok:accept-o1', 'Accept', 'PRIMARY', { icon: 'check' }),
            { id: 'decline-o1', label: 'Decline', style: 'DANGER', icon: 'close', expiresAt: null, do: {
              type: 'CONFIRM', title: 'Decline order #WD-10248?', body: 'The buyer is refunded in full. Tell them why.', yes: 'Decline order', no: 'Keep order',
              input: { type: 'TEXT', maxLength: 200, placeholder: 'Reason for the buyer', suggestions: ['Out of stock', 'Closing early'] } } },
            open('open-o1', 'Open', 'https://waysdrop.com/orders/WD-10248'),
          ],
    }),
    item({
      id: 'o2', icon: 'order', title: '#WD-10247', subtitle: 'Tunde Bakare · Surulere · Today, 09:15',
      status: { label: 'New', tone: 'INFO' }, lines: ['1x Coca-Cola 50cl (12 pack), Chips 150g'],
      amountNote: 'Pay on delivery', amount: money(1180000),
      notice: { text: 'Stock is low for 1 item', tone: 'WARN' },
      actions: [act('expired:accept-o2', 'Accept', 'PRIMARY', { expiresAt: iso(-3) }), priceButton('expired:price-o2', iso(-3)), open('open-o2', 'Open', 'https://waysdrop.com/orders/WD-10247')],
    }),
    item({ id: 'o3', icon: 'order', title: '#WD-10246', subtitle: 'Ada Eze · Ikeja', status: { label: 'Preparing', tone: 'WARN' }, amountNote: 'Paid · Wallet', amount: money(560000), actions: [act('changed:ready-o3', 'Mark ready', 'PRIMARY')] }),
  ],
})

export const chips = () => ({
  type: 'BUTTONS', cardId: uuid(2), rev: 1,
  actions: [act('ok:look-low', 'Low stock'), act('perm:publish', 'Publish offers'), act('invalid:price', 'Change a price'), act('slow:sales', 'Today\'s sales'), act('fail:once', 'Sync inventory')],
})

const product = (id, title, price, stock, extra = {}) => item({
  id, icon: 'product', title, amount: money(price), amountNote: stock, ...extra,
})

export const picker = () => ({
  type: 'ITEMS', cardId: uuid(3), rev: 1, kind: 'PRODUCT', title: 'Choose products', note: 'Tap one or more, then continue.', layout: 'GRID', footer: [],
  selection: { mode: 'MANY', min: 1, max: 3, submit: act('ok:picked', 'Continue with selected', 'PRIMARY') },
  items: [
    product('p1', 'Peak Full Cream Milk Tin 400g', 315000, '40 in stock'),
    product('p2', 'Mama Gold Rice 5kg', 890000, '6 in stock', { selected: true }),
    product('p3', 'Indomie Chicken Noodles 70g (40 pack)', 980000, '24 in stock', { tags: ['Has an offer'] }),
    product('p4', 'Coca-Cola 50cl (12 pack)', 540000, '18 in stock'),
    product('p5', 'Hollandia Yoghurt 1L', 230000, 'Out of stock', { disabled: true, notice: { text: 'Out of stock', tone: 'BAD' } }),
    product('p6', 'Whole store', 0, '12 products', { amount: null, icon: 'store' }),
  ],
})

export const delivery = () => ({
  type: 'ITEMS', cardId: uuid(4), rev: 1, kind: 'DELIVERY', title: 'Your delivery', note: null, layout: 'LIST', selection: null,
  footer: [act('ok:share', 'Share link', 'DEFAULT', { icon: 'share' })],
  items: [item({
    id: 'd1', icon: 'delivery', eyebrow: 'Delivery 1 of 1', title: 'Lekki Phase 1 to Yaba', subtitle: 'Courier is on the way',
    lines: ['Picked up 10:58', 'Arrives about 11:20'], status: { label: 'On the way', tone: 'INFO' }, amount: money(150000), oldAmount: money(200000), amountNote: 'Delivery fee',
    tags: ['Small', 'Fragile'],
    actions: [{ id: 'call', label: 'Call courier', style: 'DEFAULT', icon: 'phone', expiresAt: null, do: { type: 'OPEN', screen: 'TRACKING', params: {}, url: 'https://waysdrop.com/track/ABC123' } }],
  })],
})

export const changes = (rev = 1) => ({
  type: 'CHANGES', cardId: uuid(5), rev, title: 'Stock and price changes', note: 'and 34 more in the file', status: { label: 'Not saved yet', tone: 'WARN' },
  rows: [
    { id: 'c1', title: 'Peak Full Cream Milk Tin 400g', note: null, changes: [{ label: 'Stock', from: '40', to: '55' }, { label: 'Price', from: '₦3,150', to: '₦3,300' }] },
    { id: 'c2', title: 'Mama Gold Rice 5kg', note: 'Weight is missing', changes: [{ label: 'Stock', from: '6', to: '20' }] },
    { id: 'c3', title: 'New: Garri 2kg', note: null, changes: [{ label: 'Price', from: null, to: '₦1,200' }] },
  ],
  actions: [act('ok:apply', 'Apply changes', 'PRIMARY'), act('ok:undo', 'Undo')],
})

export const stats = () => ({
  type: 'STATS', cardId: uuid(6), rev: 1,
  tiles: [
    { label: 'Today\'s orders', value: '5', note: '7 active in total', tone: 'NEUTRAL', action: null },
    { label: 'Sales this week', value: '₦21,550', note: 'From 2 delivered orders', tone: 'GOOD', action: null },
    { label: 'Stock alerts', value: '4', note: '2 out of stock', tone: 'BAD', action: act('ok:look-low', 'Show stock alerts') },
    { label: 'Balance', value: '₦86,000', note: 'Pays out Friday', tone: 'INFO', action: null },
  ],
})

export const weightQuestion = (rev = 1, answered = null) => ({
  type: 'QUESTION', cardId: uuid(7), rev, answered,
  about: item({ id: 'q1', icon: 'product', title: 'Ofada Rice 2kg', subtitle: 'Missing: weight', amount: money(520000) }),
  step: { index: 2, total: 4 },
  choices: [],
  input: { accepts: { type: 'NUMBER', unit: 'WEIGHT', currency: null, scale: 3, min: '10', max: '50000', suffix: null, rows: [] }, submit: act('ok:weight', 'Send weight', 'PRIMARY') },
})

export const categoryQuestion = () => ({
  type: 'QUESTION', cardId: uuid(8), rev: 1, about: null, step: { index: 1, total: 4 }, answered: null,
  choices: [act('ok:cat-g', 'Groceries', 'PRIMARY'), act('ok:cat-d', 'Drinks'), act('ok:cat-h', 'Household'), act('ok:cat-o', 'Something else')],
  input: { accepts: { type: 'TEXT', maxLength: 60, placeholder: 'Type a category', suggestions: ['Snacks', 'Baby'] }, submit: act('ok:cat-text', 'Send', 'PRIMARY') },
})

export const answered = () => ({
  type: 'QUESTION', cardId: uuid(9), rev: 2, about: null, step: null, choices: [], input: null, answered: 'Category: Groceries',
})

export const upload = () => ({
  type: 'UPLOAD', cardId: uuid(10), rev: 1, title: 'Upload your products', note: 'A spreadsheet or PDF of what you sell. I will work out what each column is.',
  accept: ['.csv', '.xlsx', 'application/pdf'], maxBytes: 5 * 1024 * 1024, template: { label: 'Download the template', url: 'https://waysdrop.com/templates/products.csv' },
  submit: act('ok:file', 'Read file', 'PRIMARY'),
})

export const form = () => ({
  type: 'FORM', cardId: uuid(11), rev: 1, title: 'Connect WooCommerce', note: 'Your keys go straight to the connection. They are not saved in this chat.', status: null,
  fields: [
    { key: 'url', label: 'Store address', hint: 'For example https://myshop.com', required: true, secret: false, value: null, input: { type: 'TEXT', maxLength: 200, placeholder: 'https://', suggestions: [] } },
    { key: 'key', label: 'Consumer key', hint: null, required: true, secret: true, value: null, input: { type: 'TEXT', maxLength: 200, placeholder: null, suggestions: [] } },
    { key: 'kind', label: 'What to sync', hint: null, required: true, secret: false, value: 'ALL', input: { type: 'CHOICE', many: false, options: [{ value: 'ALL', label: 'Products and stock' }, { value: 'STOCK', label: 'Stock only' }] } },
    { key: 'fee', label: 'Handling fee', hint: 'Optional', required: false, secret: false, value: null, input: { type: 'NUMBER', unit: 'MONEY', currency: 'NGN', scale: 2, min: '0', max: '10000000', suffix: null, rows: [] } },
  ],
  submit: act('invalid:connect', 'Connect', 'PRIMARY'),
})

export const link = () => ({
  type: 'LINK', cardId: uuid(12), rev: 1, icon: 'withdraw', title: 'Withdraw money', note: 'Money out opens in the app, where it is protected.',
  action: { id: 'open-withdraw', label: 'Open Withdraw', style: 'PRIMARY', icon: null, expiresAt: null, do: { type: 'OPEN', screen: 'WITHDRAW', params: {}, url: 'https://waysdrop.com/wallet/withdraw' } },
})

export const unknownCard = () => ({ type: 'HOLOGRAM', cardId: uuid(99), rev: 1, whatever: true })

export const optionsQuestion = () => ({
  type: 'QUESTION', cardId: uuid(13), rev: 1, about: item({ id: 'q2', icon: 'product', title: 'Indomie Noodles', subtitle: 'Price for each size' }), step: null, answered: null, choices: [],
  input: { accepts: { type: 'NUMBER', unit: 'MONEY', currency: 'NGN', scale: 2, min: '100', max: '100000000', suffix: null, rows: [{ key: 's', label: 'Small' }, { key: 'l', label: 'Large' }] }, submit: act('ok:prices', 'Save prices', 'PRIMARY') },
})

export const inputActions = {
  stock: { id: 'ok:stock', label: 'Set stock', style: 'DEFAULT', icon: 'stock', expiresAt: null, do: { type: 'INPUT', input: { type: 'NUMBER', unit: 'COUNT', currency: null, scale: 0, min: '0', max: '100000', suffix: 'units', rows: [] } } },
  percent: { id: 'ok:percent', label: 'Set discount', style: 'DEFAULT', icon: 'offer', expiresAt: null, do: { type: 'INPUT', input: { type: 'NUMBER', unit: 'PERCENT', currency: null, scale: 0, min: '1', max: '90', suffix: null, rows: [] } } },
  choice: { id: 'ok:choice', label: 'Pick a day', style: 'DEFAULT', icon: 'calendar', expiresAt: null, do: { type: 'INPUT', input: { type: 'CHOICE', many: true, options: [{ value: 'mon', label: 'Monday' }, { value: 'tue', label: 'Tuesday' }, { value: 'wed', label: 'Wednesday' }] } } },
  file: { id: 'ok:filein', label: 'Send a photo', style: 'DEFAULT', icon: 'photo', expiresAt: null, do: { type: 'INPUT', input: { type: 'FILE', accept: ['image/*'], maxBytes: 2 * 1024 * 1024 } } },
  money: { id: 'ok:money', label: 'Set budget', style: 'DEFAULT', icon: 'wallet', expiresAt: null, do: { type: 'INPUT', input: { type: 'NUMBER', unit: 'MONEY', currency: 'NGN', scale: 2, min: '10000', max: '500000000', suffix: null, rows: [] } } },
  form: { id: 'ok:forminput', label: 'Add address', style: 'DEFAULT', icon: 'place', expiresAt: null, do: { type: 'INPUT', input: { type: 'FORM', title: 'New address', submitLabel: 'Save address', fields: [
    { key: 'label', label: 'Name', hint: null, required: true, secret: false, value: null, input: { type: 'TEXT', maxLength: 60, placeholder: 'Home', suggestions: [] } },
    { key: 'note', label: 'Note for the courier', hint: null, required: false, secret: false, value: null, input: { type: 'TEXT', maxLength: 100, placeholder: null, suggestions: [] } } ] } } },
}

export const strip = () => ({
  count: 3, summary: '2 orders · 1 offer',
  items: [
    { ...item({ id: 's1', icon: 'order', title: '#WD-10248 · Chiamaka', status: { label: 'New order', tone: 'INFO' }, amount: money(2495000), actions: [act('ok:accept-o1', 'Accept', 'PRIMARY')] }), jumpTo: { messageId: 'm-orders', cardId: uuid(1) } },
    { ...item({ id: 's2', icon: 'order', title: '#WD-10247 · Tunde', status: { label: 'New order', tone: 'INFO' }, amount: money(1180000), actions: [act('ok:accept-o2', 'Accept', 'PRIMARY')] }), jumpTo: { messageId: 'm-orders', cardId: uuid(1) } },
    { ...item({ id: 's3', icon: 'offer', title: 'Buy 2, get 1 free', subtitle: 'Offer draft', actions: [act('ok:publish', 'Publish', 'PRIMARY')] }), jumpTo: null },
  ],
})

export const home = (guest) => ({
  chat: { id: 'chat-1', title: 'Orders and stock', updatedAt: iso(-5), preview: 'Showing your orders' },
  profiles: guest ? [] : [
    { profileId: 'p-store', type: 'Store', name: 'Cou Store', imageUrl: null, current: true },
    { profileId: 'p-personal', type: 'Personal', name: 'Ada Eze', imageUrl: null, current: false },
    { profileId: 'p-courier', type: 'Courier', name: 'Cou Riders', imageUrl: null, current: false },
  ],
  suggestions: [act('ok:look-orders', 'Show new orders'), act('ok:look-low', 'Low stock'), act('ok:look-sales', 'Today\'s sales'), act('ok:upload', 'Upload products')],
  menu: [
    { action: act('ok:menu-upload', 'Upload products', 'DEFAULT', { icon: 'upload' }), note: 'CSV, Excel or PDF' },
    { action: act('ok:menu-offer', 'Create an offer', 'DEFAULT', { icon: 'offer' }), note: 'Flash deal, % off, buy 2 get 1' },
    { action: act('ok:menu-person', 'Talk to a person', 'DEFAULT', { icon: 'chat' }), note: null },
  ],
  strip: guest ? { count: 0, summary: '', items: [] } : strip(),
})

const bot = (id, content, cards, t) => ({ id, direction: 'OUTBOUND', senderRole: 'BOT', type: 'TEXT', content, createdAt: iso(t), attachments: cards })
const me = (id, content, t) => ({ id, direction: 'INBOUND', senderRole: 'USER', type: 'TEXT', content, createdAt: iso(t) })

/** The whole conversation: every card once, plus an unknown card that must be dropped. */
export const conversation = (state) => [
  bot('m-hi', "Hi, I'm WaysAI, your store assistant. I can add products from a file, create offers, check orders and update stock. What would you like to do?", [], -60),
  me('m-u1', 'show new orders', -58),
  bot('m-orders', 'You have 2 new, 1 being prepared.', [state.ordersCard, unknownCard()], -57),
  bot('m-chips', 'Anything else?', [chips()], -56),
  bot('m-picker', "Which products is it for? Tap one or more, then continue.", [picker()], -50),
  bot('m-delivery', 'Here is your delivery.', [delivery()], -45),
  bot('m-changes', 'These changes are ready. Nothing is saved until you apply them.', [state.changesCard], -40),
  bot('m-stats', 'Your numbers for today.', [stats()], -35),
  bot('m-q1', 'Which category is Ofada Rice 2kg in?', [categoryQuestion()], -30),
  bot('m-ans', null, [answered()], -29),
  bot('m-q2', 'How much does one Ofada Rice 2kg weigh when packed? Couriers use this to price delivery.', [state.weightCard], -25),
  bot('m-q3', 'Set the price for each size.', [optionsQuestion()], -24),
  bot('m-upload', null, [upload()], -20),
  bot('m-form', null, [form()], -15),
  bot('m-link', 'Withdrawals are finished in the app.', [link()], -10),
  bot('m-inputs', 'Quick tests for each kind of answer.', [{ type: 'BUTTONS', cardId: uuid(14), rev: 1, actions: Object.values(inputActions) }], -5),
]

export const chatList = [
  { id: 'chat-1', title: 'Orders and stock', updatedAt: iso(-5), preview: 'Showing your orders' },
  { id: 'chat-2', title: 'Uploaded prices.csv', updatedAt: iso(-60 * 26), preview: 'Published 4 products. They are live.' },
  { id: 'chat-3', title: 'Flash deal on Coca-Cola 50cl', updatedAt: iso(-60 * 24 * 3), preview: 'Your flash deal is live for the next 24 hours.' },
  { id: 'chat-4', title: 'Accepted 2 new orders', updatedAt: iso(-60 * 24 * 20), preview: 'Accepted #WD-10231 and #WD-10230' },
]
