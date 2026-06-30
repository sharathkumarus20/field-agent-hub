import { useState, useEffect } from "react";
import { useConfiguration, useUpdateConfiguration } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { ShieldCheck } from "lucide-react";

export default function Config() {
  const { data: config, isLoading } = useConfiguration();
  const updateConfig = useUpdateConfiguration();
  const { toast } = useToast();

  const [intervalDays, setIntervalDays] = useState<string>("");

  useEffect(() => {
    if (config) {
      setIntervalDays(config.consent_interval_days.toString());
    }
  }, [config]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const days = parseInt(intervalDays, 10);
    if (isNaN(days) || days < 1) {
      toast({ title: "Invalid value", description: "Must be at least 1 day", variant: "destructive" });
      return;
    }

    try {
      await updateConfig.mutateAsync({ consent_interval_days: days });
      toast({ title: "Configuration saved" });
    } catch (error: any) {
      toast({ title: "Failed to save configuration", description: error.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Platform Settings</h2>
        <p className="text-muted-foreground">Manage global configuration for the field agent app.</p>
      </div>

      <Card>
        <CardHeader>
          <div className="w-10 h-10 bg-primary/10 text-primary rounded-lg flex items-center justify-center mb-2">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <CardTitle>Consent Policy</CardTitle>
          <CardDescription>
            Configure how often field agents must re-acknowledge location tracking consent.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSave}>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-10 w-full max-w-xs" />
            ) : (
              <div className="space-y-3 max-w-xs">
                <Label htmlFor="interval">Re-consent Interval (Days)</Label>
                <Input 
                  id="interval" 
                  type="number" 
                  min="1" 
                  value={intervalDays}
                  onChange={e => setIntervalDays(e.target.value)}
                  required
                  data-testid="input-consent-interval"
                />
                <p className="text-xs text-muted-foreground">
                  Agents will be blocked from starting trips until they re-consent after this period.
                </p>
              </div>
            )}
          </CardContent>
          <CardFooter className="border-t pt-4">
            <Button type="submit" disabled={updateConfig.isPending || isLoading} data-testid="button-save-config">
              {updateConfig.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
