'use client';

import React, { useState } from 'react';
import { Settings, Bell, Globe, Shield, Moon, Sun, Loader2, Save } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useTheme } from 'next-themes';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type Toggle = { id: string; label: string; desc: string; default: boolean };

const NOTIFICATION_PREFS: Toggle[] = [
  { id: 'new_order', label: 'New Orders', desc: 'Get notified when a customer places an order', default: true },
  { id: 'order_cancel', label: 'Order Cancellations', desc: 'Be alerted when an order is cancelled', default: true },
  { id: 'low_stock', label: 'Low Stock Alerts', desc: 'Notify when products are running low', default: false },
  { id: 'wallet_credit', label: 'Wallet Credits', desc: 'Notify on every wallet credit', default: true },
  { id: 'weekly_report', label: 'Weekly Report', desc: 'Receive weekly performance summary', default: false },
];

export default function ShopPreferencesPage() {
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const [toggles, setToggles] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NOTIFICATION_PREFS.map(p => [p.id, p.default]))
  );
  const [saving, setSaving] = useState(false);

  const toggle = (id: string) => setToggles(prev => ({ ...prev, [id]: !prev[id] }));

  const handleSave = async () => {
    setSaving(true);
    await new Promise(r => setTimeout(r, 800));
    setSaving(false);
    toast({ title: 'Preferences saved', description: 'Your notification settings have been updated.' });
  };

  return (
    <div className="space-y-8 max-w-2xl mx-auto">
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Settings</p>
        <h1 className="text-2xl font-black tracking-tight">Preferences</h1>
      </div>

      {/* Appearance */}
      <Card className="border-none shadow-sm rounded-3xl">
        <CardHeader>
          <div className="flex items-center gap-2">
            {theme === 'dark' ? <Moon size={16} className="text-primary" /> : <Sun size={16} className="text-primary" />}
            <CardTitle className="text-sm font-black uppercase tracking-widest">Appearance</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-3">
            {(['light', 'dark', 'system'] as const).map(t => (
              <button
                key={t}
                onClick={() => setTheme(t)}
                className={cn(
                  'flex-1 h-14 rounded-2xl text-sm font-black capitalize transition-all border',
                  theme === t ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20' : 'bg-secondary text-muted-foreground border-border/30 hover:border-primary/30'
                )}
              >
                {t === 'light' ? '☀️' : t === 'dark' ? '🌙' : '💻'} {t}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Notifications */}
      <Card className="border-none shadow-sm rounded-3xl">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Bell size={16} className="text-primary" />
            <CardTitle className="text-sm font-black uppercase tracking-widest">Notifications</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-1">
          {NOTIFICATION_PREFS.map(pref => (
            <div key={pref.id} className="flex items-center justify-between py-4 border-b border-border/20 last:border-0">
              <div>
                <p className="font-bold text-sm">{pref.label}</p>
                <p className="text-xs text-muted-foreground">{pref.desc}</p>
              </div>
              <button
                onClick={() => toggle(pref.id)}
                className={cn(
                  'relative w-12 h-6 rounded-full transition-all duration-300',
                  toggles[pref.id] ? 'bg-primary' : 'bg-secondary'
                )}
              >
                <span className={cn(
                  'absolute top-1 size-4 rounded-full bg-white shadow-sm transition-all duration-300',
                  toggles[pref.id] ? 'left-7' : 'left-1'
                )} />
              </button>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Security */}
      <Card className="border-none shadow-sm rounded-3xl">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Shield size={16} className="text-primary" />
            <CardTitle className="text-sm font-black uppercase tracking-widest">Security</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground font-medium">Manage your account security settings and active sessions.</p>
          <Button variant="outline" className="w-full h-12 rounded-2xl font-black border-border/50">
            Change Password
          </Button>
          <Button variant="outline" className="w-full h-12 rounded-2xl font-black border-destructive/30 text-destructive hover:bg-destructive/5">
            Sign Out All Devices
          </Button>
        </CardContent>
      </Card>

      <Button onClick={handleSave} disabled={saving} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black shadow-xl shadow-primary/20">
        {saving ? <Loader2 className="animate-spin size-5 mr-2" /> : <Save size={18} className="mr-2" />}
        Save Preferences
      </Button>
    </div>
  );
}
