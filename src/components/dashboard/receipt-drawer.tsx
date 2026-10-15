'use client';

/**
 * Receipt drawer for dashboard activity items: reference, date (WAT),
 * signed whole-XAF amount, status chip. Print action included.
 */
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ActivityViewItem } from '@/lib/activity';

export function ReceiptDrawer({ item, onClose }: { item: ActivityViewItem | null; onClose: () => void }) {
  return (
    <Dialog open={!!item} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-sm rounded-[2rem] border-none bg-background p-0 shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
        <DialogHeader className="p-6 pb-2">
          <DialogTitle className="text-[11px] font-black uppercase tracking-[0.2em] text-brand">Receipt</DialogTitle>
        </DialogHeader>
        {item && (
          <div className="space-y-3 px-6 pb-6">
            <p className="text-base font-black text-foreground">{item.title}</p>
            <div className="space-y-2 rounded-2xl bg-secondary/40 p-4 text-sm">
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">Reference</span><span className="font-mono font-bold break-all">{item.reference}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">Date (WAT)</span><span className="font-bold">{new Date(item.timestampMs).toLocaleString('en-GB', { timeZone: 'Africa/Douala' })}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">Amount</span><span className={cn('font-black tabular-nums', item.credit ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground')}>{item.amountXaf !== null ? `${item.credit ? '+' : '−'}${item.amountXaf.toLocaleString('en-US')} XAF` : '—'}</span></div>
              <div className="flex justify-between gap-3 border-t border-border/50 pt-2"><span className="text-muted-foreground">Status</span><span className="font-black uppercase text-xs tracking-widest">{item.status}</span></div>
            </div>
            <Button type="button" onClick={() => window.print()} className="h-12 w-full rounded-2xl text-xs font-black uppercase tracking-widest">
              Print Receipt
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
