import type { LucideIcon } from "lucide-react"
import { LayoutDashboard, Users, Calendar, HandCoins, Settings, FileDown, Palette, Bell, BellRing } from "lucide-react"

type DashboardNavItem = {
  title: string
  url: string
  icon: LucideIcon
}

const items: DashboardNavItem[] = [
  {
    title: "Overview",
    url: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    title: "Members",
    url: "/dashboard/members",
    icon: Users,
  },
  {
    title: "Activities",
    url: "/dashboard/activities",
    icon: Calendar,
  },
  {
    title: "Contributions",
    url: "/dashboard/contributions",
    icon: HandCoins,
  },
  {
    title: "Reports",
    url: "/dashboard/reports",
    icon: FileDown,
  },
  {
    title: "Settings",
    url: "/dashboard/settings",
    icon: Settings,
  },
]

const adminItems: DashboardNavItem[] = [
  {
    title: "Notification Manager",
    url: "/dashboard/notification-management",
    icon: BellRing,
  },
  {
    title: "Contribution Notifications",
    url: "/dashboard/contribution-notifications",
    icon: HandCoins,
  },
  {
    title: "Content Manager",
    url: "/dashboard/content-management",
    icon: Palette,
  },
]

const notificationsItem: DashboardNavItem = {
  title: "Notifications",
  url: "/dashboard/member/notifications",
  icon: Bell,
}

export function getDashboardNavItems(userRole?: string | null) {
  if (userRole !== 'Admin' && userRole !== 'Leader') {
    return [
      {
        title: "Home",
        url: "/dashboard/member",
        icon: LayoutDashboard,
      },
      {
        title: "Settings",
        url: "/dashboard/settings",
        icon: Settings,
      },
    ]
  }

  if (userRole === 'Leader') {
    return [
      items[0],
      items[1],
      items[2],
      items[3],
      notificationsItem,
      items[5],
    ]
  }

  if (userRole === 'Admin') {
    return [...items.slice(0, 5), ...adminItems, notificationsItem, items[5]]
  }

  return items
}
