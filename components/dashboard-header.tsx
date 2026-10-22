"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Home, LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import AdminNotifications from "@/components/admin-notifications"
import { useAuth } from "@/components/auth-provider"

export default function DashboardHeader() {
  const router = useRouter()
  const pathname = usePathname()
  const { logout } = useAuth()
  const isActivityAttendancePage =
    pathname.startsWith("/dashboard/activities/") && pathname.endsWith("/attendance")
  const isContributionsPage = pathname === "/dashboard/contributions"
  const isContributionDetailPage = /^\/dashboard\/contributions\/[^/]+$/.test(pathname)
  const isMemberNotificationsPage = pathname === "/dashboard/member/notifications"
  const currentPage = isContributionsPage
    ? "Contributions"
    : pathname === "/dashboard"
      ? "Overview"
      : pathname.split("/").filter(Boolean).at(-1)?.replace(/-/g, " ") || "Dashboard"

  const handleLogout = async () => {
    await logout()
    router.replace("/login")
  }

  return (
    <>
      <AdminNotifications />
      {pathname !== "/dashboard" &&
        pathname !== "/dashboard/member" &&
        !isMemberNotificationsPage &&
        pathname !== "/dashboard/members" &&
      pathname !== "/dashboard/activities" &&
      !isActivityAttendancePage &&
      !isContributionDetailPage && (
        <header className={`sticky top-0 z-30 isolate mx-auto flex w-full max-w-[480px] items-center gap-3 overflow-hidden border-b px-4 py-[calc(0.75rem+env(safe-area-inset-top))] ${isContributionsPage ? 'border-[#064B35] text-white shadow-[0_8px_22px_rgba(5,84,59,.16)]' : 'border-[#E1EBE3] bg-[#E8F3EA]/95 text-[#0F2A1E] backdrop-blur-xl'}`}>
          {isContributionsPage && (
            <>
              <img src="/uploads/pinter.jpg" alt="" aria-hidden="true" className="absolute inset-0 -z-20 size-full object-cover object-[center_42%]" />
              <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-[#042B20]/90 via-[#064B35]/75 to-[#064B35]/55" />
            </>
          )}
          <Link
            href="/dashboard"
            aria-label="Dashboard home"
            className={`grid h-12 w-12 shrink-0 place-items-center rounded-full shadow-sm ${isContributionsPage ? 'border border-white/20 bg-white/10 text-white backdrop-blur-sm' : 'bg-[#17694A] text-white'}`}
          >
            <Home aria-hidden="true" className="h-6 w-6" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className={`truncate text-xs font-medium ${isContributionsPage ? 'text-white/75' : 'text-[#5F6F66]'}`}>Worship Team Cyahafi</p>
            <h1 className="truncate text-xl font-extrabold capitalize">{currentPage}</h1>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleLogout}
            aria-label="Log out"
            className={`h-10 w-10 shrink-0 rounded-full ${isContributionsPage ? 'text-white hover:bg-white/15 hover:text-white' : 'text-[#17694A] hover:bg-white'}`}
            type="button"
          >
            <LogOut aria-hidden="true" className="h-5 w-5" />
          </Button>
        </header>
      )}
    </>
  )
}
