'use client';

import { useEffect, useState } from 'react';
import { Progress } from '@/components/ui/progress';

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
    }, 20); // Speed up loading animation

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background">
      <div className="w-full max-w-xs flex flex-col items-center space-y-4">
        <h1 className="text-5xl font-headline font-bold text-primary">Eatalyft</h1>
        <div className="w-full mt-4">
           <Progress value={percentage} className="h-2 [&>div]:bg-primary" />
        </div>
        <p className="mt-2 text-lg font-mono text-muted-foreground">
          {percentage}%
        </p>
      </div>
    </div>
  );
}
