'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function RegisterPage() {
  const router = useRouter()
  const supabase = createClient()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteToken, setInviteToken] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('invite')
    setInviteToken(token || '')
  }, [])

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setMessage('')
    setLoading(true)

    const callbackUrl = new URL('/auth/callback', window.location.origin)
    if (inviteToken) {
      callbackUrl.searchParams.set('next', `/invite/${inviteToken}`)
    }

    const { data, error: registerError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: name },
        emailRedirectTo: callbackUrl.toString(),
      },
    })

    setLoading(false)

    if (registerError) {
      setError(registerError.message)
      return
    }

    if (data.session) {
      router.replace(inviteToken ? `/invite/${inviteToken}` : '/dashboard')
      router.refresh()
      return
    }

    setMessage(
      inviteToken
        ? 'Bitte bestätige deine E-Mail-Adresse. Danach wirst du direkt zur Einladung weitergeleitet.'
        : 'Bitte bestätige deine E-Mail-Adresse.'
    )
  }

  const loginHref = inviteToken
    ? `/login?invite=${encodeURIComponent(inviteToken)}`
    : '/login'

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F5EF] p-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold tracking-tight text-[#294735]">vorrat.</h1>
        <p className="mt-2 text-sm text-gray-500">
          {inviteToken ? 'Erstelle deinen Account, um die Einladung anzunehmen.' : 'Erstelle deinen persönlichen Account.'}
        </p>

        <form onSubmit={handleRegister} className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium">Dein Name</label>
            <input
              required
              autoComplete="name"
              value={name}
              onChange={event => setName(event.target.value)}
              className="w-full rounded-lg border p-3 outline-none focus:ring-2 focus:ring-green-700"
              placeholder="Max Mustermann"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">E-Mail-Adresse</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              className="w-full rounded-lg border p-3 outline-none focus:ring-2 focus:ring-green-700"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">Passwort</label>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              className="w-full rounded-lg border p-3 outline-none focus:ring-2 focus:ring-green-700"
              placeholder="Mindestens 8 Zeichen"
            />
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          {message && <p className="text-sm leading-6 text-green-800">{message}</p>}

          <button
            disabled={loading}
            className="w-full rounded-lg bg-[#315B43] p-3 font-medium text-white hover:bg-[#264936] disabled:opacity-50"
          >
            {loading ? 'Account wird erstellt...' : 'Account erstellen'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-500">
          Bereits registriert?{' '}
          <Link href={loginHref} className="font-medium text-green-800">Anmelden</Link>
        </p>
      </div>
    </main>
  )
}
