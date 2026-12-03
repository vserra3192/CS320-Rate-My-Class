'use client'

import Link from 'next/link'
import { SubmitEvent, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const [hasRecoverySession, setHasRecoverySession] = useState(false)
  const [complete, setComplete] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const supabase = createClient()

    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      setHasRecoverySession(!sessionError && Boolean(data.session))
      setCheckingSession(false)
    })

    return () => { active = false }
  }, [])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('Use at least 8 characters for your password.')
      return
    }
    if (password !== confirm) {
      setError('Your passwords do not match.')
      return
    }

    setBusy(true)
    const supabase = createClient()
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError

      setComplete(true)
      setHasRecoverySession(false)
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
      if (signOutError) {
        setError('Your password was updated, but this recovery session could not be signed out. Please sign out before continuing.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update your password. Open a fresh reset link and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card compact-card">
        <Link href="/auth" className="back-link">← Back to sign in</Link>
        <div className="brand-mark" aria-hidden="true">◎</div>
        <p className="eyebrow">ACCOUNT RECOVERY</p>
        <h1>Set a new password</h1>
        <p className="subheading">Choose a strong password you haven’t used before.</p>

        {complete ? (
          <div className="notice success" role="status">
            <strong>Password updated.</strong><br />
            Your old password has been replaced. Sign in with your new password.
            {error && <p className="notice error" role="alert">{error}</p>}
          </div>
        ) : checkingSession ? (
          <p className="notice" role="status">Checking your reset link…</p>
        ) : !hasRecoverySession ? (
          <div className="notice error" role="alert">
            This password reset link is invalid or has expired. Request a new one to continue.
            <p><Link href="/forgot-password">Request a new reset link →</Link></p>
          </div>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <label>
              New password
              <input type="password" autoComplete="new-password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" required />
            </label>
            <label>
              Confirm new password
              <input type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Enter your password again" required />
            </label>
            {error && <p className="notice error" role="alert">{error}</p>}
            <button className="primary-button" type="submit" disabled={busy}>
              {busy ? 'Updating…' : 'Update password'} <span aria-hidden="true">→</span>
            </button>
          </form>
        )}
      </section>
      <p className="page-footer">Thoughtfully made for your next chapter.</p>
    </main>
  )
}
