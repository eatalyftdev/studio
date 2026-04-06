"use client";

import { useEffect, useState } from "react";
import { breakpoints } from "@/styles/responsive";

interface ResponsiveState {
  width: number;
  height: number;
  isXs: boolean;
  isSm: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isLargeDesktop: boolean;
  isXxl: boolean;
  isTouchDevice: boolean;
}

const getState = (width: number, height: number): ResponsiveState => ({
  width,
  height,
  isXs:           width < breakpoints.sm,
  isSm:           width >= breakpoints.sm && width < breakpoints.md,
  isMobile:       width < breakpoints.md,
  isTablet:       width >= breakpoints.md && width < breakpoints.lg,
  isDesktop:      width >= breakpoints.lg,
  isLargeDesktop: width >= breakpoints.xl,
  isXxl:          width >= breakpoints.xxl,
  isTouchDevice:  typeof window !== "undefined"
    ? window.matchMedia("(pointer: coarse)").matches
    : false,
});

const SSR_DEFAULT: ResponsiveState = {
  width: 0,
  height: 0,
  isXs: false,
  isSm: false,
  isMobile: false,
  isTablet: false,
  isDesktop: true,
  isLargeDesktop: false,
  isXxl: false,
  isTouchDevice: false,
};

export function useResponsive(): ResponsiveState {
  const [state, setState] = useState<ResponsiveState>(SSR_DEFAULT);

  useEffect(() => {
    const update = () =>
      setState(getState(window.innerWidth, window.innerHeight));

    update();

    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);

  return state;
}
