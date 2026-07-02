import { useState } from "react";
import { useLocation } from "wouter";
import { createAdmin } from "@/api/auth.api";
import { ApiError } from "@/api/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UserPlus, KeyRound, Copy, Check, Users } from "lucide-react";
import { useAdminCount } from "@/hooks/queries";

// Provision an additional administrator. Reachable only from inside the
// authenticated admin area; the backend enforces that the caller is an
// existing admin. Public self-signup stays bootstrap-only.
export default function CreateAdmin() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  // After a successful create with a generated password, show it once so the
  // creating admin can share it with the new admin.
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { data: adminCount, refetch: refetchAdminCount } = useAdminCount();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    setIsLoading(true);
    try {
      const admin = await createAdmin({ full_name: fullName, email });
      refetchAdminCount();
      if (admin.temporary_password) {
        setCreated({ email: admin.email, password: admin.temporary_password });
      } else {
        toast({
          title: "Admin created",
          description: `${admin.email} can now sign in.`,
        });
        setLocation("/dashboard");
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 409) {
        setError("An admin with this email already exists.");
      } else {
        toast({
          title: "Failed to create admin",
          description: err?.message || "An unexpected error occurred.",
          variant: "destructive",
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Couldn't copy", description: "Copy the password manually.", variant: "destructive" });
    }
  };

  if (created) {
    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Administrators</h2>
            <p className="text-muted-foreground">
              Provision a new administrator account for the operations console.
            </p>
          </div>
          {adminCount && (
            <div
              className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm shrink-0"
              data-testid="badge-admin-count"
            >
              <Users className="w-4 h-4 text-primary" />
              <span className="font-semibold">{adminCount.count}</span>
              <span className="text-muted-foreground">
                {adminCount.count === 1 ? "admin" : "admins"}
              </span>
            </div>
          )}
        </div>

        <Card>
          <CardHeader>
            <div className="w-10 h-10 bg-primary/10 text-primary rounded-lg flex items-center justify-center mb-2">
              <KeyRound className="w-5 h-5" />
            </div>
            <CardTitle>Admin created</CardTitle>
            <CardDescription>
              Share this temporary password with <strong>{created.email}</strong>. It won't
              be shown again — they can change it after signing in.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Label>Temporary password</Label>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={created.password}
                className="font-mono"
                data-testid="text-temp-password"
                onFocus={(e) => e.currentTarget.select()}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleCopy}
                aria-label="Copy password"
                data-testid="button-copy-password"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </Button>
            </div>
          </CardContent>
          <CardFooter className="border-t pt-4 gap-2">
            <Button onClick={() => setLocation("/dashboard")} data-testid="button-done">
              Done
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setCreated(null);
                setFullName("");
                setEmail("");
              }}
              data-testid="button-create-another"
            >
              Create another
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-2xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Administrators</h2>
          <p className="text-muted-foreground">
            Provision a new administrator account for the operations console.
          </p>
        </div>
        {adminCount && (
          <div
            className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm shrink-0"
            data-testid="badge-admin-count"
          >
            <Users className="w-4 h-4 text-primary" />
            <span className="font-semibold">{adminCount.count}</span>
            <span className="text-muted-foreground">
              {adminCount.count === 1 ? "admin" : "admins"}
            </span>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <div className="w-10 h-10 bg-primary/10 text-primary rounded-lg flex items-center justify-center mb-2">
            <UserPlus className="w-5 h-5" />
          </div>
          <CardTitle>Create Admin</CardTitle>
          <CardDescription>
            A temporary password will be generated for the new admin to sign in with.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <div
                className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
                data-testid="error-create-admin"
              >
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="fullName">Full Name</Label>
              <Input
                id="fullName"
                type="text"
                placeholder="Jane Doe"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                data-testid="input-fullname"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                data-testid="input-email"
              />
            </div>
          </CardContent>
          <CardFooter className="border-t pt-4">
            <Button
              type="submit"
              disabled={isLoading}
              data-testid="button-create-admin"
            >
              {isLoading ? "Creating..." : "Create Admin"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
