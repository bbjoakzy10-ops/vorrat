'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const supabase = createClient()
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteToken, setInviteToken] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('invite')
    setInviteToken(token || '')
  }, [])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const { error: loginError } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    setLoading(false)

    if (loginError) {
      setError('E-Mail oder Passwort ist falsch.')
      return
    }

    router.replace(inviteToken ? `/invite/${inviteToken}` : '/dashboard')
    router.refresh()
  }

  const registerHref = inviteToken
    ? `/register?invite=${encodeURIComponent(inviteToken)}`
    : '/register'

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F5EF] p-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold text-[#294735]">vorrat.</h1>
        <p className="mt-2 text-sm text-gray-500">
          {inviteToken ? 'Melde dich an, um die Einladung zu öffnen.' : 'Willkommen zurück!'}
        </p>

        <form onSubmit={handleLogin} className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium">E-Mail-Adresse</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              className="w-full rounded-lg border p-3 outline-none focus:ring-2 focus:ring-green-700"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">Passwort</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              className="w-full rounded-lg border p-3 outline-none focus:ring-2 focus:ring-green-700"
            />
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          <button
            disabled={loading}
            className="w-full rounded-lg bg-[#315B43] p-3 font-medium text-white hover:bg-[#264936] disabled:opacity-50"
          >
            {loading ? 'Anmeldung läuft...' : 'Anmelden'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-500">
          Noch kein Account?{' '}
          <Link href={registerHref} className="font-medium text-green-800">Registrieren</Link>
        </p>
      </div>
    </main>
  )
}
