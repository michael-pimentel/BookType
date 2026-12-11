// Cut famous passages out of the books in the database for the Race mode, so
// each one is exactly the book's text (and therefore typeable).
//
//   npm run build:passages   ->  src/data/passages.json

import { writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
const db = createClient(url, key, { auth: { persistSession: false } })

// [gutenberg id, where the passage starts, roughly how many words]
const PICKS: [number, string, number][] = [
  [1342, 'It is a truth universally acknowledged', 40],
  [98, 'It was the best of times', 110],
  [46, 'Marley was dead: to begin with', 45],
  [11, 'Alice was beginning to get very tired', 60],
  [5200, 'One morning, when Gregor Samsa', 55],
  [84, 'It was on a dreary night of November', 60],
  [1399, 'Happy families are all alike', 45],
  [64317, 'In my younger and more vulnerable years', 55],
  [64317, 'So we beat on', 12],
  [1661, 'To Sherlock Holmes she is always', 50],
  [1260, 'There was no possibility of taking a walk that day', 55],
  [16, 'All children, except one, grow up', 50],
  [174, 'The studio was filled with the rich odour of roses', 38],
  [1524, 'To be, or not to be', 55],
  [768, 'I have just returned from a visit to my landlord', 50],
  [120, 'Squire Trelawney, Dr. Livesey', 60],
  [36, 'No one would have believed in the last years of the nineteenth century', 55],
  [219, 'The Nellie, a cruising yawl', 50],
  [76, 'You don’t know about me', 50],
  [514, 'Christmas won’t be Christmas without any presents', 45],
  [35, 'The Time Traveller (for so it will be convenient to speak of him)', 50],
  [1400, 'My father’s family name being Pirrip', 50],
  [1513, 'But soft, what light through yonder window breaks', 45],
  [74, 'The old lady pulled her spectacles down', 45],
  [158, 'Emma Woodhouse, handsome, clever, and rich', 50],
  [345, 'Left Munich at 8:35 P. M.', 50],
  [205, 'I went to the woods because I wished to live deliberately', 55],
  [1065, 'Once upon a midnight dreary', 50],
  [55, 'Dorothy lived in the midst of the great Kansas prairies', 50],
  [33, 'A throng of bearded men, in sad-coloured garments', 50],
  [1184, 'On the 24th of February, 1815', 25],
  [1533, 'Tomorrow, and tomorrow, and tomorrow', 45],
  [43, 'Mr. Utterson the lawyer was a man of a rugged countenance', 50],
]

// Compare loosely: straight vs curly quotes, any whitespace
const fold = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').toLowerCase()

function cut(content: string, start: string, words: number): string | null {
  // Map folded index back to the original by folding char by char
  const flat = content.replace(/\s+/g, ' ')
  const at = fold(flat).indexOf(fold(start))
  if (at < 0) return null
  // Keep an opening quote mark that comes just before the phrase
  const from = at > 0 && /["“‘']/.test(flat[at - 1]) ? at - 1 : at
  const rest = flat.slice(from)
  const tokens = rest.split(' ')
  let text = tokens.slice(0, words).join(' ')
  // Finish the sentence (but don't run on forever)
  const more = tokens.slice(words, words + 80)
  const ended = (t: string) => /[.!?]["'’”)]*$/.test(t) && !/\b(Mr|Mrs|Dr|St|Mme|Messrs)\.$/.test(t)
  for (const t of more) {
    if (ended(text)) break
    text += ' ' + t
  }
  if (!ended(text)) return null
  return text.replace(/_/g, '').trim()
}

async function main() {
  const out = []
  for (const [gid, start, words] of PICKS) {
    const { data: book } = await db.from('books').select('id, title, author, content').eq('gutenberg_id', gid).maybeSingle()
    if (!book) {
      console.log(`missing book ${gid}`)
      continue
    }
    const text = cut(book.content, start, words)
    if (!text) {
      console.log(`no passage in ${book.title}: "${start}"`)
      continue
    }
    out.push({ id: `${gid}-${out.length}`, bookId: book.id, title: book.title, author: book.author, text })
    console.log(`${book.title}: ${text.split(' ').length} words`)
  }
  writeFileSync('src/data/passages.json', JSON.stringify(out, null, 2) + '\n')
  console.log(`\n${out.length} passages`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
