import { useEffect, useState } from 'react'

/** A phone-sized screen: its own keyboard types numbers, and nothing opens over the chat by itself. */
const PHONE = '(max-width: 639px)'

export const isPhone = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE).matches

export const usePhone = (): boolean => {
  const [phone, setPhone] = useState(isPhone)
  useEffect(() => {
    const query = window.matchMedia?.(PHONE)
    if (!query) return undefined
    const update = () => setPhone(query.matches)
    update()
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])
  return phone
}
