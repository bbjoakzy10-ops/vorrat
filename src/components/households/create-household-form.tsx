'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function CreateHouseholdForm() {
  const [name, setName] = useState('Zuhause')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const router = useRouter()
  const supabase = createClient()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      setError('Bitte erneut anmelden.')
      setLoading(false)
      return
    }

    const { error } = await supabase
      .from('households')
      .insert({
        name: name.trim(),
        created_by: user.id,
      })

    setLoading(false)

    if (error) {
      setError(error.message)
      return
    }

    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 max-w-md space-y-4">
      <label className="block text-sm font-medium">
        Name deines Haushalts
      </label>

      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        minLength={2}
        maxLength={60}
        className="w-full rounded-lg border p-3"
        placeholder="Zuhause"
      />

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        disabled={loading}
        className="w-full rounded-lg bg-[#315B43] p-3 text-white disabled:opacity-50"
      >
        {loading ? 'Wird erstellt...' : 'Haushalt erstellen'}
      </button>
    </form>
  )
}