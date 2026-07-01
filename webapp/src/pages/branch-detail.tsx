import { useParams, Link } from "wouter";
import { useBranches, useEmployees, useDashboardSummary } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, Building2, Users, Navigation } from "lucide-react";

export default function BranchDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: branches, isLoading: branchesLoading } = useBranches();
  const { data: employees, isLoading: employeesLoading } = useEmployees();
  const { data: summary } = useDashboardSummary();

  const branch = branches?.find(b => b.id === id);
  const branchEmployees = employees?.filter(emp => emp.branch_id === id) ?? [];
  const stats = summary?.branches.find(b => b.branch_id === id);

  if (branchesLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!branch) {
    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild className="rounded-full">
            <Link href="/branches"><ArrowLeft className="w-5 h-5" /></Link>
          </Button>
          <h2 className="text-2xl font-bold tracking-tight">Branch not found</h2>
        </div>
        <p className="text-muted-foreground">This branch may have been removed.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center gap-4 mb-4">
        <Button variant="ghost" size="icon" asChild className="rounded-full">
          <Link href="/branches"><ArrowLeft className="w-5 h-5" /></Link>
        </Button>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{branch.name}</h2>
            <p className="text-sm text-muted-foreground mt-1">Branch employees and activity.</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground flex items-center gap-1">
              <Users className="w-3 h-3" /> Agents
            </div>
            <div className="text-2xl font-bold mt-1">{branchEmployees.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground flex items-center gap-1">
              <Navigation className="w-3 h-3" /> Active Trips
            </div>
            <div className="text-2xl font-bold mt-1">{stats?.active_trips || 0}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="w-5 h-5" /> Employees
          </CardTitle>
        </CardHeader>
        <CardContent>
          {employeesLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : branchEmployees.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              No employees are assigned to this branch yet.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branchEmployees.map(emp => (
                  <TableRow key={emp.id} data-testid={`row-branch-employee-${emp.id}`}>
                    <TableCell className="font-medium">{emp.name}</TableCell>
                    <TableCell>{emp.phone_number}</TableCell>
                    <TableCell>
                      <Badge variant={emp.is_active ? "default" : "secondary"}>
                        {emp.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="link" size="sm" asChild className="h-auto p-0">
                        <Link href={`/employees/${emp.id}`}>View Details</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
