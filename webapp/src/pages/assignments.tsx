import { useRef, useState } from "react";
import {
  useAssignments,
  useAssignAssignment,
  useBranches,
  useCancelAssignment,
  useEmployees,
  useUploadAssignments,
} from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Upload, ClipboardList, MapPin, X, Download } from "lucide-react";
import { downloadAssignmentTemplate } from "@/api/assignments.api";
import { useToast } from "@/hooks/use-toast";
import type { Assignment, AssignmentStatus, AssignmentUploadResult } from "@/types";

const STATUS_STYLES: Record<AssignmentStatus, string> = {
  PENDING: "bg-amber-500/10 text-amber-600 border-amber-500/20",
  ASSIGNED: "bg-blue-500/10 text-blue-600 border-blue-500/20",
  STARTED: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  COMPLETED: "bg-slate-500/10 text-slate-600 border-slate-500/20",
  CANCELLED: "bg-muted text-muted-foreground",
};

export default function Assignments() {
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const filters = branchFilter === "all" ? {} : { branch_id: branchFilter };

  const { data: assignments, isLoading } = useAssignments(filters);
  const { data: branches } = useBranches();
  const { data: employees } = useEmployees();
  const uploadAssignments = useUploadAssignments();
  const assignAssignment = useAssignAssignment();
  const cancelAssignment = useCancelAssignment();
  const { toast } = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadResult, setUploadResult] = useState<AssignmentUploadResult | null>(
    null,
  );
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      await downloadAssignmentTemplate();
    } catch (error: any) {
      toast({
        title: "Download failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset so selecting the same file again still fires onChange.
    e.target.value = "";
    if (!file) return;
    try {
      const result = await uploadAssignments.mutateAsync(file);
      setUploadResult(result);
      toast({
        title: "Upload complete",
        description: `${result.created} created — ${result.assigned} auto-assigned, ${result.pending} in branch pool.`,
      });
    } catch (error: any) {
      toast({
        title: "Upload failed",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleAssign = async (assignment: Assignment, employeeId: string) => {
    try {
      await assignAssignment.mutateAsync({ id: assignment.id, employeeId });
      toast({ title: "Trip assigned" });
    } catch (error: any) {
      toast({
        title: "Failed to assign",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleCancel = async (assignment: Assignment) => {
    try {
      await cancelAssignment.mutateAsync(assignment.id);
      toast({ title: "Assignment cancelled" });
    } catch (error: any) {
      toast({
        title: "Failed to cancel",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  // Agents eligible for a given assignment: same branch only (cross-branch is
  // blocked server-side; we mirror that in the picker).
  const branchEmployees = (branchId: string) =>
    (employees ?? []).filter((e) => e.branch_id === branchId && e.is_active);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Trip Assignments</h2>
          <p className="text-muted-foreground">
            Upload trips from Excel and assign them to agents by branch.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={handleFileSelected}
            data-testid="input-upload-file"
          />
          <Button
            variant="outline"
            onClick={handleDownloadTemplate}
            disabled={downloadingTemplate}
            data-testid="button-download-template"
          >
            <Download className="w-4 h-4 mr-2" />
            {downloadingTemplate ? "Preparing..." : "Download Template"}
          </Button>
          <Button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadAssignments.isPending}
            data-testid="button-upload-trips"
          >
            <Upload className="w-4 h-4 mr-2" />
            {uploadAssignments.isPending ? "Uploading..." : "Upload Trips"}
          </Button>
        </div>
      </div>

      <Card className="bg-muted/30">
        <CardContent className="py-4 text-sm text-muted-foreground">
          Excel columns:{" "}
          <span className="font-medium text-foreground">Branch Name</span>,{" "}
          <span className="font-medium text-foreground">Agent Name</span>,{" "}
          <span className="font-medium text-foreground">
            Destination Location
          </span>
          , <span className="font-medium text-foreground">Customer Name</span>.
          Rows with a valid agent (in that branch) are auto-assigned; rows with a
          blank or invalid agent land in the branch pool for manual assignment.
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Select value={branchFilter} onValueChange={setBranchFilter}>
          <SelectTrigger className="w-full sm:w-56" data-testid="select-branch-filter">
            <SelectValue placeholder="All branches" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All branches</SelectItem>
            {branches?.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-md border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Destination</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <Skeleton className="h-5 w-40" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-24" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-24" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-28" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-16" />
                  </TableCell>
                  <TableCell></TableCell>
                </TableRow>
              ))
            ) : (assignments ?? []).length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center py-12 text-muted-foreground"
                >
                  <ClipboardList className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  No assignments yet. Upload an Excel file to get started.
                </TableCell>
              </TableRow>
            ) : (
              assignments?.map((a) => {
                const pickable =
                  a.status === "PENDING" || a.status === "ASSIGNED";
                return (
                  <TableRow key={a.id} data-testid={`row-assignment-${a.id}`}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        {a.destination_text}
                      </div>
                    </TableCell>
                    <TableCell>{a.customer_name || "—"}</TableCell>
                    <TableCell>{a.branch?.name || "—"}</TableCell>
                    <TableCell>
                      {pickable ? (
                        <Select
                          value={a.employee_id ?? ""}
                          onValueChange={(v) => handleAssign(a, v)}
                        >
                          <SelectTrigger
                            className="w-44"
                            data-testid={`select-agent-${a.id}`}
                          >
                            <SelectValue placeholder="Assign agent…" />
                          </SelectTrigger>
                          <SelectContent>
                            {branchEmployees(a.branch_id).length === 0 ? (
                              <div className="px-2 py-1.5 text-sm text-muted-foreground">
                                No agents in this branch
                              </div>
                            ) : (
                              branchEmployees(a.branch_id).map((e) => (
                                <SelectItem key={e.id} value={e.id}>
                                  {e.name}
                                </SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>
                      ) : (
                        a.employee?.name || "—"
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={STATUS_STYLES[a.status]}
                      >
                        {a.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {pickable ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleCancel(a)}
                          data-testid={`button-cancel-${a.id}`}
                        >
                          <X className="w-4 h-4 mr-1" />
                          Cancel
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={uploadResult !== null && uploadResult.errors.length > 0}
        onOpenChange={(open) => !open && setUploadResult(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload finished with some skipped rows</DialogTitle>
            <DialogDescription>
              {uploadResult?.created} row(s) imported. The following rows were
              skipped:
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 overflow-auto space-y-2">
            {uploadResult?.errors.map((err) => (
              <div
                key={err.row}
                className="text-sm border rounded-md p-2 bg-muted/40"
              >
                <span className="font-medium">Row {err.row}:</span>{" "}
                {err.message}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
