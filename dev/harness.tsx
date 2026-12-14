import React from 'react'
import { createRoot } from 'react-dom/client'
import { ChatWidget } from '../src'

const q = new URLSearchParams(location.search)
const theme = (q.get('theme') as 'light' | 'dark' | null) ?? 'light'
document.body.classList.toggle('dark', theme === 'dark')

createRoot(document.getElementById('root')!).render(
  <ChatWidget
    config={{
      serverUrl: location.origin,
      apiUrl: location.origin,
      theme,
      token: q.get('as') === 'guest' ? undefined : 'mock-member-token',
    }}
  />,
)
