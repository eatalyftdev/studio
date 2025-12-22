
'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { findParcelByTrackingId } from "@/ai/flows/track-parcel-flow";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function TrackOrderPage() {
  const [trackingId, setTrackingId] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  const handleTrackParcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingId.trim()) return;

    setIsSearching(true);
    try {
      // Call the secure backend flow to find the parcel
      const result = await findParcelByTrackingId({ trackingId });

      if (result.parcelId) {
        // If found, redirect to the public tracking page with the document ID
        router.push(`/track/${result.parcelId}`);
      } else {
        toast({
          variant: 'destructive',
          title: 'Not Found',
          description: `No parcel found with tracking ID: ${trackingId}`,
        });
      }
    } catch (error) {
        console.error("Error tracking parcel:", error);
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Could not perform search. Please try again later.',
        });
    } finally {
        setIsSearching(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 flex items-center justify-center p-4">
        <Card className="w-full max-w-lg">
          <CardHeader className="text-center">
            <CardTitle className="text-3xl font-bold font-headline">Track Your Shipment</CardTitle>
            <CardDescription className="pt-2">Enter your tracking ID below to see the real-time status of your parcel.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleTrackParcel} className="mt-2 w-full">
              <div className="group relative">
                <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" />
                <Input
                  className="h-14 w-full rounded-full border-2 border-border bg-secondary pl-12 pr-32 font-mono text-sm uppercase tracking-widest shadow-lg backdrop-blur-md transition-colors focus:border-primary/50"
                  placeholder="Enter Tracking ID..."
                  value={trackingId}
                  onChange={(e) => setTrackingId(e.target.value)}
                  disabled={isSearching}
                />
                <div className="absolute inset-y-0 right-2 flex items-center">
                  <Button
                    type="submit"
                    className="rounded-full shadow-md h-10 px-6"
                    disabled={isSearching || !trackingId.trim()}
                  >
                    {isSearching ? "Searching..." : "Track"}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      </main>
      <Footer />
    </div>
  );
}
