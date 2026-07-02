import { useState, useEffect } from "react";
import { useConfiguration, useUpdateConfiguration } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { ShieldCheck } from "lucide-react";

const PRESETS = [
  { value: "0", label: "Every time login" },
  { value: "1", label: "Daily" },
  { value: "7", label: "Every 7 days" },
  { value: "30", label: "Every 30 days" },
] as const;

const PRESET_VALUES = PRESETS.map((p) => p.value);

export default function Config() {
  const { data: config, isLoading } = useConfiguration();
  const updateConfig = useUpdateConfiguration();
  const { toast } = useToast();

  // "preset" holds the selected radio value: one of PRESET_VALUES or "custom".
  const [preset, setPreset] = useState<string>("7");
  const [customDays, setCustomDays] = useState<string>("");

  useEffect(() => {
    if (config) {
      const days = config.consent_interval_days.toString();
      if (PRESET_VALUES.includes(days as (typeof PRESET_VALUES)[number])) {
        setPreset(days);
        setCustomDays("");
      } else {
        setPreset("custom");
        setCustomDays(days);
      }
    }
  }, [config]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = preset === "custom" ? customDays : preset;
    const days = parseInt(raw, 10);
    // Presets (incl. the "0" = every-login sentinel) are always valid; only a
    // custom interval must be a positive number of days.
    if (isNaN(days) || (preset === "custom" && days < 1)) {
      toast({ title: "Invalid value", description: "Enter a custom interval of at least 1 day", variant: "destructive" });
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
        <h2 className="text-2xl font-bold tracking-tight">Platform Configurations</h2>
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
              <Skeleton className="h-32 w-full max-w-xs" />
            ) : (
              <div className="space-y-4">
                <Label>Re-consent Interval</Label>
                <RadioGroup
                  value={preset}
                  onValueChange={setPreset}
                  className="space-y-2"
                  data-testid="radio-consent-interval"
                >
                  {PRESETS.map((p) => (
                    <div key={p.value} className="flex items-center space-x-2">
                      <RadioGroupItem value={p.value} id={`preset-${p.value}`} data-testid={`radio-preset-${p.value}`} />
                      <Label htmlFor={`preset-${p.value}`} className="font-normal cursor-pointer">{p.label}</Label>
                    </div>
                  ))}
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="custom" id="preset-custom" data-testid="radio-preset-custom" />
                    <Label htmlFor="preset-custom" className="font-normal cursor-pointer">Custom</Label>
                  </div>
                </RadioGroup>

                {preset === "custom" && (
                  <div className="space-y-2 max-w-xs pl-6">
                    <Label htmlFor="custom-days">Custom interval (days)</Label>
                    <Input
                      id="custom-days"
                      type="number"
                      min="1"
                      value={customDays}
                      onChange={(e) => setCustomDays(e.target.value)}
                      required
                      data-testid="input-consent-interval"
                    />
                  </div>
                )}

                <p className="text-xs text-muted-foreground">
                  {preset === "0"
                    ? "Agents must re-acknowledge consent every time they log in on their phone before they can start trips."
                    : "Agents will be blocked from starting trips until they re-consent after this period."}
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
