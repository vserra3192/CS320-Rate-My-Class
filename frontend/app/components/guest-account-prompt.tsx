'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type GuestAccountPromptProps = {
  message: string
  next: string
  createAccountLabel?: string
}

export function GuestAccountPrompt({
  message,
  next,
  createAccountLabel = 'Create account',
}: GuestAccountPromptProps) {
  const [authStatus, setAuthStatus] = useState<'checking' | 'signed-in' | 'signed-out'>('checking')

  useEffect(() => {
    const supabase = createClient()
    let active = true
    let receivedAuthEvent = false

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      receivedAuthEvent = true
      if (active) setAuthStatus(session?.user ? 'signed-in' : 'signed-out')
    })

    supabase.auth.getUser().then(({ data }) => {
      if (active && !receivedAuthEvent) {
        setAuthStatus(data.user ? 'signed-in' : 'signed-out')
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  if (authStatus !== 'signed-out') return null

  return (
    <div className="[word-break:break-word] bg-[#eaf3ec] content-stretch flex flex-col font-normal gap-[10px] items-start not-italic overflow-clip p-[14px] relative rounded-[8px] shrink-0 text-[12px] w-full" data-name="Guest posting choices">
      <p className="leading-[1.5] min-w-full relative shrink-0 text-[#174d38] w-[min-content]">{message}</p>
      <div className="content-stretch flex gap-[16px] items-start leading-[normal] overflow-clip relative shrink-0 text-[#16734c] whitespace-nowrap" data-name="Account links">
        <Link href={{ pathname: '/auth', query: { next } }} className="relative shrink-0 cursor-pointer hover:underline">Sign in</Link>
        <Link href={{ pathname: '/auth', query: { mode: 'signup', next } }} className="relative shrink-0 cursor-pointer hover:underline">{createAccountLabel}</Link>
      </div>
    </div>
  )
}
