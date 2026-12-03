import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const origin = 'http://localhost:3000'
  const code = searchParams.get('code')
  const requestedNext = searchParams.get('next')

  const allowedPaths = [
    '/',
    '/ratings',
    '/ratings/professor',
    '/reset-password'
  ]

  const next =
    requestedNext && allowedPaths.includes(requestedNext)
      ? requestedNext
      : '/'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error) {
      return NextResponse.redirect(new URL(next, origin))
    }

    console.error('Authentication callback failed:', error.message)
  } else {
    console.error('Authentication code is missing')
  }

  return NextResponse.redirect(new URL('/auth?error=auth-callback', origin))
}