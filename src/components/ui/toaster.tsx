"use client"

import { useToast } from "@/hooks/use-toast"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
} from "lucide-react"
import { cn } from "@/lib/utils"

type Variant = "default" | "destructive" | "success" | "warning"

const VARIANT_CONFIG: Record<Variant, { icon: React.ElementType; iconClass: string; bgClass: string }> = {
  default:     { icon: Info,          iconClass: "text-primary",    bgClass: "bg-primary/10" },
  destructive: { icon: XCircle,       iconClass: "text-red-500",    bgClass: "bg-red-500/10" },
  success:     { icon: CheckCircle2,  iconClass: "text-green-500",  bgClass: "bg-green-500/10" },
  warning:     { icon: AlertTriangle, iconClass: "text-amber-500",  bgClass: "bg-amber-500/10" },
}

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider>
      {toasts.map(({ id, title, description, action, variant, ...props }) => {
        const v = (variant ?? "default") as Variant
        const cfg = VARIANT_CONFIG[v] ?? VARIANT_CONFIG.default
        const Icon = cfg.icon

        return (
          <Toast key={id} variant={variant} {...props}>
            {/* Icon badge */}
            <div className={cn(
              "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl",
              cfg.bgClass
            )}>
              <Icon className={cn("size-4", cfg.iconClass)} />
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription>{description}</ToastDescription>}
              {action}
            </div>

            <ToastClose />
          </Toast>
        )
      })}
      <ToastViewport />
    </ToastProvider>
  )
}
