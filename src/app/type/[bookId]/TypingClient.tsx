'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useProgressSave } from '@/hooks/useProgressSave'
import { ArrowLeft, CheckCircle, Target, Zap } from 'lucide-react'
import Link from 'next/link'

// How many characters to render before/after the cursor.
// Keeps the DOM tiny regardless of book length.
const LOOK_BEHIND = 200
const LOOK_AHEAD  = 700

interface Book {
  id: string
  title: string
  author: string
  content: string
}

interface Progress {
  chars_typed: number
  completed: boolean
}

interface Props {
  book: Book
  initialProgress: Progress | null
  userId: string
}

interface Stats {
  wpm: number
  accuracy: number
  errors: number
}

export default function TypingClient({ book, initialProgress, userId }: Props) {
  const content = book.content
  const resumeAt = initialProgress?.chars_typed ?? 0

  // userInput lives in a ref for rendering — we only setState for the stats/pos
  // This means handleInput only triggers ONE render per keystroke, not two.
  const inputRef = useRef<string>(content.slice(0, resumeAt))
  const keystrokesRef = useRef<number[]>([]) // timestamps, never stored in state
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const cursorRef = useRef<HTMLSpanElement>(null)

  const [pos, setPos] = useState(resumeAt) // cursor position — drives re-render
  const [stats, setStats] = useState<Stats>({ wpm: 0, accuracy: 100, errors: 0 })
  const [isCompleted, setIsCompleted] = useState(initialProgress?.completed ?? false)

  const { saveProgress, saveImmediate } = useProgressSave()

  // Auto-scroll cursor into view whenever position changes
  useEffect(() => {
    cursorRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [pos])

  const handleInput = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newInput = e.target.value

    // Clamp to book length
    if (newInput.length > content.length) {
      e.target.value = inputRef.current
      return
    }

    const now = Date.now()
    const newPos = newInput.length

    // Track keystrokes in ref — adding a char is a keystroke
    if (newPos > inputRef.current.length) {
      keystrokesRef.current.push(now)
      // Drop keystrokes older than 10 s to keep the array small
      const cutoff = now - 10_000
      while (keystrokesRef.current.length > 0 && keystrokesRef.current[0] < cutoff) {
        keystrokesRef.current.shift()
      }
    }

    // Update the input ref immediately — no setState, no extra render
    inputRef.current = newInput

    // Compute stats inline — one setState, one render
    const ks = keystrokesRef.current
    let wpm = 0
    if (ks.length >= 5) {
      const elapsedMin = (now - ks[0]) / 60_000
      wpm = elapsedMin > 0 ? Math.round(ks.length / 5 / elapsedMin) : 0
    }

    let correct = 0
    for (let i = 0; i < newPos; i++) {
      if (newInput[i] === content[i]) correct++
    }
    const errors = newPos - correct
    const accuracy = newPos > 0 ? Math.round((correct / newPos) * 100) : 100

    setStats({ wpm, accuracy, errors })
    setPos(newPos) // this is the single render trigger

    // Completion check
    if (newPos === content.length) {
      setIsCompleted(true)
      saveImmediate(userId, book.id, newPos, true)
    } else if (newPos % 200 === 0) {
      // Save every 200 chars
      saveProgress(userId, book.id, newPos, false)
    }
  }, [content, userId, book.id, saveProgress, saveImmediate])

  // Build the windowed, batched span list.
  // Called during render — O(window_size) not O(book_length).
  const renderWindow = () => {
    const start = Math.max(0, pos - LOOK_BEHIND)
    const end   = Math.min(content.length, pos + LOOK_AHEAD)
    const input = inputRef.current

    const nodes: React.ReactNode[] = []

    // Render typed region as batched runs (correct vs error)
    let buf = ''
    let bufCorrect = true

    const flush = (key: string) => {
      if (!buf) return
      nodes.push(
        bufCorrect
          ? <span key={key} className="text-gray-800">{buf}</span>
          : <span key={key} className="bg-red-200 text-red-800 font-bold">{buf}</span>
      )
      buf = ''
    }

    for (let i = start; i < Math.min(pos, end); i++) {
      const isCorrect = input[i] === content[i]
      if (isCorrect !== bufCorrect) { flush(`r${i}`); bufCorrect = isCorrect }
      buf += content[i]
    }
    flush(`r${pos}`)

    // Cursor character
    if (pos < content.length && pos < end) {
      nodes.push(
        <span key="cursor" ref={cursorRef} className="relative inline">
          <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-blue-500 animate-pulse" />
          <span className="text-gray-400">{content[pos]}</span>
        </span>
      )
    }

    // Everything after the cursor: one single span — no per-char elements
    const remStart = pos + 1
    if (remStart < end) {
      nodes.push(
        <span key="rem" className="text-gray-400">{content.slice(remStart, end)}</span>
      )
    }

    return nodes
  }

  const progressPct = Math.min((pos / content.length) * 100, 100)

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <Link href="/library" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-2">
              <ArrowLeft className="h-4 w-4 mr-2" />Back to Library
            </Link>
            <h1 className="text-2xl font-bold text-gray-900">{book.title}</h1>
            <p className="text-sm text-gray-600">by {book.author}</p>
          </div>
          {isCompleted && (
            <Badge className="bg-green-100 text-green-800">
              <CheckCircle className="h-4 w-4 mr-1" />Completed
            </Badge>
          )}
        </div>

        <div className="grid lg:grid-cols-4 gap-8">
          {/* Stats sidebar */}
          <div className="lg:col-span-1">
            <Card className="sticky top-8">
              <CardHeader><CardTitle className="text-lg">Typing Stats</CardTitle></CardHeader>
              <CardContent className="space-y-6">
                <div className="text-center">
                  <div className="flex items-center justify-center mb-1">
                    <Zap className="h-5 w-5 text-blue-600 mr-2" />
                    <span className="text-3xl font-bold text-blue-600">{stats.wpm}</span>
                  </div>
                  <p className="text-sm text-gray-500">WPM</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center mb-1">
                    <Target className="h-5 w-5 text-green-600 mr-2" />
                    <span className="text-3xl font-bold text-green-600">{stats.accuracy}%</span>
                  </div>
                  <p className="text-sm text-gray-500">Accuracy</p>
                </div>
                <div className="text-center">
                  <span className="text-2xl font-bold text-gray-900">{stats.errors}</span>
                  <p className="text-sm text-gray-500">Errors</p>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Progress</span>
                    <span className="font-medium">{progressPct.toFixed(1)}%</span>
                  </div>
                  <div className="h-2 w-full bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full transition-all duration-150 ease-out rounded-full"
                      style={{ width: `${progressPct}%`, backgroundColor: `hsl(${progressPct * 1.2}, 75%, 45%)` }}
                    />
                  </div>
                </div>
                <div className="text-center">
                  <span className="text-base font-semibold text-gray-700">
                    {pos.toLocaleString()} / {content.length.toLocaleString()}
                  </span>
                  <p className="text-sm text-gray-500">Characters</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Typing area */}
          <div className="lg:col-span-3">
            <Card>
              <CardHeader>
                <CardTitle>Type the text below</CardTitle>
                <CardDescription>
                  {isCompleted
                    ? 'Completed! Review your typing below.'
                    : 'Click anywhere in the text to start. Progress saves automatically.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="relative">
                  {/* Hidden textarea — captures all input events */}
                  <textarea
                    ref={textareaRef}
                    defaultValue={inputRef.current}
                    onChange={handleInput}
                    disabled={isCompleted}
                    spellCheck={false}
                    autoFocus
                    className="absolute inset-0 w-full h-full opacity-0 cursor-text resize-none z-10 focus:outline-none"
                    aria-label="Typing input"
                  />

                  {/* Display — renders only the window around the cursor */}
                  <div
                    className="min-h-[420px] max-h-[520px] overflow-y-auto p-6 bg-white rounded-lg border-2 border-blue-200 font-mono text-lg leading-relaxed whitespace-pre-wrap cursor-text select-none"
                    onClick={() => textareaRef.current?.focus()}
                  >
                    {renderWindow()}
                  </div>

                  {pos === 0 && !isCompleted && (
                    <p className="text-sm text-gray-400 mt-2 text-center">
                      Click in the box above and start typing
                    </p>
                  )}
                </div>

                {isCompleted && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-6 text-center">
                    <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-4" />
                    <h3 className="text-xl font-bold text-green-800 mb-2">Congratulations!</h3>
                    <p className="text-green-700 mb-4">
                      You&apos;ve completed &ldquo;{book.title}&rdquo;!
                    </p>
                    <p className="text-green-600 text-sm mb-4">
                      Final stats: {stats.wpm} WPM · {stats.accuracy}% accuracy · {stats.errors} errors
                    </p>
                    <div className="flex gap-4 justify-center">
                      <Link href="/library"><Button>Back to Library</Button></Link>
                      <Button
                        variant="outline"
                        onClick={() => {
                          inputRef.current = ''
                          keystrokesRef.current = []
                          if (textareaRef.current) textareaRef.current.value = ''
                          setPos(0)
                          setStats({ wpm: 0, accuracy: 100, errors: 0 })
                          setIsCompleted(false)
                          textareaRef.current?.focus()
                        }}
                      >
                        Try Again
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
