import { Car } from "lucide-react";

export default function LoadingSpinner() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background">
      <div className="flex items-center space-x-4">
        <Car className="h-16 w-16 animate-pulse text-primary" />
        <h1 className="text-4xl font-headline font-bold text-primary">Eatalyft Horizon</h1>
      </div>
      <p className="mt-4 text-lg font-body text-muted-foreground">
        Initializing Ecosystem...
      </p>
    </div>
  );
}
