/**
 * Where an OPEN button goes. The URL was already checked by the parser (https,
 * or a path on this site); this decides how to open it: our own site in the
 * same tab, anything else the server sent in a new one with no opener.
 */

const OWN_DOMAIN = 'waysdrop.com'

export const isOwnSite = (url: URL, pageOrigin: string | null = typeof window === 'undefined' ? null : window.location.origin): boolean =>
  (pageOrigin !== null && url.origin === pageOrigin) || url.hostname === OWN_DOMAIN || url.hostname.endsWith(`.${OWN_DOMAIN}`)

export const openLink = (href: string): void => {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.origin === window.location.origin)) return
  if (isOwnSite(url)) window.location.assign(url.href)
  else window.open(url.href, '_blank', 'noopener,noreferrer')
}
