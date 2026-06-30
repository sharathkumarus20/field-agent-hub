import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Map, ShieldAlert } from "lucide-react";

// Self-signup is intentionally disabled on the backend — admin accounts are
// provisioned directly. Rather than offer a guaranteed-failing form, this page
// explains the policy and points users to sign in.
export default function Signup() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-sm shadow-lg border-muted">
        <CardHeader className="space-y-3 pb-6">
          <div className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center mb-2">
            <Map className="w-6 h-6" />
          </div>
          <CardTitle className="text-2xl font-bold">Account creation is managed</CardTitle>
          <CardDescription>Admin accounts are provisioned by your organization.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-4">
            <ShieldAlert className="w-5 h-5 text-muted-foreground mt-0.5 shrink-0" />
            <p className="text-sm text-muted-foreground">
              Self-signup is disabled for this platform. Please contact your
              administrator to have an account created, then sign in.
            </p>
          </div>
        </CardContent>
        <CardFooter className="flex flex-col space-y-4 pt-2">
          <Button asChild className="w-full" data-testid="button-go-login">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
