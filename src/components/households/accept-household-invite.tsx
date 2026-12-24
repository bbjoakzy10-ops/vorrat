'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, LoaderCircle, Users, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type InviteMember = {
  display_name: string
  role: 'owner' | 'member' | string
}

type InvitePreview = {
  household_id: string
  household_name: string
  expires_at: string
  members: InviteMember[]
  member_count: number
  already_member: boolean
}

export default function AcceptHouseholdInvite({ token }: { token: string }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [preview, setPreview] = useState<InvitePreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadPreview() {
      setLoading(true)
      setError('')

      const { data, error: previewError } = await supabase.rpc(
        'preview_household_invite',
        { p_token: token }
      )

      if (cancelled) return

      if (previewError) {
        setError(previewError.message)
        setLoading(false)
        return
      }

      setPreview(data as InvitePreview)
      setLoading(false)
    }

    loadPreview()
    return () => {
      cancelled = true
    }
  }, [supabase, token])

  async function acceptInvite() {
    setJoining(true)
    setError('')

    const { error: acceptError } = await supabase.rpc(
      'accept_household_invite',
      { p_token: token }
    )

    if (acceptError) {
      setError(acceptError.message)
      setJoining(false)
      return
    }

    router.replace('/dashboard?householdJoined=1')
    router.refresh()
  }

  function declineInvite() {
    router.replace('/dashboard')
    router.refresh()
  }

  return (
    <main className="fixed inset-0 z-[70] flex min-h-screen items-center justify-center overflow-y-auto bg-[#26352B]/55 p-4 backdrop-blur-[3px]">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="household-invite-title"
        className="my-auto w-full max-w-lg rounded-[28px] border border-[#E1E4DA] bg-[#FFFEFA] p-6 shadow-[0_24px_80px_rgba(25,39,29,0.25)] sm:p-8"
      >
        <div className="mb-6 flex items-start justify-between">
          <div className="rounded-2xl bg-[#EDF1E9] p-3 text-[#315B43]">
            <Users size={24} />
          </div>
          <button
            type="button"
            onClick={declineInvite}
            aria-label="Schließen"
            className="rounded-full p-2 text-[#7B8378] transition hover:bg-[#F0F2EB] hover:text-[#294735]"
          >
            <X size={20} />
          </button>
        </div>

        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7B8378]">
          Du wurdest eingeladen
        </p>
        <h1
          id="household-invite-title"
          className="mt-2 font-serif text-3xl font-semibold leading-tight text-[#294735]"
        >
          Gemeinsam Vorräte verwalten.
        </h1>

        {loading ? (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-[#737C73]">
            <LoaderCircle size={19} className="animate-spin" />
            Einladung wird geladen …
          </div>
        ) : error && !preview ? (
          <div className="mt-6 rounded-2xl bg-[#F8F0E9] p-4 text-sm leading-6 text-[#8A503E]">
            {error}
          </div>
        ) : preview ? (
          <>
            <p className="mt-3 text-sm leading-6 text-[#737C73]">
              Du kannst dem folgenden Haushalt beitreten und gemeinsam auf Lagerorte und Bestände zugreifen.
            </p>

            <div className="mt-6 rounded-2xl border border-[#E1E4DA] bg-[#F7F8F2] p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-[#7B8378]">
                Eingeladener Haushalt
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-[#294735]">
                {preview.household_name}
              </h2>
              <p className="mt-1 text-xs text-[#7B8378]">
                {preview.member_count} {preview.member_count === 1 ? 'Mitglied' : 'Mitglieder'} bereits dabei
              </p>

              <div className="mt-4 max-h-52 space-y-2 overflow-y-auto">
                {preview.members.map((member, index) => (
                  <div
                    key={`${member.display_name}-${index}`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5"
                  >
                    <span className="min-w-0 truncate text-sm font-medium text-[#405246]">
                      {member.display_name}
                    </span>
                    <span className="shrink-0 rounded-full bg-[#EDF1E9] px-2.5 py-1 text-[11px] text-[#58715D]">
                      {member.role === 'owner' ? 'Inhaber' : 'Mitglied'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {preview.already_member && (
              <p className="mt-4 text-sm text-[#58715D]">
                Du bist bereits Mitglied dieses Haushalts. Du kannst ihn hier als aktiven Haushalt auswählen.
              </p>
            )}
          </>
        ) : null}

        {error && preview && (
          <p role="alert" className="mt-4 text-sm text-[#A34D3C]">{error}</p>
        )}

        <div className="mt-7 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={acceptInvite}
            disabled={loading || !preview || joining}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#315B43] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#264936] disabled:cursor-not-allowed disabled:opacity-50 sm:order-2"
          >
            {joining ? (
              <LoaderCircle size={17} className="animate-spin" />
            ) : (
              <Check size={17} />
            )}
            {joining ? 'Wird beigetreten …' : preview?.already_member ? 'Haushalt öffnen' : 'Haushalt beitreten'}
          </button>
          <button
            type="button"
            onClick={declineInvite}
            disabled={joining}
            className="rounded-xl border border-[#DDE2D8] bg-white px-5 py-3.5 text-sm font-medium text-[#667366] transition hover:bg-[#F3F4EE] disabled:opacity-50 sm:order-1"
          >
            Nicht beitreten
          </button>
        </div>

        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-[#8A9288]">
          <ArrowRight size={13} />
          Deine bestehenden Haushaltsmitgliedschaften bleiben erhalten.
        </div>
      </section>
    </main>
  )
}
