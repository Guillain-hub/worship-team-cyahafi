"use client"

import { useEffect } from "react"
import { useAuth } from "@/components/auth-provider"
import { usePathname, useRouter } from "next/navigation"

export default function RoleGuard() {
  const { user, loading } = useAuth()
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    if (loading) return
    if (!user) return
    
    const role = typeof user?.role === 'object' ? user.role?.name : user?.role
    const isMemberDashboardPath =
      pathname === '/dashboard/member' || pathname?.startsWith('/dashboard/member/')
    const isMemberNotificationsPage = pathname === '/dashboard/member/notifications'
    const isNotificationManagementPage = pathname?.startsWith('/dashboard/notification-management')
    const isContributionNotificationsPage = pathname?.startsWith('/dashboard/contribution-notifications')

    if (role === 'Admin' || role === 'Leader') {
      if ((isNotificationManagementPage || isContributionNotificationsPage) && role !== 'Admin') {
        router.replace('/dashboard')
        return
      }
      if (isMemberDashboardPath && !isMemberNotificationsPage) {
        router.replace('/dashboard')
      }
    } else {
      const isAllowedPath = isMemberDashboardPath || pathname?.startsWith('/dashboard/settings')
      const isDashboardPath = pathname?.startsWith('/dashboard')

      if (isDashboardPath && !isAllowedPath) {
        router.replace('/dashboard/member')
      }
    }
  }, [user, loading, pathname, router])

  return null
}
