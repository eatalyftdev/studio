'use client';

import * as React from 'react';
import { Command } from 'cmdk';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from '@/lib/i18n';

export interface CommandItemDef {
  id: string;
  label: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  shortcut?: string;
  onSelect?: () => void;
}

interface CommandGroupDef {
  heading: string;
  items: CommandItemDef[];
}

interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: CommandGroupDef[];
}

export function CommandMenu({ open, onOpenChange, groups }: CommandMenuProps) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[16vh]"
          role="dialog"
          aria-modal="true"
          aria-label={t('shell_palette_ph')}
        >
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => onOpenChange(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          />
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="relative w-full max-w-lg"
          >
            <Command
              loop
              className="overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-pop"
            >
              <Command.Input
                placeholder={t('shell_palette_ph')}
                autoFocus
                className="flex h-14 w-full items-center gap-2 border-b border-border/70 bg-transparent px-4 text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
              <Command.List className="max-h-80 overflow-y-auto p-2 [&_[cmdk-list-sizer]]:space-y-1">
                <Command.Empty className="py-6 text-center text-sm text-muted-foreground">
                  {t('shell_palette_none')}
                </Command.Empty>
                {groups.map((group) => (
                  <Command.Group
                    key={group.heading}
                    heading={group.heading}
                    className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-muted-foreground"
                  >
                    {group.items.map((item) => (
                      <Command.Item
                        key={item.id}
                        value={item.label}
                        onSelect={item.onSelect}
                        className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground outline-none data-[selected=true]:bg-brand-soft data-[selected=true]:text-foreground"
                      >
                        <item.icon className="size-4 text-brand" aria-hidden="true" />
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.shortcut && (
                          <kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {item.shortcut}
                          </kbd>
                        )}
                      </Command.Item>
                    ))}
                  </Command.Group>
                ))}
              </Command.List>
            </Command>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export default CommandMenu;