'use client'

import { useState } from 'react'
import { Check, Copy, Link2, LoaderCircle, RefreshCw, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export default function HouseholdInviteManager({
  householdId,
}: {
  householdId: string
}) {
  const supabase = createClient()
  const [inviteUrl, setInviteUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function createInvite() {
    setLoading(true)
    setError('')
    setMessage('')
    setCopied(false)

    try {
      const { data, error: inviteError } = await supabase.rpc(
        'create_household_invite',
        {
          p_household_id: householdId,
          p_valid_days: 7,
        }
      )

      if (inviteError) throw inviteError
      if (typeof data !== 'string' || !data) {
        throw new Error('Supabase hat keinen Einladungslink zurückgegeben.')
      }

      setInviteUrl(`${window.location.origin}/invite/${data}`)
      setMessage('Dein Einladungslink ist 7 Tage gültig und mehrfach nutzbar.')
    } catch (inviteError) {
      setError(
        inviteError instanceof Error
          ? inviteError.message
          : 'Der Einladungslink konnte nicht erstellt werden.'
      )
    } finally {
      setLoading(false)
    }
  }

  async function copyInvite() {
    if (!inviteUrl) return
    setError('')

    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      setMessage('Link kopiert. Du kannst ihn jetzt verschicken.')
    } catch {
      setError('Kopieren wurde vom Browser blockiert. Markiere den Link und kopiere ihn manuell.')
    }
  }

  return (
    <section className="mt-8 rounded-[24px] border border-[#E1E4DA] bg-[#FFFEFA] p-5 shadow-[0_8px_28px_rgba(38,53,43,0.05)] sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-2xl bg-[#EDF1E9] p-3 text-[#315B43]">
            <Users size={22} />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7B8378]">
              Gemeinsam verwalten
            </p>
            <h3 className="mt-1 font-serif text-xl font-semibold text-[#294735]">
              Mitglieder einladen
            </h3>
            <p className="mt-1 max-w-xl text-sm leading-6 text-[#737C73]">
              Teile einen Link, damit andere deinem Haushalt beitreten und den Vorrat gemeinsam verwalten können.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={createInvite}
          disabled={loading}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#315B43] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#264936] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <LoaderCircle size={17} className="animate-spin" />
          ) : inviteUrl ? (
            <RefreshCw size={17} />
          ) : (
            <Link2 size={17} />
          )}
          {loading ? 'Wird erstellt …' : inviteUrl ? 'Neuen Link erstellen' : 'Einladungslink erstellen'}
        </button>
      </div>

      {inviteUrl && (
        <div className="mt-5 rounded-2xl border border-[#E1E4DA] bg-[#F7F8F2] p-3 sm:flex sm:items-center sm:gap-3">
          <input
            aria-label="Einladungslink"
            readOnly
            value={inviteUrl}
            onFocus={event => event.currentTarget.select()}
            className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-[#405246] outline-none"
          />
          <button
            type="button"
            onClick={copyInvite}
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#D7DED2] bg-white px-4 py-2.5 text-sm font-medium text-[#315B43] transition hover:bg-[#EDF1E9] sm:mt-0 sm:w-auto"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Kopiert' : 'Link kopieren'}
          </button>
        </div>
      )}

      {message && <p className="mt-3 text-sm text-[#58715D]">{message}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-[#A34D3C]">{error}</p>}
    </section>
  )
}
