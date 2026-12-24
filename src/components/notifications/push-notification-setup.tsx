'use client'

import { useEffect, useState } from 'react'
import { Bell, BellRing, CheckCircle2, LoaderCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type SetupStatus = 'checking' | 'idle' | 'enabled' | 'unsupported' | 'error'

type NavigatorWithStandalone = Navigator & {
  standalone?: boolean
}

function base64UrlToUint8Array(value: string): Uint8Array {
  const padding = '='.repeat((4 - (value.length % 4)) % 4)
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  const bytes = new Uint8Array(raw.length)

  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index)
  }

  return bytes
}

function isIosDevice() {
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

function isStandaloneApp() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as NavigatorWithStandalone).standalone === true
  )
}

export default function PushNotificationSetup() {
  const [status, setStatus] = useState<SetupStatus>('checking')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let cancelled = false

    async function checkExistingSubscription() {
      try {
        if (
          !('serviceWorker' in navigator) ||
          typeof window.Notification === 'undefined' ||
          !window.isSecureContext
        ) {
          if (!cancelled) setStatus('unsupported')
          return
        }

        const supabase = createClient()
        const {
          data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
          if (!cancelled) setStatus('idle')
          return
        }

        const registration = await navigator.serviceWorker.getRegistration('/')
        const subscription = registration?.pushManager
          ? await registration.pushManager.getSubscription()
          : null

        if (!subscription) {
          if (!cancelled) setStatus('idle')
          return
        }

        const { data, error } = await supabase
          .from('push_subscriptions')
          .select('id')
          .eq('user_id', user.id)
          .eq('endpoint', subscription.endpoint)
          .maybeSingle()

        if (error) throw error
        if (!cancelled) setStatus(data ? 'enabled' : 'idle')
      } catch {
        if (!cancelled) setStatus('idle')
      }
    }

    void checkExistingSubscription()

    return () => {
      cancelled = true
    }
  }, [])

  async function enableNotifications() {
    if (loading) return

    setLoading(true)
    setMessage('')

    try {
      if (!('serviceWorker' in navigator) || typeof window.Notification === 'undefined') {
        throw new Error('Dieser Browser unterstützt keine Push-Mitteilungen.')
      }

      if (!window.isSecureContext) {
        throw new Error('Push-Mitteilungen benötigen eine sichere HTTPS-Verbindung.')
      }

      if (isIosDevice() && !isStandaloneApp()) {
        throw new Error('Öffne vorrat. über das App-Icon auf deinem Home-Bildschirm.')
      }

      const supabase = createClient()
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError || !user) {
        throw new Error('Bitte melde dich erneut an.')
      }

      const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      if (!vapidPublicKey) {
        throw new Error('Der öffentliche Push-Schlüssel fehlt in der Vercel-Konfiguration.')
      }

      // Permission must be requested directly from this user interaction.
      let permission = Notification.permission
      if (permission === 'default') {
        permission = await Notification.requestPermission()
      }

      if (permission !== 'granted') {
        throw new Error(
          permission === 'denied'
            ? 'Benachrichtigungen sind für vorrat. gesperrt. Erlaube sie in den Geräteeinstellungen.'
            : 'Bitte erlaube vorrat. den Versand von Benachrichtigungen.'
        )
      }

      await navigator.serviceWorker.register('/sw.js', { scope: '/' })
      const registration = await navigator.serviceWorker.ready

      if (!registration.pushManager) {
        throw new Error('Der Service Worker unterstützt auf diesem Gerät keine Push-Mitteilungen.')
      }

      let subscription = await registration.pushManager.getSubscription()
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(vapidPublicKey) as unknown as BufferSource,
        })
      }

      const subscriptionData = subscription.toJSON()
      const p256dh = subscriptionData.keys?.p256dh
      const auth = subscriptionData.keys?.auth

      if (!subscription.endpoint || !p256dh || !auth) {
        throw new Error('Das Gerät hat keine vollständigen Push-Daten bereitgestellt.')
      }

      const { error: saveError } = await supabase
        .from('push_subscriptions')
        .upsert(
          {
            user_id: user.id,
            endpoint: subscription.endpoint,
            p256dh,
            auth,
          },
          { onConflict: 'endpoint' }
        )

      if (saveError) throw saveError

      setStatus('enabled')
      setMessage('Dieses Gerät erhält jetzt Erinnerungen, wenn Produkte in 3 Tagen ablaufen.')
    } catch (error) {
      setStatus('error')
      setMessage(error instanceof Error ? error.message : 'Benachrichtigungen konnten nicht aktiviert werden.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="mt-8 rounded-[22px] border border-[#E1E5DA] bg-[#FFFEFA] p-5 md:flex md:items-center md:justify-between md:gap-6 md:p-6">
      <div className="max-w-xl">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7B8378]">
          Erinnerungen
        </p>
        <h3 className="mt-1 font-serif text-xl font-semibold text-[#294735]">
          Ablauf-Erinnerungen
        </h3>
        <p className="mt-1 text-sm leading-6 text-[#737C73]">
          Du bekommst eine persönliche Push-Mitteilung, wenn ein Produkt in 3 Tagen abläuft.
        </p>
      </div>

      <div className="mt-4 shrink-0 md:mt-0 md:text-right">
        {status === 'checking' ? (
          <span className="inline-flex items-center gap-2 text-sm text-[#737C73]">
            <LoaderCircle size={16} className="animate-spin" />
            Gerät wird geprüft …
          </span>
        ) : status === 'enabled' ? (
          <span className="inline-flex items-center gap-2 rounded-full bg-[#EDF1E9] px-4 py-2 text-sm font-medium text-[#315B43]">
            <CheckCircle2 size={17} />
            Auf diesem Gerät aktiviert
          </span>
        ) : status === 'unsupported' ? (
          <span className="text-sm text-[#8A6252]">
            Push-Mitteilungen werden hier nicht unterstützt.
          </span>
        ) : (
          <button
            type="button"
            onClick={enableNotifications}
            disabled={loading}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#315B43] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#264936] active:scale-[0.98] disabled:cursor-wait disabled:opacity-65 md:w-auto"
          >
            {loading ? (
              <LoaderCircle size={18} className="animate-spin" />
            ) : (
              <Bell size={18} />
            )}
            {loading ? 'Wird aktiviert …' : 'Benachrichtigungen aktivieren'}
          </button>
        )}

        {message && (
          <p
            role="status"
            aria-live="polite"
            className={`mt-3 max-w-sm text-left text-xs leading-5 md:text-right ${
              status === 'error' ? 'text-[#A04D42]' : 'text-[#526B4F]'
            }`}
          >
            {status === 'enabled' && <BellRing size={13} className="mr-1 inline -translate-y-px" />}
            {message}
          </p>
        )}
      </div>
    </section>
  )
}
