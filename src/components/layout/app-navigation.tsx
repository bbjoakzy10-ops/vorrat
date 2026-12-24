'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getActiveHousehold } from '@/lib/households/active-household'
import {
  ArrowRight,
  Camera,
  House,
  LogOut,
  Package,
  X,
} from 'lucide-react'

const links = [
  { href: '/dashboard', label: 'Dashboard', icon: House },
  { href: '/inventory', label: 'Bestand', icon: Package },
]

type LocationOption = {
  id: string
  name: string
}

export default function AppNavigation() {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  const [cameraOpen, setCameraOpen] = useState(false)
  const [locations, setLocations] = useState<LocationOption[]>([])
  const [locationsLoading, setLocationsLoading] = useState(false)
  const [locationError, setLocationError] = useState('')

  async function logout() {
    await supabase.auth.signOut()
    router.replace('/login')
    router.refresh()
  }

  async function handleCameraClick() {
    // Auf einer Lagerortseite direkt diesen Lagerort verwenden.
    const currentLocation = pathname.match(/^\/locations\/([^/]+)\/?$/)

    if (currentLocation?.[1]) {
      router.push(
        `/inventory/new?locationId=${encodeURIComponent(currentLocation[1])}`
      )
      return
    }

    // Auf Dashboard und Bestandsseite zuerst den Lagerort auswählen.
    setCameraOpen(true)
    setLocations([])
    setLocationError('')
    setLocationsLoading(true)

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user) {
        setLocationError('Bitte melde dich erneut an.')
        return
      }

      const household = await getActiveHousehold(supabase, user.id)
      if (!household) {
        setLocationError('Es wurde kein Haushalt gefunden.')
        return
      }

      const { data, error } = await supabase
        .from('locations')
        .select('id, name')
        .eq('household_id', household.id)
        .order('sort_order')

      if (error) throw error

      if (!data?.length) {
        setLocationError('Es sind noch keine Lagerorte vorhanden.')
        return
      }

      setLocations(data)
    } catch (error) {
      setLocationError(
        error instanceof Error
          ? error.message
          : 'Die Lagerorte konnten nicht geladen werden.'
      )
    } finally {
      setLocationsLoading(false)
    }
  }

  function selectLocation(locationId: string) {
    setCameraOpen(false)
    router.push(`/inventory/new?locationId=${encodeURIComponent(locationId)}`)
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#E6E7DF] bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
          <Link
            href="/dashboard"
            className="text-2xl font-bold tracking-tight text-[#294735]"
          >
            vorrat.
          </Link>

          <nav className="hidden items-center gap-2 md:flex">
            {links.map(link => {
              const Icon = link.icon
              const active = pathname === link.href

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
                    active
                      ? 'bg-[#EDF1E9] text-[#315B43]'
                      : 'text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  <Icon size={18} />
                  {link.label}
                </Link>
              )
            })}
          </nav>

          <button
            onClick={logout}
            className="hidden items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-500 hover:bg-gray-100 md:flex"
          >
            <LogOut size={18} />
            Abmelden
          </button>

          <button
            onClick={logout}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 md:hidden"
            aria-label="Abmelden"
          >
            <LogOut size={20} />
          </button>
        </div>
      </header>

      {/* Mobile-Navigation mit zentralem Scan-Button */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E1E4DA] bg-[#FFFEFA]/95 px-3 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden">
        <div className="mx-auto grid max-w-[460px] grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] items-end">
          <Link
            href="/dashboard"
            aria-current={pathname === '/dashboard' ? 'page' : undefined}
            className={`flex min-w-0 flex-col items-center gap-1 rounded-xl p-2 text-xs ${
              pathname === '/dashboard'
                ? 'text-[#315B43]'
                : 'text-gray-400'
            }`}
            style={{ minWidth: 0 }}
          >
            <House size={23} />
            Dashboard
          </Link>

          <button
            type="button"
            onClick={handleCameraClick}
            aria-label="Produkt scannen"
            className="relative z-10 mx-auto flex h-14 w-14 min-w-0 -translate-y-4 items-center justify-center rounded-full border-[5px] border-[#FFFEFA] bg-[#294735] text-[#FFFEFA] shadow-[0_7px_20px_rgba(38,53,43,0.25)] transition-all hover:bg-[#20382B] active:scale-95"
          >
            <Camera size={24} strokeWidth={2} />
          </button>

          <Link
            href="/inventory"
            aria-current={pathname === '/inventory' ? 'page' : undefined}
            className={`flex min-w-0 flex-col items-center gap-1 rounded-xl p-2 text-xs ${
              pathname === '/inventory'
                ? 'text-[#315B43]'
                : 'text-gray-400'
            }`}
            style={{ minWidth: 0 }}
          >
            <Package size={23} />
            Bestand
          </Link>
        </div>
      </nav>

      {/* Lagerort-Auswahl für den Scan-Shortcut */}
      {cameraOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-[#26352B]/40 p-3 pb-[max(12px,env(safe-area-inset-bottom))] md:hidden"
          onClick={() => setCameraOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="scan-location-title"
            className="w-full max-w-md rounded-[26px] border border-[#E1E4DA] bg-[#FFFEFA] p-5 shadow-[0_20px_60px_rgba(38,53,43,0.2)]"
            onClick={event => event.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#D9DFD5]" />

            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#737C73]">
                  Produkt erfassen
                </p>
                <h2
                  id="scan-location-title"
                  className="mt-1 font-serif text-2xl font-semibold text-[#294735]"
                >
                  Wo soll es hin?
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setCameraOpen(false)}
                aria-label="Schließen"
                className="rounded-full p-2 text-[#737C73] transition-colors hover:bg-[#F0F2EB] hover:text-[#294735]"
              >
                <X size={20} />
              </button>
            </div>

            {locationsLoading ? (
              <p className="py-8 text-center text-sm text-[#737C73]">
                Lagerorte werden geladen …
              </p>
            ) : locationError ? (
              <p className="mt-5 rounded-xl bg-[#F7F1E9] px-4 py-3 text-sm text-[#80543E]">
                {locationError}
              </p>
            ) : (
              <div className="mt-5 grid gap-2">
                {locations.map(location => (
                  <button
                    key={location.id}
                    type="button"
                    onClick={() => selectLocation(location.id)}
                    className="flex w-full items-center justify-between gap-4 rounded-2xl border border-[#E1E4DA] bg-[#FBFAF5] px-4 py-4 text-left transition-colors hover:border-[#9BAA94] hover:bg-[#F0F2EB]"
                  >
                    <span className="flex flex-col gap-1">
                      <span className="font-semibold text-[#294735]">
                        {location.name}
                      </span>
                      <span className="text-xs text-[#737C73]">
                        Produkt scannen und hinzufügen
                      </span>
                    </span>
                    <ArrowRight size={18} className="shrink-0 text-[#73856F]" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}
