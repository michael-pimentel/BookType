import { ImageResponse } from 'next/og'
import { withDisplayFont, OG, OG_SIZE, OgFrame } from '@/lib/ogImage'

export const alt = 'You are invited to a typing race on BookType'
export const size = OG_SIZE
export const contentType = 'image/png'

/** The card a race invite shows when the link is pasted into a chat */
export default async function Image() {
  const lanes = [0.82, 0.64, 0.45]
  const colours = [OG.oxblood, '#3F5B80', OG.gilt]
  return new ImageResponse(
    (
      <OgFrame footer="Tap to join. No account needed.">
        <div style={{ display: 'flex', fontSize: 76, lineHeight: 1.05 }}>You&apos;re invited to a typing race</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22, marginTop: 40 }}>
          {lanes.map((p, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', position: 'relative', height: 40 }}>
              <div style={{ display: 'flex', position: 'absolute', left: 0, right: 0, top: 19, borderTop: `3px dashed ${OG.rule}` }} />
              <div style={{ display: 'flex', position: 'absolute', left: 0, top: 16, height: 8, width: `${p * 100}%`, background: colours[i], opacity: 0.3, borderRadius: 4 }} />
              <div style={{ display: 'flex', position: 'absolute', left: `${p * 100 - 3}%`, top: 0, width: 40, height: 40, borderRadius: 20, background: colours[i] }} />
              <div style={{ display: 'flex', position: 'absolute', right: 0, top: 0, width: 8, height: 40, background: OG.gilt }} />
            </div>
          ))}
        </div>
      </OgFrame>
    ),
    { ...size, ...(await withDisplayFont("BookTypeYou're invited to a typing race")) }
  )
}
