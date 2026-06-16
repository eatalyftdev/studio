'use client';

import { useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Loader2, GripVertical, Eye, EyeOff, Save } from 'lucide-react';

type AppType = 'user' | 'driver' | 'agent' | 'vendor';

interface ScreenConfig {
  id: string;
  app: AppType;
  screenKey: string;
  label: string;
  isVisible: boolean;
  sortOrder: number;
  icon: string;
}

const APPS: { key: AppType; label: string; color: string }[] = [
  { key: 'user',   label: 'User App',    color: 'text-blue-500' },
  { key: 'driver', label: 'Driver App',  color: 'text-emerald-500' },
  { key: 'agent',  label: 'Agent App',   color: 'text-orange-500' },
  { key: 'vendor', label: 'Vendor App',  color: 'text-purple-500' },
];

export default function AppScreensPage() {
  const { toast } = useToast();
  const [selectedApp, setSelectedApp] = useState<AppType>('user');
  const [screens, setScreens]         = useState<ScreenConfig[]>([]);
  const [loading, setLoading]         = useState(true);
  const [saving, setSaving]           = useState(false);

  const load = useCallback(async (app: AppType) => {
    setLoading(true);
    try {
      const res  = await fetch(`/api/admin/app-screens?app=${app}`);
      const data = await res.json();
      setScreens((data.screens ?? []).sort((a: ScreenConfig, b: ScreenConfig) => a.sortOrder - b.sortOrder));
    } catch {
      toast({ title: 'Error', description: 'Could not load screens.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(selectedApp); }, [selectedApp, load]);

  const toggleVisible = (screenKey: string) => {
    setScreens(prev => prev.map(s => s.screenKey === screenKey ? { ...s, isVisible: !s.isVisible } : s));
  };

  const updateLabel = (screenKey: string, label: string) => {
    setScreens(prev => prev.map(s => s.screenKey === screenKey ? { ...s, label } : s));
  };

  const moveScreen = (index: number, dir: -1 | 1) => {
    const next = [...screens];
    const swap = index + dir;
    if (swap < 0 || swap >= next.length) return;
    [next[index], next[swap]] = [next[swap], next[index]];
    setScreens(next.map((s, i) => ({ ...s, sortOrder: i })));
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      const payload = screens.map((s, i) => ({ ...s, sortOrder: i }));
      const res = await fetch('/api/admin/app-screens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      toast({ title: 'Saved', description: `${selectedApp} app screens updated.` });
    } catch {
      toast({ title: 'Error', description: 'Failed to save.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight">App Screen Config</h1>
          <p className="text-sm text-muted-foreground mt-1">Control which screens appear in each mobile app.</p>
        </div>
        <Button onClick={saveAll} disabled={saving} className="gap-2">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          Save All
        </Button>
      </div>

      {/* App Selector */}
      <div className="flex gap-2 flex-wrap">
        {APPS.map(({ key, label, color }) => (
          <button
            key={key}
            onClick={() => setSelectedApp(key)}
            className={`px-4 py-2 rounded-xl text-sm font-bold border transition-all ${
              selectedApp === key
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card border-border hover:border-primary/50'
            }`}
          >
            <span className={selectedApp === key ? '' : color}>{label}</span>
          </button>
        ))}
      </div>

      {/* Screens List */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin size-8 text-primary" />
        </div>
      ) : screens.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-border rounded-xl">
          <p className="text-muted-foreground text-sm">No screens configured for this app.</p>
          <p className="text-xs text-muted-foreground mt-1">Run "Seed Default Configs" from the App Config page.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {screens.map((screen, i) => (
            <div
              key={screen.screenKey}
              className={`flex items-center gap-4 p-4 rounded-xl border transition-all ${
                screen.isVisible ? 'bg-card border-border' : 'bg-muted/30 border-border/50 opacity-60'
              }`}
            >
              {/* Drag handle / sort */}
              <div className="flex flex-col gap-0.5">
                <button
                  onClick={() => moveScreen(i, -1)}
                  disabled={i === 0}
                  className="text-muted-foreground hover:text-foreground disabled:opacity-20 text-xs leading-none"
                >▲</button>
                <GripVertical size={16} className="text-muted-foreground" />
                <button
                  onClick={() => moveScreen(i, 1)}
                  disabled={i === screens.length - 1}
                  className="text-muted-foreground hover:text-foreground disabled:opacity-20 text-xs leading-none"
                >▼</button>
              </div>

              {/* Sort order badge */}
              <Badge variant="outline" className="text-[10px] font-mono w-6 h-6 flex items-center justify-center p-0">
                {i + 1}
              </Badge>

              {/* Icon name */}
              <code className="text-xs text-muted-foreground w-20 truncate">{screen.icon || '—'}</code>

              {/* Label edit */}
              <Input
                value={screen.label}
                onChange={(e) => updateLabel(screen.screenKey, e.target.value)}
                className="h-8 text-sm font-medium flex-1 max-w-xs"
              />

              {/* Screen key */}
              <code className="text-xs text-muted-foreground hidden md:block">{screen.screenKey}</code>

              {/* Visibility toggle */}
              <div className="flex items-center gap-2 ml-auto">
                {screen.isVisible
                  ? <Eye size={14} className="text-emerald-500" />
                  : <EyeOff size={14} className="text-muted-foreground" />}
                <Switch
                  checked={screen.isVisible}
                  onCheckedChange={() => toggleVisible(screen.screenKey)}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground text-center">
        Changes are published immediately when you click "Save All". Mobile apps read this config on next launch.
      </p>
    </div>
  );
}
