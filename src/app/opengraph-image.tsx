import { ImageResponse } from 'next/og'

export const alt = 'BookType: type your way through great books'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

/** Share card in the cozy library style: parchment, ink, oxblood and gilt */
export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center',
          padding: 80, background: '#F4ECDD', fontFamily: 'Georgia, serif', color: '#2B2118',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 36 }}>
          <svg width="76" height="76" viewBox="0 0 48 48">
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
          <div style={{ fontSize: 44, fontWeight: 700 }}>BookType</div>
        </div>
        <div style={{ fontSize: 76, lineHeight: 1.1, maxWidth: 980 }}>Type your way through great books</div>
        <div style={{ display: 'flex', marginTop: 44, fontSize: 34 }}>
          <span>It was the best of times, it was the worst of t</span>
          <span style={{ borderLeft: '4px solid #7A2A24', color: '#7D6E57' }}>imes…</span>
        </div>
        <div style={{ display: 'flex', marginTop: 44, fontSize: 26, color: '#5C4C3A', fontFamily: 'sans-serif' }}>
          A page at a time · chapter by chapter · race your friends
        </div>
      </div>
    ),
    size
  )
}
