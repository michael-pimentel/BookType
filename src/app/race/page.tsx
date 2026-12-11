import type { Metadata } from 'next'
import passages from '@/data/passages.json'
import RaceClient from './RaceClient'

export const metadata: Metadata = {
  title: 'Race',
  description: 'Type a famous passage from a classic book as fast as you can, against pacers and your own best.',
}

export default function RacePage() {
  return <RaceClient passages={passages} />
}
