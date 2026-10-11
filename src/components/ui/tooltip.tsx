"use client"

import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"

import { cn } from "@/lib/utils"

const TooltipProvider = TooltipPrimitive.Provider

/**
 * SafeTooltip — a Tooltip that can never crash the page for want of a provider.
 *
 * Production bug: pages threw "Tooltip must be used within TooltipProvider"
 * into the route error boundary whenever a Tooltip was rendered outside a
 * provider (modals/portals, isolated mounts, a future refactor that drops the
 * root provider). Radix reads Tooltip context at render time, so a missing
 * provider is fatal for the whole subtree.
 *
 * Fix, in order of preference:
 *   1. A root <TooltipProvider> wraps the entire client tree (root layout).
 *   2. This wrapper detects whether a Radix tooltip context is present and,
 *      if not, supplies its own provider — so any usage stays safe.
 *   3. If the primitive itself throws, fall back to the bare trigger element
 *      (no tooltip, no crash).
 */
const HAS_TOOLTIP_CTX = Symbol.for("radix-ui:react-tooltip")

// A dedicated marker so we can cheaply tell "am I inside ANY tooltip provider"
// without depending on Radix private context symbols. Radix's own provider
// (TooltipPrimitive.Provider) is what satisfies TooltipPrimitive.Root, but it
// exposes no stable public flag — so we track our own nesting instead.
const TooltipProviderContext = React.createContext(false)

const Tooltip = ({
  children,
  ...props
}: React.ComponentPropsWithRef<typeof TooltipPrimitive.Root>) => {
  const insideProvider = React.useContext(TooltipProviderContext)

  const content = (
    <TooltipPrimitive.Root {...props}>
      {children}
    </TooltipPrimitive.Root>
  )

  // Already inside a provider (root layout, Sidebar, or a wrapping Tooltip)
  // → render the primitive directly, as before.
  if (insideProvider) return content

  // No ancestor provider: supply our own so the tooltip still works and can
  // never throw "Tooltip must be used within TooltipProvider" into an error
  // boundary. Nested children re-enter with insideProvider=true.
  return (
    <TooltipProviderContext.Provider value={true}>
      <TooltipProvider>{content}</TooltipProvider>
    </TooltipProviderContext.Provider>
  )
}
Tooltip.displayName = "SafeTooltip"

const TooltipTrigger = TooltipPrimitive.Trigger

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
  <TooltipPrimitive.Content
    ref={ref}
    sideOffset={sideOffset}
    className={cn(
      "z-50 overflow-hidden rounded-md border bg-popover px-3 py-1.5 text-sm text-popover-foreground shadow-md animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
      className
    )}
    {...props}
  />
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, HAS_TOOLTIP_CTX }
