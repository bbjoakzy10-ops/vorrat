import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getActiveHousehold } from '@/lib/households/active-household'
import InventoryList from '@/components/inventory/inventory-list'

async function InventoryContent() {
  await connection()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const household = await getActiveHousehold(supabase, user.id)
  if (!household) redirect('/dashboard')

  const { data: batches, error } = await supabase
    .from('stock_batches')
    .select('*')
    .eq('household_id', household.id)
    .eq('status', 'active')
    .order('expires_on', { ascending: true, nullsFirst: false })

  if (error) return <p className="p-8 text-red-600">{error.message}</p>

  const productIds = [...new Set((batches || []).map(batch => batch.product_id))]

  const { data: products } = productIds.length
    ? await supabase
        .from('products')
        .select('*')
        .in('id', productIds)
        .eq('household_id', household.id)
    : { data: [] }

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
        <Link href="/dashboard" className="flex items-center gap-2 text-sm text-gray-500">
          <ArrowLeft size={18} />
          Dashboard
        </Link>

        <h1 className="mt-8 text-3xl font-bold text-[#294735]">Gesamter Bestand</h1>
        <p className="mt-2 text-gray-500">
          {initialItems.length} Bestandseinträge an allen Lagerorten
        </p>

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

export default function InventoryPage() {
  return (
    <Suspense fallback={<p className="p-8">Bestand wird geladen...</p>}>
      <InventoryContent />
    </Suspense>
  )
}
