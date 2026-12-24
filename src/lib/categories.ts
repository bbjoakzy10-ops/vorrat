import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Deletes a category only when no product in the household still uses it.
 * Product rows are kept; this function only removes an unused category row.
 */
export async function deleteCategoryIfUnused(
  supabase: SupabaseClient,
  householdId: string,
  categoryId: string | null | undefined
) {
  if (!categoryId) return

  const { count, error: countError } = await supabase
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('household_id', householdId)
    .eq('category_id', categoryId)

  if (countError) throw countError

  // Only delete on an explicit zero count. A null count must never delete data.
  if (count !== 0) return

  const { error: deleteError } = await supabase
    .from('categories')
    .delete()
    .eq('id', categoryId)
    .eq('household_id', householdId)

  if (deleteError) throw deleteError
}
