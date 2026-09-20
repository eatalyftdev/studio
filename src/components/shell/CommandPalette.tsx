'use client';

/**
 * CommandPalette — shared Cmd+K palette for every PanelShell (Phase 2).
 *
 * Wraps cmdk (already a dependency) with the app's motion language and
 * tokens. Items are derived from the panel nav config + caller actions.
 * Full keyboard support comes from cmdk; Escape closes; reduced-motion
 * degrades to a fade.
 */
import * as React from 'react';
import { Command } from 'cmdk';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CornerDownLeft, Search } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';

export interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon?: LucideIcon;
  shortcut?: string;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: PaletteItem[];
}) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();

  const groups = React.useMemo(() => {
    const map = new Map<string, PaletteItem[]>();
    for (const item of items) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return [...map.entries()];
  }, [items]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="presentation"
          className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[14vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          onClick={() => onOpenChange(false)}
        >
          <div aria-hidden="true" className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={t('shell_cmd_open')}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-background shadow-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <Command
              label={t('shell_palette_ph')}
              className="[&_[cmdk-input]]:h-14"
              filter={(value, search) => (value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0)}
            >
              <div className="flex items-center gap-2 border-b border-border px-4">
                <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <Command.Input
                  autoFocus
                  placeholder={t('shell_palette_ph')}
                  className="h-14 w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                <kbd className="hidden shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground sm:block">
                  ESC
                </kbd>
              </div>
              <Command.List className="max-h-80 overflow-y-auto p-2">
                <Command.Empty className="px-4 py-8 text-center text-sm text-muted-foreground">
                  {t('shell_palette_none')}
                </Command.Empty>
                {groups.map(([group, groupItems]) => (
                  <Command.Group
                    key={group}
                    heading={group}
                    className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.14em] [&_[cmdk-group-heading]]:text-muted-foreground"
                  >
                    {groupItems.map((item) => (
                      <Command.Item
                        key={item.id}
                        value={`${item.label} ${item.hint ?? ''}`}
                        onSelect={() => {
                          onOpenChange(false);
                          item.onSelect();
                        }}
                        className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-foreground aria-selected:bg-brand-soft aria-selected:text-brand data-[selected=true]:bg-brand-soft"
                      >
                        {item.icon && <item.icon className="size-4 shrink-0" aria-hidden="true" />}
                        <span className="flex-1 truncate font-medium">{item.label}</span>
                        {item.shortcut ? (
                          <kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                            {item.shortcut}
                          </kbd>
                        ) : (
                          <CornerDownLeft className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        )}
                      </Command.Item>
                    ))}
                  </Command.Group>
                ))}
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function paletteItemsFromGroups(
  groups: Array<{ label: string; items: Array<{ href: string; label: string; icon?: LucideIcon }> }>,
  navigate: (href: string) => void,
): PaletteItem[] {
  return groups.flatMap((g) =>
    g.items.map((item) => ({
      id: item.href,
      label: item.label,
      group: g.label,
      icon: item.icon,
      onSelect: () => navigate(item.href),
    })),
  );
}

export default CommandPalette;
