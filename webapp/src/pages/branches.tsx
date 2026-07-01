import { useState } from "react";
import { useBranches, useCreateBranch, useDashboardSummary } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Building2, Plus, Users, Navigation, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

export default function Branches() {
  const { data: branches, isLoading: branchesLoading } = useBranches();
  const { data: summary } = useDashboardSummary();
  const createBranch = useCreateBranch();
  const { toast } = useToast();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [branchName, setBranchName] = useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createBranch.mutateAsync({ name: branchName });
      setIsCreateOpen(false);
      setBranchName("");
      toast({ title: "Branch created successfully" });
    } catch (error: any) {
      toast({ 
        title: "Failed to create branch", 
        description: error.message,
        variant: "destructive" 
      });
    }
  };

  const getBranchStats = (id: string) => {
    return summary?.branches.find(b => b.branch_id === id);
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Branches</h2>
          <p className="text-muted-foreground">Manage regional hubs and operations centers.</p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-create-branch">
              <Plus className="w-4 h-4 mr-2" /> Add Branch
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Branch</DialogTitle>
              <DialogDescription>
                Create a new regional branch. You can assign employees to this branch later.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Branch Name</Label>
                <Input 
                  id="name" 
                  value={branchName} 
                  onChange={e => setBranchName(e.target.value)} 
                  placeholder="e.g. Downtown SF" 
                  required 
                  data-testid="input-branch-name"
                />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={createBranch.isPending} data-testid="button-submit-branch">
                  {createBranch.isPending ? "Creating..." : "Create Branch"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {branchesLoading ? (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-32 w-full" />)
        ) : branches?.length === 0 ? (
          <div className="col-span-full py-12 text-center text-muted-foreground">
            No branches configured.
          </div>
        ) : (
          branches?.map(branch => {
            const stats = getBranchStats(branch.id);
            return (
              <Link key={branch.id} href={`/branches/${branch.id}`} data-testid={`link-branch-${branch.id}`}>
                <Card className="cursor-pointer hover:border-primary/50 hover:shadow-sm transition-all">
                <CardHeader className="flex flex-row items-center gap-4 space-y-0 pb-2">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <CardTitle className="text-lg flex-1">{branch.name}</CardTitle>
                  <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <div className="space-y-1">
                      <div className="text-sm text-muted-foreground flex items-center gap-1">
                        <Users className="w-3 h-3" /> Agents
                      </div>
                      <div className="font-medium">{stats?.employee_count || 0}</div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm text-muted-foreground flex items-center gap-1">
                        <Navigation className="w-3 h-3" /> Active Trips
                      </div>
                      <div className="font-medium">{stats?.active_trips || 0}</div>
                    </div>
                  </div>
                </CardContent>
                </Card>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
