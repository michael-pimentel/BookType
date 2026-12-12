// Cookie preferences. BookType only uses storage it needs to work; the one
// optional kind is remembering things on this device when you're not signed
// in (your place in books, race history). People can turn that off.

export const CONSENT_KEY = 'bt_consent'
export const CONSENT_EVENT = 'bt-consent'
// Named here rather than imported: those modules import this one
const GUEST_COOKIE = 'bt_guest_pos'
const RACE_KEY = 'bt_race'

export interface Consent {
  /** Remember progress and race history on this device */
  device: boolean
  /** They've seen the notice and made a choice (or pressed OK) */
  decided: boolean
}

export function readConsent(): Consent {
  try {
    const c = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null')
    if (c && typeof c.device === 'boolean') return { device: c.device, decided: true }
  } catch {}
  return { device: true, decided: false }
}

/** May we keep optional things on this device? (Yes until they say no.) */
export function deviceStorageAllowed(): boolean {
  if (typeof window === 'undefined') return false
  return readConsent().device
}

export function saveConsent(device: boolean) {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ device, at: new Date().toISOString() }))
    if (!device) {
      document.cookie = `${GUEST_COOKIE}=; Path=/; Max-Age=0`
      localStorage.removeItem(RACE_KEY)
    }
  } catch {}
  window.dispatchEvent(new Event(CONSENT_EVENT))
}
