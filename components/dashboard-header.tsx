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
  const currentPage = pathname === "/dashboard"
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
        pathname !== "/dashboard/members" &&
      pathname !== "/dashboard/activities" &&
      !isActivityAttendancePage && (
        <header className="sticky top-0 z-30 mx-auto flex w-full max-w-[480px] items-center gap-3 border-b border-[#E1EBE3] bg-[#E8F3EA]/95 px-4 py-[calc(0.75rem+env(safe-area-inset-top))] text-[#0F2A1E] backdrop-blur-xl">
          <Link
            href="/dashboard"
            aria-label="Dashboard home"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#17694A] text-white shadow-sm"
          >
            <Home aria-hidden="true" className="h-6 w-6" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-[#5F6F66]">Worship Team Cyahafi</p>
            <h1 className="truncate text-xl font-extrabold capitalize">{currentPage}</h1>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleLogout}
            aria-label="Log out"
            className="h-10 w-10 shrink-0 rounded-full text-[#17694A] hover:bg-white"
            type="button"
          >
            <LogOut aria-hidden="true" className="h-5 w-5" />
          </Button>
        </header>
      )}
    </>
  )
}
