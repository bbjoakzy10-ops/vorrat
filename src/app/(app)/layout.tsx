import { Suspense } from 'react'
import AppNavigation from '@/components/layout/app-navigation'

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <Suspense fallback={
        <header className="h-16 border-b bg-white px-5 flex items-center">
          <span className="text-2xl font-bold text-[#294735]">
            vorrat.
          </span>
        </header>
      }>
        <AppNavigation />
      </Suspense>

      <div className="pb-20 md:pb-0">
        {children}
      </div>
    </>
  )
}