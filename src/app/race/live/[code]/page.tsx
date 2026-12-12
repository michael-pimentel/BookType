import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import passages from '@/data/passages.json'
import { isRoomCode } from '@/lib/liveRace'
import LiveRaceClient from './LiveRaceClient'

export const metadata: Metadata = {
  title: 'Race with friends',
  description: 'Join a live typing race on BookType. Type a famous passage against your friends, no account needed.',
  robots: { index: false },
}

export default async function LiveRacePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!isRoomCode(code)) notFound()
  return <LiveRaceClient code={code} passages={passages} />
}
