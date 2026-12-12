// The passage being typed: typed text coloured right/wrong, the caret letter,
// then what's left. Shared by races and timed tests.

import { cn } from '@/lib/utils'
import type { RaceEngine } from '@/lib/typing/raceEngine'

export function PassageText({ engine, caretRef }: { engine: RaceEngine; caretRef?: React.Ref<HTMLSpanElement> }) {
  const out: React.ReactNode[] = []
  const cursor = engine.cursor
  let run = ''
  let cls = ''
  const flush = () => {
    if (run) out.push(<span key={out.length} className={cls}>{run}</span>)
    run = ''
  }
  for (let p = 0; p < cursor; p++) {
    const c = engine.isWrong(p) ? 'wrong' : 'done'
    if (c !== cls) {
      flush()
      cls = c
    }
    run += engine.charAt(p) ?? ''
  }
  flush()
  if (cursor < engine.total) {
    out.push(<span key="caret" ref={caretRef} className={cn('caret', engine.extra > 0 && 'caret-miss')}>{engine.charAt(cursor)}</span>)
    out.push(<span key="rest" className="todo">{engine.text.slice(cursor + 1)}</span>)
  }
  return <p>{out}</p>
}
