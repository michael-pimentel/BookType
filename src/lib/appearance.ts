// Premium look-and-feel for the typing page, kept in this browser.

export const THEMES = {
  default: 'Default',
  sepia: 'Sepia',
  midnight: 'Midnight',
  forest: 'Forest',
  contrast: 'High contrast',
} as const
export const CARETS = { line: 'Line', block: 'Block', underline: 'Underline' } as const
export const SOUNDS = { off: 'Off', soft: 'Soft clicks', typewriter: 'Typewriter' } as const

export type ThemeId = keyof typeof THEMES
export type CaretId = keyof typeof CARETS
export type SoundId = keyof typeof SOUNDS

export interface Appearance {
  theme: ThemeId
  caret: CaretId
  sound: SoundId
  focusMode: boolean
}

export const DEFAULT_APPEARANCE: Appearance = { theme: 'default', caret: 'line', sound: 'off', focusMode: false }
const KEY = 'bt_appearance'

const pick = <T extends string>(v: unknown, options: Record<T, string>, fallback: T): T =>
  typeof v === 'string' && v in options ? (v as T) : fallback

export function readAppearance(): Appearance {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!s) return DEFAULT_APPEARANCE
    return {
      theme: pick(s.theme, THEMES, 'default'),
      caret: pick(s.caret, CARETS, 'line'),
      sound: pick(s.sound, SOUNDS, 'off'),
      focusMode: s.focusMode === true,
    }
  } catch {
    return DEFAULT_APPEARANCE
  }
}

export function saveAppearance(a: Appearance) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a))
  } catch {}
}

/** What actually applies: premium options fall back to the defaults without Premium */
export function effectiveAppearance(a: Appearance, premium: boolean): Appearance {
  return premium ? a : DEFAULT_APPEARANCE
}

/** The book page's reading prefs (font, size, smooth caret...), kept in this browser */
export const TYPING_PREFS_KEY = 'bt_typing_prefs'

/** Smooth caret is on unless turned off on the book page (it applies to races and drills too) */
export function readSmoothCaret(): boolean {
  try {
    return JSON.parse(localStorage.getItem(TYPING_PREFS_KEY) || 'null')?.smoothCaret !== false
  } catch {
    return true
  }
}
