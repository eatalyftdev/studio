'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useReducedMotion } from 'framer-motion';

export function HeroDualPhoneMockup() {
  const reduced = useReducedMotion();
  const [entered, setEntered] = useState(false);

  // Slide-in entrance triggered once the component mounts.
  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const base =
    'w-full max-w-[340px] sm:max-w-[440px] lg:max-w-[540px] mx-auto h-auto rounded-[30px] overflow-hidden';
  const transition = reduced
    ? ''
    : 'transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]';
  const enter = reduced || entered
    ? 'opacity-100 translate-y-0 lg:translate-x-0'
    : 'opacity-0 translate-y-8 lg:translate-x-10';
  const float = reduced || !entered ? '' : 'animate-float-slow';

  // Light theme phone mockup: white background blends into the light hero surface via multiply.
  const light =
    'mix-blend-multiply dark:hidden';
  // Dark theme phone mockup: black background blends into the dark hero surface via lighten.
  const dark = 'mix-blend-lighten hidden dark:block';

  return (
    <div className="relative mx-auto flex items-center justify-center gap-6 py-4 select-none">
      <Image width={900} height={1100} unoptimized
        src="/images/hero/hero-phones-light.jpg"
        alt=""
        className={[base, light, transition, enter, float].filter(Boolean).join(' ')}
        priority />
      <Image width={900} height={1100} unoptimized
        src="/images/hero/hero-phones-dark.jpg"
        alt=""
        className={[base, dark, transition, enter, float].filter(Boolean).join(' ')}
        priority />
    </div>
  );
}

export default HeroDualPhoneMockup;
