import { useAdminAnalytics } from "@/hooks/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Users,
  Building2,
  Navigation,
  Route as RouteIcon,
  Clock,
  Radio,
  CheckCircle2,
  MapPin,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const STATUS_COLORS: Record<string, string> = {
  CREATED: "hsl(217 91% 60%)",
  ACTIVE: "hsl(38 92% 50%)",
  COMPLETED: "hsl(142 71% 45%)",
  CANCELLED: "hsl(0 84% 60%)",
};

function StatCard({
  title,
  value,
  hint,
  icon: Icon,
  iconClass,
  testId,
}: {
  title: string;
  value: string | number;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass?: string;
  testId: string;
}) {
  return (
    <Card className="h-full" data-testid={testId}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className={`h-4 w-4 ${iconClass ?? "text-muted-foreground"}`} />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

function formatTransport(label: string): string {
  return label
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });
}

export default function Analytics() {
  const { data, isLoading } = useAdminAnalytics();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Analytics</h2>
          <p className="text-muted-foreground">Operational metrics across all employees.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { totals, distance, trips_by_status, trips_by_transport, trips_by_branch, top_employees, completed_last_7_days } = data;

  const weeklyData = completed_last_7_days.map((d) => ({ ...d, day: formatDay(d.date) }));
  const transportData = trips_by_transport.map((t) => ({ ...t, name: formatTransport(t.label) }));

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500" data-testid="page-analytics">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Analytics</h2>
        <p className="text-muted-foreground">Operational metrics across all employees.</p>
      </div>

      {/* Headline numbers */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Employees" value={totals.total_employees} hint={`${totals.active_employees} active • ${totals.inactive_employees} inactive`} icon={Users} iconClass="text-primary" testId="stat-total-employees" />
        <StatCard title="Total Branches" value={totals.total_branches} hint={`${totals.avg_trips_per_employee} avg trips / employee`} icon={Building2} testId="stat-total-branches" />
        <StatCard title="Total Trips" value={totals.total_trips} hint={`${totals.trips_active} active now`} icon={Navigation} iconClass="text-amber-500" testId="stat-total-trips" />
        <StatCard title="Completed Trips" value={totals.trips_completed} hint={`${totals.completed_today} today • ${totals.completed_this_week} this week`} icon={CheckCircle2} iconClass="text-emerald-500" testId="stat-completed-trips" />
        <StatCard title="Total Distance" value={`${distance.total_km} km`} hint={`${distance.tracked_km} km tracked • ${distance.untracked_km} km untracked`} icon={RouteIcon} testId="stat-total-distance" />
        <StatCard title="Avg Trip Duration" value={`${totals.avg_trip_duration_minutes} min`} hint="Across completed trips" icon={Clock} testId="stat-avg-duration" />
        <StatCard title="Tracking Pings" value={totals.total_pings} hint="GPS points collected" icon={Radio} iconClass="text-primary" testId="stat-total-pings" />
        <StatCard title="This Month" value={totals.completed_this_month} hint="Completed trips (MTD)" icon={MapPin} testId="stat-this-month" />
      </div>

      {/* Trip status breakdown numbers */}
      <div className="grid gap-4 md:grid-cols-4">
        {trips_by_status.map((s) => (
          <Card key={s.label} data-testid={`stat-status-${s.label.toLowerCase()}`}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[s.label] ?? "hsl(215 20% 65%)" }} />
                {formatTransport(s.label)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{s.count}</div>
              <p className="text-xs text-muted-foreground">
                {totals.total_trips > 0 ? Math.round((s.count / totals.total_trips) * 100) : 0}% of all trips
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Completed Trips — Last 7 Days</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={32} />
                  <Tooltip
                    cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="count" name="Completed" fill="hsl(142 71% 45%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Trips by Transport Mode</CardTitle>
          </CardHeader>
          <CardContent>
            {transportData.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={transportData} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} className="stroke-muted" />
                    <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} fontSize={12} width={96} />
                    <Tooltip
                      cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
                      contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                    />
                    <Bar dataKey="count" name="Trips" fill="hsl(217 91% 60%)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground">No trips recorded yet.</div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Per-branch table */}
      <Card>
        <CardHeader>
          <CardTitle>Trips by Branch</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Branch</TableHead>
                  <TableHead className="text-right">Employees</TableHead>
                  <TableHead className="text-right">Total Trips</TableHead>
                  <TableHead className="text-right">Active</TableHead>
                  <TableHead className="text-right">Completed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trips_by_branch.map((b) => (
                  <TableRow key={b.branch_id} data-testid={`row-branch-${b.branch_id}`}>
                    <TableCell className="font-medium">{b.branch_name}</TableCell>
                    <TableCell className="text-right">{b.employee_count}</TableCell>
                    <TableCell className="text-right">{b.total_trips}</TableCell>
                    <TableCell className="text-right">{b.active_trips}</TableCell>
                    <TableCell className="text-right">{b.completed_trips}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Top employees table */}
      <Card>
        <CardHeader>
          <CardTitle>Top Employees by Trips</CardTitle>
        </CardHeader>
        <CardContent>
          {top_employees.length > 0 ? (
            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Branch</TableHead>
                    <TableHead className="text-right">Total Trips</TableHead>
                    <TableHead className="text-right">Active</TableHead>
                    <TableHead className="text-right">Completed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {top_employees.map((e, i) => (
                    <TableRow key={e.employee_id} data-testid={`row-top-employee-${e.employee_id}`}>
                      <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                      <TableCell className="font-medium">{e.employee_name}</TableCell>
                      <TableCell>{e.branch_name ?? "—"}</TableCell>
                      <TableCell className="text-right">{e.total_trips}</TableCell>
                      <TableCell className="text-right">{e.active_trips}</TableCell>
                      <TableCell className="text-right">{e.completed_trips}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="py-8 text-center text-muted-foreground">No trips recorded yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
