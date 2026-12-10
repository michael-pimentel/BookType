export const THEME_KEY = 'bt_theme'

/**
 * Runs before first paint (inlined in <head>) so the page never flashes the
 * wrong theme. Uses the saved choice, else the system setting.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d)}catch(e){}})()`
