import { useState, useEffect } from "react";
import { useParams, Link } from "wouter";
import { useTrip, useTripRoute } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { ArrowLeft, Play, Pause, Route as RouteIcon, MapPin, Clock, Gauge, Navigation } from "lucide-react";
import { MapView, type LatLng, type MapMarker, type MapPolyline } from "@/lib/map";
import { format } from "date-fns";

export default function TripDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: trip, isLoading: tripLoading } = useTrip(id);
  
  const isTripActive = trip?.status === "ACTIVE";
  const { data: routeData, isLoading: routeLoading } = useTripRoute(id, { 
    refetchInterval: isTripActive ? 5000 : false 
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackIndex, setPlaybackIndex] = useState(0);

  useEffect(() => {
    let timer: number;
    if (isPlaying && routeData && routeData.points.length > 0) {
      timer = window.setInterval(() => {
        setPlaybackIndex(prev => {
          if (prev >= routeData.points.length - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, 500); // 500ms per point
    }
    return () => clearInterval(timer);
  }, [isPlaying, routeData]);

  if (tripLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  if (!trip) return <div>Trip not found.</div>;

  const points = routeData?.points || [];
  const segments = routeData?.segments || [];
  
  const currentHighlight = points.length > 0 && playbackIndex < points.length
    ? { lat: points[playbackIndex].lat, lng: points[playbackIndex].lng }
    : null;

  const plannedRoute = routeData?.planned_route ?? [];
  const polylines: MapPolyline[] = [];
  // Draw the planned start→destination road route first (underneath) so the
  // intended route is always visible — even for trips with sparse or no GPS
  // coverage. Tracked/untracked segments render on top when present.
  if (plannedRoute.length >= 2) {
    polylines.push({
      path: plannedRoute.map(p => ({ lat: p.lat, lng: p.lng })),
      variant: "planned",
    });
  }
  polylines.push(
    ...segments.map(seg => ({
      path: [
        { lat: seg.start.lat, lng: seg.start.lng },
        { lat: seg.end.lat, lng: seg.end.lng },
      ],
      variant: seg.type as "tracked" | "untracked",
    })),
  );

  const markers: MapMarker[] = [];
  if (trip.start_lat != null && trip.start_lng != null) {
    markers.push({ position: { lat: trip.start_lat, lng: trip.start_lng }, kind: "start", label: "Start" });
  }
  if (trip.destination_lat != null && trip.destination_lng != null) {
    markers.push({ position: { lat: trip.destination_lat, lng: trip.destination_lng }, kind: "destination", label: "Destination" });
  }
  if (isTripActive && points.length > 0 && !isPlaying) {
    const last = points[points.length - 1];
    markers.push({ position: { lat: last.lat, lng: last.lng }, kind: "current", label: "Current" });
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 h-[calc(100vh-8rem)] flex flex-col">
      <div className="flex items-center gap-4 shrink-0">
        <Button variant="ghost" size="icon" asChild className="rounded-full">
          <Link href={trip.employee_id ? `/employees/${trip.employee_id}` : "/dashboard"}>
            <ArrowLeft className="w-5 h-5" />
          </Link>
        </Button>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Trip to {trip.destination_text}</h2>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant="outline" className={
              trip.status === "ACTIVE" ? "border-emerald-500/50 text-emerald-600 bg-emerald-500/10" : 
              trip.status === "COMPLETED" ? "border-primary/50 text-primary bg-primary/10" :
              "border-muted-foreground/30 text-muted-foreground"
            }>
              {trip.status}
            </Badge>
            <span className="text-sm text-muted-foreground">
              Agent: {trip.employee?.name || "Unknown"}
            </span>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-4 gap-6 flex-1 min-h-0">
        <Card className="md:col-span-3 flex flex-col min-h-0">
          <CardHeader className="shrink-0 pb-3">
            <div className="flex justify-between items-center">
              <CardTitle>Route Map</CardTitle>
              {points.length > 0 && (
                <div className="flex items-center gap-4 w-64">
                  <Button 
                    variant="outline" 
                    size="icon" 
                    onClick={() => {
                      if (playbackIndex >= points.length - 1) setPlaybackIndex(0);
                      setIsPlaying(!isPlaying);
                    }}
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </Button>
                  <Slider 
                    value={[playbackIndex]} 
                    max={points.length > 0 ? points.length - 1 : 0} 
                    step={1}
                    onValueChange={(val) => {
                      setPlaybackIndex(val[0]);
                      setIsPlaying(false);
                    }}
                    className="flex-1"
                  />
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex-1 p-0 overflow-hidden relative border-t">
            {routeLoading ? (
              <div className="w-full h-full flex items-center justify-center bg-muted/20">
                <Skeleton className="w-full h-full" />
              </div>
            ) : (
              <MapView 
                className="w-full h-full absolute inset-0"
                polylines={polylines}
                markers={markers}
                highlight={currentHighlight}
              />
            )}
          </CardContent>
        </Card>

        <div className="space-y-6 overflow-y-auto pr-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Metrics</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground flex items-center gap-2">
                  <RouteIcon className="w-4 h-4" /> Total Distance
                </div>
                <div className="text-xl font-bold">
                  {routeData?.planned_distance_km != null
                    ? `${routeData.planned_distance_km.toFixed(2)} km`
                    : "—"}
                </div>
                <p className="text-xs text-muted-foreground">Route distance from start to destination</p>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground flex items-center gap-2">
                  <Navigation className="w-4 h-4" /> Actual Distance Travelled
                </div>
                <div className="text-lg font-medium">{routeData?.total_distance_km.toFixed(2) || "0.00"} km</div>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground flex items-center gap-2">
                  <Gauge className="w-4 h-4" /> Tracked
                </div>
                <div className="text-lg font-medium text-primary">{routeData?.tracked_distance_km.toFixed(2) || "0.00"} km</div>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground flex items-center gap-2 text-destructive">
                  <MapPin className="w-4 h-4" /> Untracked
                </div>
                <div className="text-lg font-medium">{routeData?.untracked_distance_km.toFixed(2) || "0.00"} km</div>
                {routeData && routeData.untracked_segment_count > 0 && (
                  <p className="text-xs text-destructive">{routeData.untracked_segment_count} gaps in coverage</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Timeline</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground flex items-center gap-2">
                  <Clock className="w-4 h-4" /> Started
                </div>
                <div className="text-sm font-medium">
                  {trip.started_at ? format(new Date(trip.started_at), "MMM d, yyyy h:mm a") : "Not started"}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground flex items-center gap-2">
                  <MapPin className="w-4 h-4" /> Ended
                </div>
                <div className="text-sm font-medium">
                  {trip.ended_at ? format(new Date(trip.ended_at), "MMM d, yyyy h:mm a") : "-"}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
