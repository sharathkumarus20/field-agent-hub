import { Link, useSearch } from "wouter";
import { useTrips } from "@/hooks/queries";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, Navigation } from "lucide-react";

// Trips list. Currently focused on the "Completed Today" dashboard drill-down:
// with ?filter=completed-today it shows only trips completed since the start of
// today (UTC), matching the dashboard's Completed Today metric exactly.
function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

export default function Trips() {
  const queryString = useSearch();
  const completedToday =
    new URLSearchParams(queryString).get("filter") === "completed-today";

  const { data: trips, isLoading } = useTrips({ trip_status: "COMPLETED" });

  const startOfDay = startOfTodayUtc();
  const filteredTrips = (trips ?? []).filter((t) => {
    if (!completedToday) return true;
    return t.ended_at != null && new Date(t.ended_at) >= startOfDay;
  });

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          {completedToday ? "Completed Today" : "Completed Trips"}
        </h2>
        <p className="text-muted-foreground">
          {completedToday
            ? "Trips completed since the start of today."
            : "All completed field trips."}
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : filteredTrips.length > 0 ? (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Branch</TableHead>
                <TableHead>Transport</TableHead>
                <TableHead>Destination</TableHead>
                <TableHead>Started</TableHead>
                <TableHead>Ended</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTrips.map((trip) => (
                <TableRow key={trip.id} data-testid={`row-trip-${trip.id}`}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/trips/${trip.id}`}
                      className="hover:underline"
                      data-testid={`link-trip-${trip.id}`}
                    >
                      {trip.employee?.name ?? "Unknown"}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {trip.employee?.branch?.name ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{trip.mode_of_transport}</Badge>
                  </TableCell>
                  <TableCell
                    className="max-w-[16rem] truncate"
                    title={trip.destination_text}
                  >
                    {trip.destination_text || "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(trip.started_at)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(trip.ended_at)}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/trips/${trip.id}`}
                      aria-label="View trip"
                      data-testid={`link-trip-row-${trip.id}`}
                    >
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center">
          <Navigation className="mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-muted-foreground">
            {completedToday
              ? "No trips have been completed today yet."
              : "No completed trips yet."}
          </p>
        </div>
      )}
    </div>
  );
}
