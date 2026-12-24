import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect, notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getActiveHousehold } from '@/lib/households/active-household'
import ProductForm from '@/components/inventory/product-form'

async function NewProductContent({
  searchParams,
}: {
  searchParams: Promise<{ locationId?: string }>
}) {
  await connection()

  const { locationId } = await searchParams
  if (!locationId) redirect('/dashboard')

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const household = await getActiveHousehold(supabase, user.id)
  if (!household) redirect('/dashboard')

  const { data: location } = await supabase
    .from('locations')
    .select('id, name')
    .eq('id', locationId)
    .eq('household_id', household.id)
    .maybeSingle()

  if (!location) notFound()

  return (
    <ProductForm
      householdId={household.id}
      locationId={location.id}
      locationName={location.name}
    />
  )
}

export default function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ locationId?: string }>
}) {
  return (
    <Suspense fallback={<p className="p-8">Laden...</p>}>
      <NewProductContent searchParams={searchParams} />
    </Suspense>
  )
}
