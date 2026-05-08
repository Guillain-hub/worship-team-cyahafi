"use client"

import Link from "next/link"
import { useAuth } from "@/components/auth-provider"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { getDashboardNavItems } from "@/components/dashboard-nav-items"

export default function DashboardFooter() {
  const pathname = usePathname()
  const { user } = useAuth()
  const userRole = typeof user?.role === 'object' ? user.role?.name : user?.role
  const visibleItems = getDashboardNavItems(userRole)

  if (visibleItems.length === 0) {
    return null
  }

  return (
    <footer className="fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-slate-950/95 backdrop-blur-xl shadow-inner">
      <nav className="mx-auto flex max-w-7xl items-center justify-center gap-1 overflow-x-auto px-2 py-2 sm:gap-2 sm:px-4 sm:py-3">
        {visibleItems.map((item) => {
          const isActive = pathname === item.url
          return (
            <Link
              key={item.url}
              href={item.url}
              aria-label={item.title}
              className={cn(
                'inline-flex min-w-[3rem] max-w-[8rem] items-center justify-center gap-2 rounded-full px-2 py-2 text-[10px] font-semibold transition-all duration-200',
                isActive
                  ? 'bg-primary/15 text-primary'
                  : 'text-slate-300 hover:text-white',
              )}
            >
              <item.icon className="h-5 w-5" aria-hidden="true" />
              <span className="hidden md:inline whitespace-nowrap">{item.title}</span>
            </Link>
          )
        })}
      </nav>
    </footer>
  )
}
