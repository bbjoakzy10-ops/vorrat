import { Suspense } from 'react'
import { connection } from 'next/server'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getActiveHousehold } from '@/lib/households/active-household'
import InventoryList from '@/components/inventory/inventory-list'

async function LocationContent({
  params,
}: {
  params: Promise<{ locationId: string }>
}) {
  await connection()

  const { locationId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const household = await getActiveHousehold(supabase, user.id)
  if (!household) redirect('/dashboard')

  const { data: location } = await supabase
    .from('locations')
    .select('*')
    .eq('id', locationId)
    .eq('household_id', household.id)
    .maybeSingle()

  if (!location) notFound()

  const { data: batches, error } = await supabase
    .from('stock_batches')
    .select('*')
    .eq('location_id', locationId)
    .eq('household_id', household.id)
    .eq('status', 'active')
    .order('expires_on', { ascending: true, nullsFirst: false })

  if (error) return <p className="p-8 text-red-600">{error.message}</p>

  const productIds = [...new Set((batches || []).map(batch => batch.product_id))]
  const { data: products, error: productError } = productIds.length
    ? await supabase
        .from('products')
        .select('id, name, brand, barcode, category, category_id, package_size, image_url')
        .in('id', productIds)
        .eq('household_id', household.id)
    : { data: [], error: null }

  if (productError) return <p className="p-8 text-red-600">{productError.message}</p>

  const productMap = new Map((products || []).map(product => [product.id, product]))
  const initialItems = (batches || [])
    .filter(batch => productMap.has(batch.product_id))
    .map(batch => ({ ...batch, product: productMap.get(batch.product_id)! }))

  const { data: locations } = await supabase
    .from('locations')
    .select('id, name')
    .eq('household_id', household.id)
    .order('sort_order')

  const { data: categories } = await supabase
    .from('categories')
    .select('id, name')
    .eq('household_id', household.id)
    .order('name')

  return (
    <main className="min-h-screen bg-[#F5F5EF] p-6 md:p-10">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard" className="flex items-center gap-2 text-sm text-gray-500 hover:text-green-800">
          <ArrowLeft size={18} />
          Dashboard
        </Link>

        <div className="mt-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-[#294735]">{location.name}</h1>
            <p className="mt-2 text-gray-500">{initialItems.length} Bestandseinträge</p>
          </div>

          <Link
            href={`/inventory/new?locationId=${location.id}`}
            className="flex items-center gap-2 rounded-xl bg-[#315B43] px-4 py-3 text-white hover:bg-[#264936]"
          >
            <Plus size={20} />
            <span>Produkt hinzufügen</span>
          </Link>
        </div>

        <div className="mt-8">
          <InventoryList
            initialItems={initialItems}
            householdId={household.id}
            locations={locations || []}
            categories={categories || []}
          />
        </div>
      </div>
    </main>
  )
}

export default function LocationPage({
  params,
}: {
  params: Promise<{ locationId: string }>
}) {
  return (
    <Suspense fallback={<p className="p-8">Lagerort wird geladen...</p>}>
      <LocationContent params={params} />
    </Suspense>
  )
}
