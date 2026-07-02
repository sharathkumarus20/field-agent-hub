import { Link } from "wouter";
import { useDashboardSummary, useMovements } from "@/hooks/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, Building2, Navigation, Activity, ChevronRight } from "lucide-react";

export default function Dashboard() {
  const { data: summaryData, isLoading: summaryLoading } = useDashboardSummary();
  const { data: movements, isLoading: movementsLoading } = useMovements(50, { refetchInterval: 10000 });

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Overview</h2>
        <p className="text-muted-foreground">Live operations status and today's metrics.</p>
      </div>

      {summaryLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      ) : summaryData ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Link href="/employees?filter=active-trips" data-testid="link-metric-active-trips">
            <Card className="group cursor-pointer hover:border-primary/50 hover:shadow-sm transition-all h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active Trips</CardTitle>
                <Navigation className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{summaryData.summary.active_trips}</div>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  Out of {summaryData.summary.total_trips} total trips
                  <ChevronRight className="h-3 w-3 opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0" />
                </p>
              </CardContent>
            </Card>
          </Link>
          <Link href="/employees" data-testid="link-metric-active-employees">
            <Card className="group cursor-pointer hover:border-primary/50 hover:shadow-sm transition-all h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active Employees</CardTitle>
                <Activity className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{summaryData.summary.active_employees}</div>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  Out of {summaryData.summary.total_employees} total employees
                  <ChevronRight className="h-3 w-3 opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0" />
                </p>
              </CardContent>
            </Card>
          </Link>
          <Link href="/trips?filter=completed-today" data-testid="link-metric-completed-today">
            <Card className="group cursor-pointer hover:border-primary/50 hover:shadow-sm transition-all h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Completed Today</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{summaryData.summary.completed_trips_today}</div>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  View trips
                  <ChevronRight className="h-3 w-3 opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0" />
                </p>
              </CardContent>
            </Card>
          </Link>
          <Link href="/branches" data-testid="link-metric-branches">
            <Card className="group cursor-pointer hover:border-primary/50 hover:shadow-sm transition-all h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Branches</CardTitle>
                <Building2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{summaryData.summary.total_branches}</div>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  View branches
                  <ChevronRight className="h-3 w-3 opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0" />
                </p>
              </CardContent>
            </Card>
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4">
          <CardHeader>
            <CardTitle>Live Movement Feed</CardTitle>
          </CardHeader>
          <CardContent>
            {movementsLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : movements && movements.length > 0 ? (
              <div className="space-y-4">
                {movements.map((mov) => (
                  <Link
                    key={mov.trip_id}
                    href={`/trips/${mov.trip_id}`}
                    data-testid={`link-movement-${mov.trip_id}`}
                    className="flex items-center p-3 border rounded-lg bg-card hover:border-primary/50 hover:bg-muted/50 transition-colors cursor-pointer"
                  >
                    <div className="flex-1 space-y-1">
                      <div className="text-sm font-medium leading-none">{mov.employee_name}</div>
                      <div className="text-sm text-muted-foreground">
                        {mov.branch_name} • {mov.mode_of_transport}
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right space-y-1">
                        <div className="text-sm font-medium">{mov.status}</div>
                        <div className="text-xs text-muted-foreground">Pings: {mov.ping_count}</div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground">
                No active movements right now.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
