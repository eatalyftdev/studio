'use client';

import { Car } from 'lucide-react';
import { useEffect, useState } from 'react';

export default function LoadingSpinner() {
  const [percentage, setPercentage] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setPercentage((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          return 100;
        }
        return prev + 1;
      });
    }, 40); // Adjust speed of loading here

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background">
      <div className="flex flex-col items-center space-y-4">
        <h1 className="text-5xl font-headline font-bold text-primary">EataLyft</h1>
        <Car className="h-16 w-16 text-primary animate-pulse" style={{ animationDuration: '1.5s', opacity: (0.5 + Math.sin(Date.now() / 300) * 0.5) }} />
        <p className="mt-4 text-lg font-mono text-muted-foreground">
          {percentage}%
        </p>
      </div>
    </div>
  );
}
