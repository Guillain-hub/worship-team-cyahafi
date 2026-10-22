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

    if (role === 'Admin' || role === 'Leader') {
      if (pathname?.startsWith('/dashboard/member')) {
        router.replace('/dashboard')
      }
    } else {
      const isAllowedPath = pathname?.startsWith('/dashboard/member') || pathname?.startsWith('/dashboard/settings')
      const isDashboardPath = pathname?.startsWith('/dashboard')

      if (isDashboardPath && !isAllowedPath) {
        router.replace('/dashboard/member')
      }
    }
  }, [user, loading, pathname, router])

  return null
}
