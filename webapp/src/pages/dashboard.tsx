import { useDashboardSummary, useMovements } from "@/hooks/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, Building2, Navigation, Activity } from "lucide-react";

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
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Trips</CardTitle>
              <Navigation className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summaryData.summary.active_trips}</div>
              <p className="text-xs text-muted-foreground">
                Out of {summaryData.summary.total_trips} total trips
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Employees</CardTitle>
              <Activity className="h-4 w-4 text-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summaryData.summary.active_employees}</div>
              <p className="text-xs text-muted-foreground">
                Out of {summaryData.summary.total_employees} total employees
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Completed Today</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summaryData.summary.completed_trips_today}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Branches</CardTitle>
              <Building2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summaryData.summary.total_branches}</div>
            </CardContent>
          </Card>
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
                  <div key={mov.trip_id} className="flex items-center p-3 border rounded-lg bg-card hover:bg-muted/50 transition-colors">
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
                    </div>
                  </div>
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
