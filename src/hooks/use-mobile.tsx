
"use client"

import * as React from "react"
import { safeMediaQueryListener } from "@/lib/safe-event"

const MOBILE_BREAKPOINT = 768

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined)

  React.useEffect(() => {
    // `window.matchMedia` can be absent (very old browsers, some embedded
    // webviews) and Safari < 14 has no MediaQueryList.addEventListener at all.
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return

    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    }

    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    return safeMediaQueryListener(mql, onChange)
  }, [])

  return !!isMobile
}
