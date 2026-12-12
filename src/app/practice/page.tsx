import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getServerUser } from '@/lib/supabase-server'
import passages from '@/data/passages.json'
import { sentencesOf } from '@/lib/drills'
import type { KeyCounts } from '@/lib/keyStats'
import PracticeClient from './PracticeClient'

export const metadata: Metadata = { title: 'Weak-key practice' }

const SENTENCES = sentencesOf((passages as { text: string }[]).map((p) => p.text))

export default async function PracticePage() {
  const { supabase, user } = await getServerUser()
  if (!user) redirect('/login?next=/practice')
  const { data, error } = await supabase.rpc('get_key_stats', { p_days: 30 })
  return <PracticeClient keys={(error ? {} : (data ?? {})) as KeyCounts} sentences={SENTENCES} />
}
