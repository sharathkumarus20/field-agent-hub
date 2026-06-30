import { useParams, Link } from "wouter";
import { useEmployee, useTrips } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, User, Phone, MapPin, Calendar, Clock } from "lucide-react";
import { format } from "date-fns";

export default function EmployeeDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: employee, isLoading: empLoading } = useEmployee(id);
  const { data: trips, isLoading: tripsLoading } = useTrips({ employee_id: id });

  if (empLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!employee) {
    return <div>Employee not found.</div>;
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center gap-4 mb-4">
        <Button variant="ghost" size="icon" asChild className="rounded-full">
          <Link href="/employees"><ArrowLeft className="w-5 h-5" /></Link>
        </Button>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{employee.name}</h2>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant={employee.is_active ? "default" : "secondary"}>
              {employee.is_active ? "Active Profile" : "Inactive Profile"}
            </Badge>
            <span className="text-sm text-muted-foreground">ID: {employee.id.slice(0, 8)}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-1">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="w-5 h-5" /> Agent Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-sm font-medium leading-none">Phone Number</p>
                <p className="text-sm text-muted-foreground mt-1">{employee.phone_number}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-sm font-medium leading-none">Assigned Branch</p>
                <p className="text-sm text-muted-foreground mt-1">{employee.branch?.name || "None"}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="w-5 h-5" /> Trip History
            </CardTitle>
          </CardHeader>
          <CardContent>
            {tripsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-10 w-full" />)}
              </div>
            ) : trips && trips.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Destination</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Ended</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trips.map(trip => (
                    <TableRow key={trip.id}>
                      <TableCell className="font-medium">{trip.destination_text}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={
                          trip.status === "ACTIVE" ? "border-emerald-500/50 text-emerald-600 bg-emerald-500/10" : 
                          trip.status === "COMPLETED" ? "border-primary/50 text-primary bg-primary/10" :
                          "border-muted-foreground/30 text-muted-foreground"
                        }>
                          {trip.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {trip.started_at ? format(new Date(trip.started_at), "MMM d, h:mm a") : "-"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {trip.ended_at ? format(new Date(trip.ended_at), "MMM d, h:mm a") : "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" asChild>
                          <Link href={`/trips/${trip.id}`}>View Route</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-6 text-muted-foreground">
                No trips recorded for this agent yet.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
