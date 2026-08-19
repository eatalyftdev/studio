'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useModules } from '@/hooks/use-modules';
import { useUser } from '@/firebase';
import { MODULE_DEFINITIONS, type ModuleSlug } from '@/lib/modules-config';
import { apiClient } from '@/lib/api-client';
import LoadingSpinner from '@/components/loading-spinner';
import { formatDistanceToNow } from 'date-fns';
import {
  LayoutGrid,
  Power,
  ShieldOff,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Clock,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function ModulesControlPage() {
  const { toast } = useToast();
  const { user } = useUser();
  const { modules, isLoading } = useModules();
  const [loadingSlug, setLoadingSlug] = useState<string | null>(null);
  const [killSwitchOpen, setKillSwitchOpen] = useState(false);
  const [isKilling, setIsKilling] = useState(false);

  const handleToggle = async (slug: ModuleSlug, next: boolean) => {
    if (!user) return;
    setLoadingSlug(slug);
    try {
      const token = await user.getIdToken();
      const res = await apiClient('/api/admin/modules/toggle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ slug, isActive: next }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'Failed to toggle module.');
      toast({
        title: next ? `${MODULE_DEFINITIONS.find(m => m.slug === slug)?.name} ENABLED` : `${MODULE_DEFINITIONS.find(m => m.slug === slug)?.name} DISABLED`,
        description: next
          ? 'Service is now fully available across the ecosystem.'
          : 'Service has been completely removed from the platform.',
      });
    } catch (err: any) {
      toast({ title: 'Toggle Failed', description: err.message, variant: 'destructive' });
    } finally {
      setLoadingSlug(null);
    }
  };

  const handleEmergencyKill = async () => {
    if (!user) return;
    setIsKilling(true);
    const token = await user.getIdToken();
    const results = await Promise.allSettled(
      MODULE_DEFINITIONS.map(def =>
        apiClient('/api/admin/modules/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ slug: def.slug, isActive: false }),
        })
      )
    );
    const failed = results.filter(r => r.status === 'rejected').length;
    setIsKilling(false);
    setKillSwitchOpen(false);
    if (failed > 0) {
      toast({ title: 'Partial Kill', description: `${failed} module(s) could not be disabled.`, variant: 'destructive' });
    } else {
      toast({ title: '⚡ Emergency Kill Executed', description: 'All modules have been disabled across the ecosystem.' });
    }
  };

  const activeCount = modules.filter(m => m.isActive).length;
  const totalCount = modules.length;

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 flex flex-col space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">
            Modules Control
          </h2>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">
            Master control panel — enable or disable ecosystem services
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-secondary/50 border border-border/50">
            <div className={cn('size-2 rounded-full', activeCount === totalCount ? 'bg-emerald-500' : activeCount === 0 ? 'bg-destructive' : 'bg-yellow-500')} />
            <span className="text-[11px] font-black uppercase tracking-widest text-foreground">
              {activeCount}/{totalCount} Active
            </span>
          </div>
          <Button
            variant="destructive"
            size="sm"
            className="gap-2 rounded-xl font-black uppercase tracking-widest text-[10px] h-10"
            onClick={() => setKillSwitchOpen(true)}
          >
            <Zap className="size-4" />
            Emergency Kill
          </Button>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-4">
        {[
          {
            label: 'Active Services',
            value: activeCount,
            icon: CheckCircle2,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
          },
          {
            label: 'Disabled Services',
            value: totalCount - activeCount,
            icon: ShieldOff,
            color: 'text-destructive',
            bg: 'bg-destructive/10',
          },
          {
            label: 'Total Modules',
            value: totalCount,
            icon: LayoutGrid,
            color: 'text-primary',
            bg: 'bg-primary/10',
          },
        ].map(stat => (
          <Card key={stat.label} className="border-none shadow-sm rounded-2xl">
            <CardContent className="p-6 flex items-center gap-4">
              <div className={cn('size-12 rounded-xl flex items-center justify-center shrink-0', stat.bg, stat.color)}>
                <stat.icon className="size-6" />
              </div>
              <div>
                <p className="text-2xl font-black text-foreground">{stat.value}</p>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-0.5">{stat.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border border-primary/15 bg-primary/5 shadow-none rounded-2xl">
        <CardContent className="p-5 text-sm text-muted-foreground">
          <p className="font-black uppercase tracking-widest text-primary">Scope realignment</p>
          <p className="mt-2 leading-relaxed">Core services remain available in bilingual customer flows with XAF pricing context. Driver-based rides, food, and parcel fulfillment are paused without deleting legacy code or records. Agent delivery and shopping use request → assign → fulfill → confirm and do not use live GPS matching.</p>
        </CardContent>
      </Card>

      {/* Module Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {MODULE_DEFINITIONS.map(def => {
          const moduleState = modules.find(m => m.slug === def.slug);
          const isActive = moduleState?.isActive ?? true;
          const isThisLoading = loadingSlug === def.slug;
          const updatedAt = moduleState?.updatedAt;
          const lastUpdated = updatedAt?.toDate
            ? formatDistanceToNow(updatedAt.toDate(), { addSuffix: true })
            : updatedAt
            ? formatDistanceToNow(new Date(updatedAt.seconds * 1000), { addSuffix: true })
            : null;

          return (
            <Card
              key={def.slug}
              className={cn(
                'border-none shadow-sm rounded-[2rem] overflow-hidden transition-all duration-300',
                !isActive && 'opacity-70'
              )}
            >
              <CardHeader className={cn('border-b border-border/10 pb-5', isActive ? 'bg-card' : 'bg-secondary/30')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={cn('size-12 rounded-xl flex items-center justify-center shrink-0 shadow-sm', def.bgColor, def.color)}>
                      <def.icon className="size-6" />
                    </div>
                    <div>
                      <CardTitle className="text-base font-black uppercase tracking-tight">{def.name}</CardTitle>
                      <div className="flex items-center gap-1.5 mt-1">
                        <div className={cn('size-1.5 rounded-full', isActive ? 'bg-emerald-500 animate-pulse' : 'bg-destructive')} />
                        <Badge
                          className={cn(
                            'text-[9px] font-black uppercase tracking-widest px-2 py-0 border-none rounded-full',
                            isActive
                              ? 'bg-emerald-500/10 text-emerald-600'
                              : 'bg-destructive/10 text-destructive'
                          )}
                        >
                          {isActive ? 'ACTIVE' : def.slug.startsWith('driver_') ? 'PAUSED' : 'DISABLED'}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 mt-1">
                    {isThisLoading ? (
                      <Loader2 className="size-5 animate-spin text-muted-foreground" />
                    ) : (
                      <Switch
                        checked={isActive}
                        onCheckedChange={(checked) => handleToggle(def.slug, checked)}
                        className="data-[state=checked]:bg-emerald-500"
                      />
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-5 space-y-3">
                <p className="text-[11px] text-muted-foreground font-medium leading-relaxed">
                  {def.description}
                </p>
                {lastUpdated && (
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    <Clock className="size-3 shrink-0" />
                    <span>Updated {lastUpdated}</span>
                  </div>
                )}
                {!isActive && (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-destructive/5 border border-destructive/10">
                    <AlertTriangle className="size-3.5 text-destructive shrink-0" />
                            <p className="text-[10px] font-black text-destructive uppercase tracking-widest">
                      {def.slug.startsWith('driver_') ? 'Driver path paused — records retained; Agent path remains separate' : 'Service disabled — access unavailable'}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Emergency Kill Dialog */}
      <AlertDialog open={killSwitchOpen} onOpenChange={setKillSwitchOpen}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="size-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
                <Power className="size-6 text-destructive" />
              </div>
              <AlertDialogTitle className="text-xl font-black uppercase tracking-tight">
                Emergency Kill Switch
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-sm font-medium leading-relaxed">
              This will immediately disable <strong>ALL {totalCount} modules</strong> across the entire EATALYFT ecosystem. Every service will be completely blocked for all users in real-time.
              <br /><br />
              This action is logged and attributed to your admin account. Are you sure?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl font-black uppercase tracking-widest text-[10px]">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleEmergencyKill}
              disabled={isKilling}
              className="rounded-xl font-black uppercase tracking-widest text-[10px] bg-destructive hover:bg-destructive/90 gap-2"
            >
              {isKilling ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Killing...
                </>
              ) : (
                <>
                  <Zap className="size-4" />
                  Execute Kill Switch
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
