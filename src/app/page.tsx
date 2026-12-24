import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

async function HomeRedirect() {
  await connection()

  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  return redirect(user ? '/dashboard' : '/login')
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F5F5EF] p-6">
          <p className="font-serif text-lg font-semibold text-[#294735]">
            vorrat. wird geladen …
          </p>
        </main>
      }
    >
      <HomeRedirect />
    </Suspense>
  )
}