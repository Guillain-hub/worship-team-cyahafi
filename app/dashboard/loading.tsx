import { DashboardSkeleton } from "@/components/ui/dashboard-skeleton"

export default function DashboardLoading() {
  return (
    <div className="mx-auto max-w-5xl py-4 sm:py-8">
      <DashboardSkeleton message="Loading dashboard" />
    </div>
  )
}
