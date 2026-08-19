'use client';

import { useEffect, useState } from 'react';
import { CircleAlertIcon, XIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { playAlertFeedback } from '@/lib/sound';

export interface AlertItem {
  id: number | string;
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
  type?: 'success' | 'error';
}

interface AlertGradientDemoProps {
  alerts?: AlertItem[];
  feedback?: boolean;
}

const ALERT_STYLES = {
  success: {
    bgGradient: 'from-teal-400/10',
    iconBg: 'bg-teal-400/20',
    iconColor: 'text-teal-400',
    btnBg: 'bg-teal-400 hover:bg-teal-400/85',
    closeHover: 'hover:bg-teal-400/20',
  },
  error: {
    bgGradient: 'from-red-500/10',
    iconBg: 'bg-red-500/20',
    iconColor: 'text-red-500',
    btnBg: 'bg-red-500 hover:bg-red-500/85',
    closeHover: 'hover:bg-red-500/20',
  },
} as const;

const transition = { type: 'spring', stiffness: 300, damping: 30 } as const;

export default function AlertGradientDemo({ alerts = [], feedback = true }: AlertGradientDemoProps) {
  const [expandedId, setExpandedId] = useState<AlertItem['id'] | null>(alerts[0]?.id ?? null);
  const [closedIds, setClosedIds] = useState<AlertItem['id'][]>([]);

  useEffect(() => {
    if (!feedback || alerts.length === 0) return;
    playAlertFeedback(alerts.some((alert) => alert.type === 'error') ? 'error' : 'success');
  }, [alerts, feedback]);

  const visibleAlerts = alerts.filter((alert) => !closedIds.includes(alert.id));
  if (visibleAlerts.length === 0) return null;

  return (
    <div className="flex w-full max-w-2xl flex-col gap-2" role="status" aria-live="polite">
      {visibleAlerts.map((alert) => {
        const isExpanded = expandedId === alert.id;
        const styles = ALERT_STYLES[alert.type ?? 'success'];
        const close = () => {
          setExpandedId((current) => (current === alert.id ? null : current));
          setClosedIds((current) => [...current, alert.id]);
        };

        return (
          <motion.div
            key={alert.id}
            layout
            transition={transition}
            onClick={() => setExpandedId((current) => (current === alert.id ? null : alert.id))}
            className={`flex cursor-pointer select-none justify-between gap-2 rounded-lg border-none bg-gradient-to-b ${styles.bgGradient} to-transparent to-80% p-3 shadow-xs transition-colors duration-300 ${isExpanded ? 'items-start' : 'items-center'}`}
          >
            <motion.div layout className={`shrink-0 rounded-full p-2 shadow-sm ${styles.iconBg}`}>
              <CircleAlertIcon size={16} className={styles.iconColor} />
            </motion.div>
            <motion.div layout transition={transition} className={`flex min-w-0 flex-1 gap-2 ${isExpanded ? 'flex-col items-start' : 'flex-row items-center justify-between overflow-hidden'}`}>
              <motion.div layout transition={transition} className={`flex min-w-0 gap-2 ${isExpanded ? 'flex-col items-start gap-0.5' : 'flex-row items-center'}`}>
                <motion.div layout="position" transition={transition}>
                  <AlertTitle className={isExpanded ? '' : 'mb-0 shrink-0'}>{alert.title}</AlertTitle>
                </motion.div>
                <motion.div layout="position" transition={transition} className="min-w-0">
                  <AlertDescription className="text-accent-foreground/60">
                    {isExpanded ? alert.description : alert.description.length > 25 ? `${alert.description.slice(0, 25)}...` : alert.description}
                  </AlertDescription>
                </motion.div>
              </motion.div>
              {alert.actionText && (
                <motion.div layout transition={transition} onClick={(event) => event.stopPropagation()}>
                  <Button className={`w-fit shrink-0 cursor-pointer text-xs text-white ${styles.btnBg}`} onClick={alert.onAction}>{alert.actionText}</Button>
                </motion.div>
              )}
            </motion.div>
            <AnimatePresence mode="wait">
              {isExpanded && (
                <motion.button
                  type="button"
                  layout
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.15 }}
                  className={`shrink-0 cursor-pointer rounded-full p-1 ${styles.closeHover}`}
                  onClick={(event) => { event.stopPropagation(); close(); }}
                  aria-label="Close alert"
                >
                  <XIcon className="size-4 text-accent-foreground/75" />
                </motion.button>
              )}
            </AnimatePresence>
          </motion.div>
        );
      })}
    </div>
  );
}
