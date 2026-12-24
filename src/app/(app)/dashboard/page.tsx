import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import {
  Refrigerator,
  Snowflake,
  Archive,
  GlassWater,
  Pill,
  ChevronRight,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getActiveHousehold } from '@/lib/households/active-household'
import CreateHouseholdForm from '@/components/households/create-household-form'
import HouseholdInviteManager from '@/components/households/household-invite-manager'
import PushNotificationSetup from '@/components/notifications/push-notification-setup'

const icons = {
  refrigerator: Refrigerator,
  snowflake: Snowflake,
  archive: Archive,
  'glass-water': GlassWater,
  pill: Pill,
}

async function DashboardContent() {
  await connection()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const household = await getActiveHousehold(supabase, user.id)

  if (!household) {
    return (
      <main className="min-h-screen bg-[#F5F5EF] p-6 md:p-10">
        <div className="mx-auto max-w-5xl rounded-[24px] border border-[#E6E7DF] bg-[#FFFEFA] p-6 md:p-8">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7B8378]">Willkommen bei vorrat.</p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#294735]">Erstelle deinen Haushalt.</h1>
          <p className="mt-2 text-sm text-[#737C73]">Lege zuerst deinen Haushalt an. Danach kannst du Lagerorte einrichten und andere Mitglieder einladen.</p>
          <CreateHouseholdForm />
        </div>
      </main>
    )
  }

  const { data: locations, error: locationsError } = await supabase
    .from('locations')
    .select('id, name, icon')
    .eq('household_id', household.id)
    .order('sort_order')

  const { data: membership } = await supabase
    .from('household_members')
    .select('role')
    .eq('household_id', household.id)
    .eq('user_id', user.id)
    .maybeSingle()

  return (
    <main className="min-h-screen bg-[#F5F5EF] p-6 md:p-10">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-[#294735]">vorrat.</h1>
          <span className="text-sm text-gray-500">
            {user.user_metadata?.display_name || user.email}
          </span>
        </header>

        <section className="mt-12">
          <h2 className="text-3xl font-bold text-[#294735]">Dein Vorrat.</h2>
          <p className="mt-2 text-gray-500">Haushalt: {household.name}</p>
        </section>

        {membership?.role === 'owner' && (
          <HouseholdInviteManager householdId={household.id} />
        )}

        {membership?.role === 'member' && (
          <p className="mt-6 text-sm text-[#7B8378]">
            Du bist Mitglied dieses Haushalts. Einladungslinks können vom Haushaltsinhaber erstellt werden.
          </p>
        )}

        <PushNotificationSetup />

        <section className="mt-10">
          <div className="mb-5 flex items-center justify-between">
            <h3 className="text-xl font-semibold text-[#294735]">Deine Lagerorte</h3>
          </div>

          {locationsError ? (
            <p className="text-sm text-red-600">{locationsError.message}</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(locations || []).map(location => {
                const Icon = icons[location.icon as keyof typeof icons] || Archive

                return (
                  <Link
                    key={location.id}
                    href={`/locations/${location.id}`}
                    className="group rounded-2xl border border-[#E6E7DF] bg-white p-6 transition hover:-translate-y-1 hover:shadow-md"
                  >
                    <div className="flex items-center justify-between">
                      <div className="rounded-xl bg-[#EDF1E9] p-3 text-[#315B43]">
                        <Icon size={28} />
                      </div>
                      <ChevronRight className="text-gray-400 transition group-hover:translate-x-1" />
                    </div>
                    <h4 className="mt-6 font-semibold text-[#294735]">{location.name}</h4>
                    <p className="mt-1 text-sm text-gray-500">Lagerort öffnen</p>
                  </Link>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="p-8">Laden...</p>}>
      <DashboardContent />
    </Suspense>
  )
}
