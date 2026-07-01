import { useEffect, useState } from "react";
import { useParams, Link } from "wouter";
import { useEmployee, useTrips, useBranches, useUpdateEmployee } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, User, Phone, MapPin, Clock, Pencil } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

export default function EmployeeDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: employee, isLoading: empLoading } = useEmployee(id);
  const { data: trips, isLoading: tripsLoading } = useTrips({ employee_id: id });
  const { data: branches } = useBranches();
  const updateEmployee = useUpdateEmployee();
  const { toast } = useToast();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone_number: "", branch_id: "" });

  useEffect(() => {
    if (employee && isEditOpen) {
      setForm({
        name: employee.name,
        phone_number: employee.phone_number.replace(/\D/g, "").slice(-10),
        branch_id: employee.branch_id,
      });
    }
  }, [employee, isEditOpen]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    if (form.phone_number.length !== 10) {
      toast({
        title: "Enter a valid 10-digit phone number",
        description: "Indian mobile numbers have exactly 10 digits after +91.",
        variant: "destructive",
      });
      return;
    }
    try {
      await updateEmployee.mutateAsync({
        id,
        input: {
          name: form.name,
          phone_number: `+91${form.phone_number}`,
          branch_id: form.branch_id,
        },
      });
      setIsEditOpen(false);
      toast({ title: "Employee updated successfully" });
    } catch (error: any) {
      toast({
        title: "Failed to update employee",
        description: error.message,
        variant: "destructive",
      });
    }
  };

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
        <div className="flex-1">
          <h2 className="text-2xl font-bold tracking-tight">{employee.name}</h2>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant={employee.is_active ? "default" : "secondary"}>
              {employee.is_active ? "Active Profile" : "Inactive Profile"}
            </Badge>
            <span className="text-sm text-muted-foreground">ID: {employee.id.slice(0, 8)}</span>
          </div>
        </div>
        <Button variant="outline" onClick={() => setIsEditOpen(true)} data-testid="button-edit-employee">
          <Pencil className="w-4 h-4 mr-2" /> Edit
        </Button>
      </div>

      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Employee</DialogTitle>
            <DialogDescription>
              Update this field agent's name, phone number, or branch.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Full Name</Label>
              <Input
                id="edit-name"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                required
                data-testid="input-edit-name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-phone">Phone Number</Label>
              <div className="flex">
                <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-input bg-muted text-sm text-muted-foreground select-none">
                  +91
                </span>
                <Input
                  id="edit-phone"
                  type="tel"
                  inputMode="numeric"
                  value={form.phone_number}
                  onChange={e => setForm({ ...form, phone_number: e.target.value.replace(/\D/g, "").slice(-10) })}
                  placeholder="98xxxxxxxx"
                  maxLength={10}
                  className="rounded-l-none"
                  required
                  data-testid="input-edit-phone"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-branch">Branch</Label>
              <Select
                value={form.branch_id}
                onValueChange={v => setForm({ ...form, branch_id: v })}
              >
                <SelectTrigger data-testid="select-edit-branch">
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
              <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateEmployee.isPending} data-testid="button-save-employee">
                {updateEmployee.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
