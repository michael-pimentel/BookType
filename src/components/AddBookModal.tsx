'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { formatNumber, normalizeBookText } from '@/lib/text'
import { useToast } from '@/hooks/use-toast'
import { Download, Loader2, Search, X } from 'lucide-react'

interface GutenbergHit {
  gutenbergId: number
  title: string
  author: string
  downloads: number
  bookId: string | null
}

const MAX_CHARS = 6_000_000

export function AddBookModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const router = useRouter()
  const { user } = useAuth()
  const { toast } = useToast()

  // Gutenberg
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<GutenbergHit[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [importing, setImporting] = useState<number | null>(null)
  const searchId = useRef(0)

  // Paste
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [content, setContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [pasteError, setPasteError] = useState('')

  const normalizedLength = useMemo(() => (content ? normalizeBookText(content).length : 0), [content])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !importing && !saving && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, importing, saving, onClose])

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (q.trim().length < 2) return
    const id = ++searchId.current
    setSearching(true)
    setSearchError('')
    try {
      const res = await fetch(`/api/gutenberg/search?q=${encodeURIComponent(q.trim())}`)
      const json = await res.json()
      if (id !== searchId.current) return
      if (!res.ok) throw new Error(json.error)
      setHits(json.data)
    } catch (err) {
      setSearchError(err instanceof Error && err.message ? err.message : 'Search failed')
      setHits(null)
    } finally {
      if (id === searchId.current) setSearching(false)
    }
  }

  const importBook = async (hit: GutenbergHit) => {
    if (hit.bookId) {
      router.push(`/type/${hit.bookId}`)
      return
    }
    setImporting(hit.gutenbergId)
    try {
      const res = await fetch('/api/gutenberg/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gutenbergId: hit.gutenbergId }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast({ title: `Added "${hit.title}"`, description: 'It’s now in the library for everyone.' })
      router.push(`/type/${json.data.bookId}`)
    } catch (err) {
      toast({
        title: 'Import failed',
        description: err instanceof Error && err.message ? err.message : 'Please try another edition.',
        variant: 'destructive',
      })
      setImporting(null)
    }
  }

  const savePasted = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    setPasteError('')
    const text = normalizeBookText(content)
    if (!title.trim() || !author.trim()) return setPasteError('Add a title and author.')
    if (text.length < 20) return setPasteError('Paste at least a few sentences.')
    if (text.length > MAX_CHARS) return setPasteError('That text is too long (6 million characters max).')
    setSaving(true)
    const { data, error } = await supabase
      .from('books')
      .insert({ title: title.trim().slice(0, 200), author: author.trim().slice(0, 120), content: text, created_by: user.id, is_public: false })
      .select('id')
      .single()
    setSaving(false)
    if (error || !data) return setPasteError(error?.message ?? 'Could not save the book.')
    toast({ title: 'Book added', description: 'Only you can see it.' })
    router.push(`/type/${data.id}`)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !importing && !saving && onClose()}>
      <Card className="max-h-[90vh] w-full max-w-2xl overflow-y-auto" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="add-book-title">
        <CardHeader className="relative pb-2">
          <Button variant="ghost" size="icon" className="absolute right-3 top-3" onClick={onClose} disabled={!!importing || saving} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
          <CardTitle id="add-book-title">Add a book</CardTitle>
          <CardDescription>Import any public-domain book from Project Gutenberg, or paste your own text.</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="gutenberg">
            <TabsList className="mb-4 grid w-full grid-cols-2">
              <TabsTrigger value="gutenberg">Project Gutenberg</TabsTrigger>
              <TabsTrigger value="paste">Paste text</TabsTrigger>
            </TabsList>

            <TabsContent value="gutenberg" className="space-y-4">
              <form onSubmit={search} className="flex gap-2">
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or author, e.g. Sherlock Holmes" autoFocus />
                <Button type="submit" disabled={searching || q.trim().length < 2}>
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Search
                </Button>
              </form>
              {searchError && <p className="text-sm text-red-600">{searchError}</p>}
              {hits && hits.length === 0 && <p className="text-sm text-muted-foreground">No English plain-text editions found.</p>}
              {hits && hits.length > 0 && (
                <ul className="divide-y rounded-md border">
                  {hits.map((h) => (
                    <li key={h.gutenbergId} className="flex items-center justify-between gap-3 p-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{h.title}</p>
                        <p className="truncate text-sm text-muted-foreground">
                          {h.author} · {formatNumber(h.downloads)} downloads
                        </p>
                      </div>
                      <Button size="sm" variant={h.bookId ? 'outline' : 'default'} disabled={importing !== null} onClick={() => importBook(h)}>
                        {importing === h.gutenbergId ? <Loader2 className="h-4 w-4 animate-spin" /> : h.bookId ? null : <Download className="h-4 w-4" />}
                        {h.bookId ? 'Open' : importing === h.gutenbergId ? 'Importing…' : 'Import'}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-muted-foreground">Imported books join the shared library so your friends can type them too.</p>
            </TabsContent>

            <TabsContent value="paste">
              <form onSubmit={savePasted} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="bk-title">Title</Label>
                    <Input id="bk-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="bk-author">Author</Label>
                    <Input id="bk-author" value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={120} required />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bk-content">Text</Label>
                  <Textarea id="bk-content" value={content} onChange={(e) => setContent(e.target.value)} rows={10} placeholder="Paste the text here…" required />
                  <p className="text-xs text-muted-foreground">
                    {formatNumber(normalizedLength)} characters (~{formatNumber(Math.round(normalizedLength / 5))} words) after cleanup.
                    Line breaks inside paragraphs are joined and curly quotes become straight ones. Pasted books are private to you.
                  </p>
                </div>
                {pasteError && <p className="text-sm text-red-600">{pasteError}</p>}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                  <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} Add book</Button>
                </div>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
