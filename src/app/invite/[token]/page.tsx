import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import AcceptHouseholdInvite from '@/components/households/accept-household-invite'

async function InviteContent({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  // Diese dynamische Route wird innerhalb der Suspense-Grenze ausgeführt.
  await connection()

  const { token } = await params

  if (!/^[0-9a-f]{64}$/.test(token)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F5EF] p-6">
        <div className="max-w-md rounded-3xl border border-[#E1E4DA] bg-[#FFFEFA] p-8 text-center">
          <h1 className="font-serif text-2xl font-semibold text-[#294735]">
            Ungültiger Einladungslink
          </h1>
          <p className="mt-2 text-sm text-[#737C73]">
            Bitte prüfe den Link oder lass dir eine neue Einladung schicken.
          </p>
        </div>
      </main>
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect(`/register?invite=${encodeURIComponent(token)}`)
  }

  return <AcceptHouseholdInvite token={token} />
}

export default function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F5F5EF] p-6">
          <div className="rounded-3xl border border-[#E1E4DA] bg-[#FFFEFA] px-8 py-6 text-sm text-[#737C73]">
            Einladung wird geladen …
          </div>
        </main>
      }
    >
      <InviteContent params={params} />
    </Suspense>
  )
}
