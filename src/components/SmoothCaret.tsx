'use client'

// A caret that glides from letter to letter instead of jumping.
//
// It's one absolutely positioned element, rendered as a direct child of the
// (position: relative) typing box, moved with a CSS transform to wherever the
// current letter's span is. Measuring with offsetLeft/offsetTop gives
// positions in the box's content coordinates, so it scrolls with the text and
// needs no scroll handling. The letter span keeps its colours; its own bar is
// hidden by [data-smooth] on the box (see globals.css).

import { useEffect, useLayoutEffect, useRef } from 'react'

// Further than this many lines (a new page, a jump to a chapter) it moves
// instantly: a long diagonal glide reads as a glitch
const MAX_GLIDE_LINES = 3

export function SmoothCaret({
  target, state, blink = false,
}: {
  /** The span of the letter to be typed next */
  target: React.RefObject<HTMLElement | null>
  /** Red caret: extra letters typed, or blocked by mistakes */
  state?: 'miss' | 'blocked'
  /** Blink while idle */
  blink?: boolean
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const last = useRef<{ x: number; y: number; h: number } | null>(null)

  const place = (instant: boolean) => {
    const el = ref.current
    const box = el?.parentElement
    const t = target.current
    if (!el || !box) return
    if (!t || !t.isConnected || !box.contains(t)) {
      el.style.visibility = 'hidden'
      last.current = null
      return
    }
    let x = 0
    let y = 0
    let n: HTMLElement | null = t
    while (n && n !== box) {
      x += n.offsetLeft
      y += n.offsetTop
      n = n.offsetParent as HTMLElement | null
    }
    if (n !== box) return // box isn't positioned: nothing sensible to do
    const w = Math.max(t.offsetWidth, 6) // a space at the end of a line can be 0 wide
    const h = t.offsetHeight
    const prev = last.current
    if (prev && prev.x === x && prev.y === y && prev.h === h) return
    const jump = instant || !prev || Math.abs(y - prev.y) > h * 1.9 * MAX_GLIDE_LINES
    if (jump) el.dataset.instant = ''
    el.style.visibility = ''
    el.style.transform = `translate(${x}px, ${y}px)`
    el.style.setProperty('--cw', `${w}px`)
    el.style.setProperty('--ch', `${h}px`)
    if (jump) {
      void el.offsetWidth // apply the new position before turning the transition back on
      delete el.dataset.instant
    }
    last.current = { x, y, h }
  }

  // After every render of the typing view (each key re-renders it)
  useLayoutEffect(() => place(false))

  // Layout changes that aren't renders: resizing, fonts arriving
  useEffect(() => {
    const box = ref.current?.parentElement
    const reflow = () => {
      last.current = null
      place(true)
    }
    window.addEventListener('resize', reflow)
    const ro = box && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(reflow) : null
    if (box) ro?.observe(box)
    void document.fonts?.ready.then(reflow)
    return () => {
      window.removeEventListener('resize', reflow)
      ro?.disconnect()
    }
    // place reads refs only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Not cn(): tailwind-merge reads caret-glide and caret-blink as two caret
  // colours and drops one
  return <span ref={ref} aria-hidden="true" data-state={state} className={blink ? 'caret-glide caret-blink' : 'caret-glide'} />
}
