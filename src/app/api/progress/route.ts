// ============================================
// Progress API Route
// POST /api/progress - Upsert user progress for a book
// ============================================

import { NextRequest, NextResponse } from 'next/server'
import { ApiResponse } from '@/types/api'
import { Progress } from '@/types/database'
import { requireAuth } from '@/lib/middleware/auth'
import { createServerSupabase } from '@/lib/supabase-server'
import { getLeaderboardEntry, updateLeaderboardEntry } from '@/lib/db/leaderboard'

interface ProgressRequest {
  bookId: string
  charsTyped: number
  completed: boolean
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request)
    
    if (authResult instanceof NextResponse) {
      return authResult
    }

    const userId = authResult.id
    const body: ProgressRequest = await request.json()

    // Validation
    if (!body.bookId || typeof body.charsTyped !== 'number' || typeof body.completed !== 'boolean') {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          error: 'Invalid request body. Expected: {bookId: string, charsTyped: number, completed: boolean}',
          data: null
        },
        { status: 400 }
      )
    }

    if (body.charsTyped < 0) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          error: 'charsTyped must be non-negative',
          data: null
        },
        { status: 400 }
      )
    }

    const supabase = await createServerSupabase()

    // Upsert progress
    const { data, error } = await supabase
      .from('progress')
      .upsert({
        user_id: userId,
        book_id: body.bookId,
        chars_typed: body.charsTyped,
        completed: body.completed,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id,book_id'
      })
      .select()
      .single()

    if (error) {
      console.error('Progress upsert error:', error)
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          error: error.message,
          data: null
        },
        { status: 400 }
      )
    }

    // If completed, increment books_completed on the leaderboard entry
    // Note: WPM calculation would ideally come from typing_sessions — for now
    // we only increment books_completed, matching prior behavior.
    if (body.completed) {
      const current = await getLeaderboardEntry(userId)
      const newBooksCompleted = (current?.books_completed ?? 0) + 1

      const updated = await updateLeaderboardEntry(userId, { books_completed: newBooksCompleted })
      if (!updated) {
        console.error('Error updating leaderboard for user', userId)
        // Don't fail the request if leaderboard update fails
      }
    }

    return NextResponse.json<ApiResponse<Progress>>(
      {
        success: true,
        error: null,
        data
      },
      { status: 200 }
    )
  } catch (error) {
    console.error('Progress save error:', error)
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        error: 'Internal server error',
        data: null
      },
      { status: 500 }
    )
  }
}

