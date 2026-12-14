// Shared pieces for the share images (Open Graph cards): the cozy-library
// colours, the Reading Room mark, and Fraunces loaded from Google Fonts.

export const OG_SIZE = { width: 1200, height: 630 }

export const OG = {
  parchment: '#F4ECDD',
  paper: '#FBF7EE',
  ink: '#2B2118',
  walnut: '#5C4C3A',
  oxblood: '#7A2A24',
  gilt: '#D4A64F',
  rule: '#E2D3BA',
}

type Font = { name: string; data: ArrayBuffer; weight: 600; style: 'normal' }

/** Image options with Fraunces loaded; without it (offline) the default font is used */
export async function withDisplayFont(text: string): Promise<{ fonts?: Font[] }> {
  const fonts = await displayFont(text)
  return fonts.length ? { fonts } : {}
}

/**
 * Fraunces for headings and big numbers (empty if it can't load). The whole
 * Latin font, not a subset: every line on the card falls back to it.
 */
export async function displayFont(_text?: string): Promise<Font[]> {
  try {
    const css = await (
      await fetch('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@144,600', {
        // An old user agent gets TrueType, which the image renderer needs
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 6.1) AppleWebKit/534.30 (KHTML, like Gecko) Safari/534.30' },
      })
    ).text()
    // Google splits the font by script; take the basic Latin part (U+0000-00FF).
    // TrueType, OpenType or WOFF (not WOFF2, which the renderer can't read).
    const blocks = css.split('@font-face').filter((b) => b.includes('src:'))
    const latin = blocks.find((b) => /U\+0000-00FF/i.test(b)) ?? blocks[blocks.length - 1] ?? ''
    const url = latin.match(/src: url\((.+?)\) format\('(?:opentype|truetype|woff)'\)/)?.[1]
    if (!url) return []
    const data = await (await fetch(url)).arrayBuffer()
    return [{ name: 'Fraunces', data, weight: 600, style: 'normal' }]
  } catch {
    return []
  }
}

/** The Reading Room mark */
export function OgMark({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      <path d="M7 45V20.5a17 17 0 0 1 34 0V45z" fill="#7A2A24" />
      <path d="M11.5 41V21a12.5 12.5 0 0 1 25 0v20z" fill="#F4E3C1" />
      <rect x="13.2" y="27.5" width="3.6" height="13.5" rx=".6" fill="#7A2A24" />
      <rect x="17.3" y="24.5" width="3.2" height="16.5" rx=".6" fill="#2B2118" />
      <rect x="21" y="29" width="4.2" height="12" rx=".6" fill="#D4A64F" />
      <rect x="26.6" y="26.5" width="3.4" height="14.6" rx=".6" fill="#3F6B4E" transform="rotate(14 28.3 41)" />
      <rect x="31.4" y="28.5" width="3.4" height="12.5" rx=".6" fill="#7A2A24" />
      <rect x="9.5" y="41" width="29" height="2.4" rx=".6" fill="#D4A64F" />
      <path d="M21.6 4.2h4.8l-.9 4h-3z" fill="#D4A64F" />
    </svg>
  )
}

/** The frame every card shares: parchment, a paper card, the mark and name */
export function OgFrame({ children, footer }: { children: React.ReactNode; footer: string }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', background: OG.parchment, padding: 40, fontFamily: 'Fraunces' }}>
      <div
        style={{
          flex: 1, display: 'flex', flexDirection: 'column', background: OG.paper, border: `2px solid ${OG.rule}`,
          borderRadius: 24, padding: '48px 64px', color: OG.ink,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <OgMark size={56} />
          <div style={{ fontSize: 36 }}>BookType</div>
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingTop: 16 }}>{children}</div>
        <div style={{ display: 'flex', fontSize: 26, color: OG.walnut, fontFamily: 'sans-serif' }}>{footer}</div>
      </div>
    </div>
  )
}
