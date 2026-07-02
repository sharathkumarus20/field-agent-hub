import { useEffect, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useEmployees, useBranches, useCreateEmployee, useMovements, useTrips } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Plus, Search, Navigation, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Employees() {
  const { data: employees, isLoading } = useEmployees();
  const { data: branches } = useBranches();
  const createEmployee = useCreateEmployee();
  const { toast } = useToast();

  // Combined filter dropdown: branches plus trip-status options. It can be
  // pre-set via the ?filter= query param (the dashboard's Active Trips card
  // links to ?filter=active-trips).
  const queryString = useSearch();
  const [, navigate] = useLocation();
  const initialFilter =
    new URLSearchParams(queryString).get("filter") === "active-trips"
      ? "active-trips"
      : "all";

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<string>(initialFilter);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [formData, setFormData] = useState({ name: "", phone_number: "", branch_id: "" });

  // Keep the dropdown in sync with the URL so navigating here from the
  // dashboard's Active Trips card applies the filter even if this page is
  // already mounted.
  useEffect(() => {
    if (new URLSearchParams(queryString).get("filter") === "active-trips") {
      setFilter("active-trips");
    }
  }, [queryString]);

  // Change the filter and drop any stale ?filter= query param so the URL and
  // the dropdown never diverge (otherwise a remount would re-apply it).
  const changeFilter = (value: string) => {
    setFilter(value);
    if (new URLSearchParams(queryString).has("filter")) {
      navigate("/employees");
    }
  };

  const activeTripFilter = filter === "active-trips";
  const completedTripFilter = filter === "completed-trips";

  // Agents currently on an active trip, resolved via the live movement feed.
  const { data: movements } = useMovements(200, {
    enabled: activeTripFilter,
    refetchInterval: activeTripFilter ? 10000 : undefined,
  });
  const activeTripEmployeeIds = new Set(
    (movements ?? [])
      .filter(m => m.status === "ACTIVE")
      .map(m => m.employee_id),
  );

  // Agents who have at least one completed trip.
  const { data: completedTrips } = useTrips(
    { trip_status: "COMPLETED" },
    { enabled: completedTripFilter },
  );
  const completedTripEmployeeIds = new Set(
    (completedTrips ?? []).map(t => t.employee_id),
  );

  const filteredEmployees = employees?.filter(emp => {
    const matchesSearch =
      emp.name.toLowerCase().includes(search.toLowerCase()) ||
      emp.phone_number.includes(search);
    let matchesFilter = true;
    if (filter === "all") {
      matchesFilter = true;
    } else if (filter === "unassigned") {
      matchesFilter = !emp.branch_id;
    } else if (filter === "active-trips") {
      matchesFilter = activeTripEmployeeIds.has(emp.id);
    } else if (filter === "completed-trips") {
      matchesFilter = completedTripEmployeeIds.has(emp.id);
    } else {
      matchesFilter = emp.branch_id === filter;
    }
    return matchesSearch && matchesFilter;
  }) ?? [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.phone_number.length !== 10) {
      toast({
        title: "Enter a valid 10-digit phone number",
        description: "Indian mobile numbers have exactly 10 digits after +91.",
        variant: "destructive",
      });
      return;
    }
    try {
      await createEmployee.mutateAsync({
        ...formData,
        phone_number: `+91${formData.phone_number}`,
      });
      setIsCreateOpen(false);
      setFormData({ name: "", phone_number: "", branch_id: "" });
      toast({ title: "Employee created successfully" });
    } catch (error: any) {
      toast({ 
        title: "Failed to create employee", 
        description: error.message,
        variant: "destructive" 
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Employees</h2>
          <p className="text-muted-foreground">
            {activeTripFilter
              ? "Showing only agents currently on an active trip."
              : completedTripFilter
                ? "Showing only agents who have completed trips."
                : "Manage field agents and dispatchers."}
          </p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-create-employee">
              <Plus className="w-4 h-4 mr-2" /> Add Employee
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Employee</DialogTitle>
              <DialogDescription>
                Create a new field agent profile. They will receive an SMS invite.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Full Name</Label>
                <Input 
                  id="name" 
                  value={formData.name} 
                  onChange={e => setFormData({ ...formData, name: e.target.value })} 
                  required 
                  data-testid="input-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-input bg-muted text-sm text-muted-foreground select-none">
                    +91
                  </span>
                  <Input 
                    id="phone" 
                    type="tel"
                    inputMode="numeric"
                    value={formData.phone_number} 
                    onChange={e => setFormData({ ...formData, phone_number: e.target.value.replace(/\D/g, "").slice(-10) })} 
                    placeholder="98xxxxxxxx" 
                    maxLength={10}
                    className="rounded-l-none"
                    required 
                    data-testid="input-phone"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch">Branch</Label>
                <Select 
                  value={formData.branch_id} 
                  onValueChange={v => setFormData({ ...formData, branch_id: v })}
                >
                  <SelectTrigger data-testid="select-branch">
                    <SelectValue placeholder="Select a branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches?.map(b => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={createEmployee.isPending} data-testid="button-submit-employee">
                  {createEmployee.isPending ? "Creating..." : "Create Employee"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="flex items-center space-x-2 bg-card p-2 rounded-lg border flex-1">
          <Search className="w-4 h-4 text-muted-foreground ml-2" />
          <Input
            className="border-0 shadow-none focus-visible:ring-0"
            placeholder="Search by name or phone..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <Select value={filter} onValueChange={changeFilter}>
          <SelectTrigger className="w-full sm:w-56" data-testid="select-branch-filter">
            <SelectValue placeholder="All branches" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>Trip status</SelectLabel>
              <SelectItem value="active-trips">Active trips</SelectItem>
              <SelectItem value="completed-trips">Completed trips</SelectItem>
            </SelectGroup>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel>Branch</SelectLabel>
              <SelectItem value="all">All branches</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {branches?.map(b => (
                <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {activeTripFilter || completedTripFilter ? (
        <div className="flex items-center gap-2" data-testid="filter-trip-status">
          <Badge
            variant="outline"
            className="gap-1.5 bg-primary/10 text-primary border-primary/20 py-1.5 pl-2.5 pr-1.5"
          >
            <Navigation className="w-3.5 h-3.5" />
            {activeTripFilter ? "On an active trip" : "Has completed trips"}
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5 rounded-full hover:bg-primary/20"
              data-testid="button-clear-trip-filter"
              onClick={() => changeFilter("all")}
              aria-label="Clear trip filter"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </Badge>
        </div>
      ) : null}

      <div className="rounded-md border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                  <TableCell></TableCell>
                </TableRow>
              ))
            ) : filteredEmployees.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  {activeTripFilter
                    ? "No agents are on an active trip right now."
                    : completedTripFilter
                      ? "No agents have completed trips yet."
                      : "No employees found."}
                </TableCell>
              </TableRow>
            ) : (
              filteredEmployees.map(emp => (
                <TableRow key={emp.id} className="group cursor-pointer hover:bg-muted/50 transition-colors">
                  <TableCell className="font-medium">{emp.name}</TableCell>
                  <TableCell>{emp.phone_number}</TableCell>
                  <TableCell>{emp.branch?.name || "Unassigned"}</TableCell>
                  <TableCell>
                    {emp.is_active ? (
                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">Active</Badge>
                    ) : (
                      <Badge variant="outline" className="bg-muted text-muted-foreground">Inactive</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/employees/${emp.id}`}>View Details</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
