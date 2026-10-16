import type React from "react"
import RoleGuard from "@/components/role-guard"
import { SettingsProvider } from "@/components/settings-provider"
import DashboardHeader from "@/components/dashboard-header"
import DashboardFooter from "@/components/dashboard-footer"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <SettingsProvider>
      <RoleGuard />
      <div className="min-h-screen bg-[#E8F3EA] text-[#0F2A1E]">
        <DashboardHeader />
        <main className="min-h-[calc(100vh-7rem)] flex-1 overflow-x-hidden px-3 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-4 md:px-6 lg:px-8">
          <div className="mx-auto max-w-5xl">{children}</div>
        </main>
        <DashboardFooter />
      </div>
    </SettingsProvider>
  )
}
