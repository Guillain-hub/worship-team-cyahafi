import { DashboardSkeleton } from "@/components/ui/dashboard-skeleton"

export default function Loading() {
  return <DashboardSkeleton message="Loading contribution events" cards={3} rows={3} />
}
