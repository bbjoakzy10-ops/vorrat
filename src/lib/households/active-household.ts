import type { SupabaseClient } from '@supabase/supabase-js'

type ActiveHousehold = {
  id: string
  name: string
}

/**
 * Loads the household selected for the signed-in user.
 * Falls back to the user's oldest membership for accounts created before
 * active_household_id existed, then persists that selection on the profile.
 */
export async function getActiveHousehold(
  supabase: SupabaseClient,
  userId: string
): Promise<ActiveHousehold | null> {
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('active_household_id')
    .eq('id', userId)
    .maybeSingle()

  if (profileError) throw profileError

  if (profile?.active_household_id) {
    const { data: activeHousehold, error: activeError } = await supabase
      .from('households')
      .select('id, name')
      .eq('id', profile.active_household_id)
      .maybeSingle()

    if (activeError) throw activeError
    if (activeHousehold) return activeHousehold
  }

  const { data: membership, error: membershipError } = await supabase
    .from('household_members')
    .select('household_id')
    .eq('user_id', userId)
    .order('joined_at', { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle()

  if (membershipError) throw membershipError
  if (!membership) return null

  const { data: household, error: householdError } = await supabase
    .from('households')
    .select('id, name')
    .eq('id', membership.household_id)
    .maybeSingle()

  if (householdError) throw householdError
  if (!household) return null

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ active_household_id: household.id })
    .eq('id', userId)

  if (updateError) throw updateError

  return household
}
