'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

const greetings = [
  { text: 'Connecting ...', color: 'text-blue-500' },
  { text: 'Loading Services...', color: 'text-orange-400' },
  { text: 'Syncing Payments...', color: 'text-teal-400' },
  { text: 'System Ready', color: 'text-sky-500' },
];

interface AnimatedTextRollerProps {
  prefix?: string;
  className?: string;
}

const AnimatedTextRoller = ({ prefix = 'EataLyft', className }: AnimatedTextRollerProps) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % greetings.length);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} aria-live="polite" aria-atomic="true">
      <p className="text-xl text-foreground sm:text-2xl">{prefix}</p>
      <div className="h-8 overflow-hidden text-center">
        <div className="transition-transform duration-700 ease-in-out" style={{ transform: `translateY(-${index * 2}rem)` }}>
          {greetings.map((greeting) => (
            <p key={greeting.text} className={cn('flex h-8 items-center justify-start text-xl sm:text-2xl', greeting.color)}>
              {greeting.text}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AnimatedTextRoller;
