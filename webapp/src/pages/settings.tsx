import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldCheck, MapPin } from "lucide-react";

const POLICIES = [
  {
    id: "dpdp",
    icon: ShieldCheck,
    title: "Data processing (DPDP)",
    summary: "Mandatory — field agents must accept this to use the app.",
    body:
      "I consent to my personal data and trip information being processed under the Digital Personal Data Protection Act for field-service operations.",
    testId: "policy-dpdp",
  },
  {
    id: "sim",
    icon: MapPin,
    title: "Location & SIM tracking",
    summary: "Mandatory — required to record trip movement.",
    body:
      "Allow my location to be tracked during active trips — including in the background and while my screen is locked, and via network/SIM-based location as a fallback when GPS is unavailable.",
    testId: "policy-sim",
  },
] as const;

export default function Settings() {
  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Settings</h2>
        <p className="text-muted-foreground">
          The consent policies field agents must acknowledge in the mobile app.
        </p>
      </div>

      {POLICIES.map((policy) => {
        const Icon = policy.icon;
        return (
          <Card key={policy.id} data-testid={policy.testId}>
            <CardHeader>
              <div className="w-10 h-10 bg-primary/10 text-primary rounded-lg flex items-center justify-center mb-2">
                <Icon className="w-5 h-5" />
              </div>
              <CardTitle>{policy.title}</CardTitle>
              <CardDescription>{policy.summary}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-foreground">{policy.body}</p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
