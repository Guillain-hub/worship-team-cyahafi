"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CalendarDays, ChevronUp, Home, LogOut, MoreHorizontal, Wallet } from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { getDashboardNavItems } from "@/components/dashboard-nav-items"

export default function DashboardFooter() {
  const pathname = usePathname()
  const router = useRouter()
  const { user, logout } = useAuth()
  const [moreOpen, setMoreOpen] = useState(false)
  const userRole = typeof user?.role === 'object' ? user.role?.name : user?.role
  const visibleItems = getDashboardNavItems(userRole)

  useEffect(() => {
    setMoreOpen(false)
  }, [pathname])

  if (visibleItems.length === 0) {
    return null
  }

  const primaryRoutes = [
    "/dashboard",
    "/dashboard/member",
    "/dashboard/members",
    "/dashboard/activities",
    "/dashboard/contributions",
  ]
  const mobileItems = primaryRoutes
    .map((url) => visibleItems.find((item) => item.url === url))
    .filter((item): item is (typeof visibleItems)[number] => Boolean(item))
    .slice(0, 4)
  const moreItems = visibleItems.filter(
    (item) => !mobileItems.some((primaryItem) => primaryItem.url === item.url),
  )

  const isActive = (url: string) =>
    pathname === url || (url !== "/dashboard" && pathname.startsWith(`${url}/`))

  const handleLogout = async () => {
    await logout()
    router.replace("/login")
  }

  return (
    <>
      <div className="fixed inset-x-0 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] z-40 mx-auto w-full max-w-[480px] px-4">
        <nav
          id="dashboard-more-menu"
          aria-label="More dashboard pages"
          hidden={!moreOpen}
          className="mb-3 ml-auto w-56 rounded-2xl border border-[#E8EEE9] bg-white p-2 shadow-[0_8px_28px_rgba(15,42,30,.16)]"
        >
          {moreItems.map((item) => (
            <Link
              key={item.url}
              href={item.url}
              onClick={() => setMoreOpen(false)}
              aria-current={isActive(item.url) ? "page" : undefined}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors",
                isActive(item.url)
                  ? "bg-[#E1F0E6] text-[#17694A]"
                  : "text-[#2C3E34] hover:bg-[#F3F7F4]",
              )}
            >
              <item.icon aria-hidden="true" className="h-5 w-5" />
              {item.title}
            </Link>
          ))}
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50"
          >
            <LogOut aria-hidden="true" className="h-5 w-5" />
            Log out
          </button>
        </nav>
      </div>

      <footer className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[480px] rounded-t-[26px] bg-white px-1.5 pb-[calc(0.7rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-4px_20px_rgba(15,42,30,.08)]">
        <nav aria-label="Main navigation" className="flex items-stretch justify-around">
          {mobileItems.map((item) => {
            const Icon =
              item.url === "/dashboard" || item.url === "/dashboard/member"
                ? Home
                : item.url === "/dashboard/activities"
                  ? CalendarDays
                  : item.url === "/dashboard/contributions"
                    ? Wallet
                    : item.icon

            return (
              <Link
                key={item.url}
                href={item.url}
                aria-current={isActive(item.url) ? "page" : undefined}
                className={cn(
                  "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition-colors",
                  isActive(item.url)
                    ? "font-bold text-[#17694A]"
                    : "text-[#6B7B72] hover:text-[#17694A]",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "h-7 w-7",
                    (item.url === "/dashboard" || item.url === "/dashboard/member") && "fill-current",
                  )}
                />
                <span>
                  {item.url === "/dashboard"
                    ? "Home"
                    : item.url === "/dashboard/member"
                      ? "Home"
                      : item.url === "/dashboard/activities"
                        ? "Events"
                        : item.url === "/dashboard/contributions"
                          ? "Money"
                          : item.title}
                </span>
                {isActive(item.url) && (
                  <span aria-hidden="true" className="absolute -bottom-0.5 h-[3px] w-6 rounded-full bg-[#17694A]" />
                )}
              </Link>
            )
          })}
          <button
            type="button"
            aria-label="More navigation options"
            aria-expanded={moreOpen}
            aria-controls="dashboard-more-menu"
            onClick={() => setMoreOpen((isOpen) => !isOpen)}
            className={cn(
              "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition-colors",
              moreOpen || moreItems.some((item) => isActive(item.url))
                ? "font-bold text-[#17694A]"
                : "text-[#6B7B72] hover:text-[#17694A]",
            )}
          >
            {moreOpen ? (
              <ChevronUp aria-hidden="true" className="h-7 w-7" />
            ) : (
              <MoreHorizontal aria-hidden="true" className="h-7 w-7" />
            )}
            <span>More</span>
          </button>
        </nav>
      </footer>
    </>
  )
}
