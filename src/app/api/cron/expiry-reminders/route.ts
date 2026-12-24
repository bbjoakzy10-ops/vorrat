import { NextResponse } from 'next/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import * as webpush from 'web-push'

export const maxDuration = 60

const TIME_ZONE = 'Europe/Berlin'
const REMINDER_DAYS = 3
const NOTIFICATION_TYPE = 'expiry_3_days'

type PushSubscriptionRow = {
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
}

type PreferenceRow = {
  household_id: string
  user_id: string
  enabled: boolean
  days_before: number[]
}

type RelatedRow<T> = T | T[] | null

type ExpiringBatch = {
  id: string
  household_id: string
  product_id: string
  location_id: string
  expires_on: string | null
  opened_consume_by: string | null
  quantity: number
  quantity_unit: string
  product: RelatedRow<{ name: string }>
  location: RelatedRow<{ name: string }>
}

function getDateInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)

  const year = parts.find(part => part.type === 'year')?.value
  const month = parts.find(part => part.type === 'month')?.value
  const day = parts.find(part => part.type === 'day')?.value

  if (!year || !month || !day) {
    throw new Error('Das aktuelle Datum konnte nicht bestimmt werden.')
  }

  return `${year}-${month}-${day}`
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function firstRelation<T>(value: RelatedRow<T>): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value
}

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SERVICE_ROLE_KEY fehlt.')
  }

  // This client is server-only and intentionally does not share a user session.
  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  })
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  const authorization = request.headers.get('authorization')

  if (!cronSecret || authorization !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const supabase = getAdminClient()
    const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY
    const vapidSubject = process.env.VAPID_SUBJECT

    const today = getDateInTimeZone(new Date(), TIME_ZONE)
    const targetDate = addDays(today, REMINDER_DAYS)

    const { data: rawBatches, error: batchesError } = await supabase
      .from('stock_batches')
      .select(`
        id,
        household_id,
        product_id,
        location_id,
        expires_on,
        opened_consume_by,
        quantity,
        quantity_unit,
        product:products!stock_batches_household_id_product_id_fkey(name),
        location:locations!stock_batches_household_id_location_id_fkey(name)
      `)
      .eq('status', 'active')
      .gt('quantity', 0)
      .or(`expires_on.eq.${targetDate},opened_consume_by.eq.${targetDate}`)

    if (batchesError) throw batchesError

    const batches = (rawBatches || []) as unknown as ExpiringBatch[]
    if (batches.length === 0) {
      return NextResponse.json({
        ok: true,
        today,
        targetDate,
        checked: 0,
        sent: 0,
        message: 'Keine aktiven Produkte laufen in genau 3 Tagen ab.',
      })
    }

    const householdIds = [...new Set(batches.map(batch => batch.household_id))]
    const { data: rawMembers, error: membersError } = await supabase
      .from('household_members')
      .select('household_id, user_id')
      .in('household_id', householdIds)

    if (membersError) throw membersError

    const members = (rawMembers || []) as { household_id: string; user_id: string }[]
    const userIds = [...new Set(members.map(member => member.user_id))]

    if (userIds.length === 0) {
      return NextResponse.json({ ok: true, today, targetDate, checked: batches.length, sent: 0 })
    }

    const [{ data: rawSubscriptions, error: subscriptionsError }, { data: rawPreferences, error: preferencesError }] = await Promise.all([
      supabase
        .from('push_subscriptions')
        .select('user_id, endpoint, p256dh, auth')
        .in('user_id', userIds),
      supabase
        .from('notification_preferences')
        .select('household_id, user_id, enabled, days_before')
        .in('household_id', householdIds)
        .in('user_id', userIds),
    ])

    if (subscriptionsError) throw subscriptionsError
    if (preferencesError) throw preferencesError

    const subscriptions = (rawSubscriptions || []) as PushSubscriptionRow[]
    const preferences = (rawPreferences || []) as PreferenceRow[]
    const subscriptionsByUser = new Map<string, PushSubscriptionRow[]>()

    for (const subscription of subscriptions) {
      const list = subscriptionsByUser.get(subscription.user_id) || []
      list.push(subscription)
      subscriptionsByUser.set(subscription.user_id, list)
    }

    const preferencesByMember = new Map<string, PreferenceRow>()
    for (const preference of preferences) {
      preferencesByMember.set(`${preference.household_id}:${preference.user_id}`, preference)
    }

    if (subscriptions.length === 0) {
      return NextResponse.json({
        ok: true,
        today,
        targetDate,
        checked: batches.length,
        sent: 0,
        message: 'Es gibt passende Produkte, aber noch keine registrierten Push-Geräte.',
      })
    }

    if (!vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
      throw new Error('Die VAPID-Umgebungsvariablen sind nicht vollständig eingerichtet.')
    }

    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)

    const membersByHousehold = new Map<string, string[]>()
    for (const member of members) {
      const list = membersByHousehold.get(member.household_id) || []
      list.push(member.user_id)
      membersByHousehold.set(member.household_id, list)
    }

    let sent = 0
    let skipped = 0
    let failed = 0

    for (const batch of batches) {
      const product = firstRelation(batch.product)
      const location = firstRelation(batch.location)
      const productName = product?.name || 'Ein Produkt'
      const locationName = location?.name
      const body = `${productName} läuft in 3 Tagen ab${locationName ? ` (${locationName})` : ''}.`
      const householdMemberIds = membersByHousehold.get(batch.household_id) || []

      for (const userId of householdMemberIds) {
        const userSubscriptions = subscriptionsByUser.get(userId) || []
        if (userSubscriptions.length === 0) continue

        const preference = preferencesByMember.get(`${batch.household_id}:${userId}`)
        if (preference && (!preference.enabled || !preference.days_before.includes(REMINDER_DAYS))) {
          skipped += 1
          continue
        }

        // The existing unique index makes a daily run safe to repeat.
        const { data: logEntry, error: logError } = await supabase
          .from('notification_log')
          .insert({
            household_id: batch.household_id,
            user_id: userId,
            batch_id: batch.id,
            notification_type: NOTIFICATION_TYPE,
            target_date: targetDate,
            sent_at: null,
          })
          .select('id')
          .single()

        if (logError) {
          if (logError.code === '23505') {
            skipped += 1
            continue
          }
          console.error('Could not reserve expiry notification:', logError)
          failed += 1
          continue
        }

        const payload = JSON.stringify({
          title: 'vorrat. – bald ablaufend',
          body,
          url: `/locations/${batch.location_id}`,
          tag: `expiry-${batch.id}-${targetDate}`,
        })

        const results = await Promise.allSettled(
          userSubscriptions.map(subscription =>
            webpush.sendNotification(
              {
                endpoint: subscription.endpoint,
                keys: {
                  p256dh: subscription.p256dh,
                  auth: subscription.auth,
                },
              },
              payload,
              { TTL: 86_400 }
            )
          )
        )

        let deliveredToAtLeastOneDevice = false

        for (let index = 0; index < results.length; index += 1) {
          const result = results[index]
          if (result.status === 'fulfilled') {
            deliveredToAtLeastOneDevice = true
            continue
          }

          const statusCode = Number((result.reason as { statusCode?: number } | null)?.statusCode || 0)
          if (statusCode === 404 || statusCode === 410) {
            await supabase
              .from('push_subscriptions')
              .delete()
              .eq('endpoint', userSubscriptions[index].endpoint)
          } else {
            console.error('Expiry push delivery failed:', {
              batchId: batch.id,
              userId,
              statusCode,
              error: result.reason,
            })
          }
        }

        if (deliveredToAtLeastOneDevice) {
          await supabase
            .from('notification_log')
            .update({ sent_at: new Date().toISOString() })
            .eq('id', logEntry.id)
          sent += 1
        } else {
          // Release the deduplication entry so a manual retry can try again.
          await supabase
            .from('notification_log')
            .delete()
            .eq('id', logEntry.id)
          failed += 1
        }
      }
    }

    return NextResponse.json({
      ok: true,
      today,
      targetDate,
      checked: batches.length,
      sent,
      skipped,
      failed,
    })
  } catch (error) {
    console.error('Daily expiry reminders failed:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Ablauf-Erinnerungen konnten nicht versendet werden.' },
      { status: 500 }
    )
  }
}
