'use client';

/**
 * DispatchSoundSettings — alert controls for /dispatch/settings (Phase 3).
 *
 * Enable gesture (persisted unlock) + status indicator, test-sound button,
 * mute, volume, sound choice, loop cap, and the urgent-bypass opt-in
 * (quiet-hours bypass for urgent dispatch — explicit only, persisted to
 * notification_preferences). DND schedules live in prefs quiet hours.
 */
import { useEffect, useState } from 'react';
import { BellRing, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  loadDispatchSound,
  playAlertBlip,
  saveDispatchSound,
  unlockDispatchAudio,
  type DispatchSoundName,
} from '@/lib/dispatch-sound';
import { cn } from '@/lib/utils';

export function DispatchSoundSettings({ isDark = false }: { isDark?: boolean }) {
  const [s, setS] = useState(loadDispatchSound);
  const [bypass, setBypass] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch('/api/notifications/preferences', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setBypass(Boolean(j?.prefs?.urgentBypass)))
      .catch(() => {});
  }, []);

  const patch = (p: Parameters<typeof saveDispatchSound>[0]) => setS(saveDispatchSound(p));

  const saveBypass = async (v: boolean) => {
    setBypass(v);
    try {
      const res = await fetch('/api/notifications/preferences', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urgentBypass: v }),
      });
      setSaved(res.ok);
      setTimeout(() => setSaved(false), 2000);
    } catch { /* offline */ }
  };

  const card = cn(
    'p-6 rounded-[2rem] border shadow-sm',
    isDark ? 'bg-[#0f0f0f] border-white/[0.07]' : 'bg-white border-slate-200',
  );

  return (
    <section className="space-y-4" aria-label="Dispatch sound settings">
      <h3 className="ml-1 text-[10px] font-black uppercase tracking-[0.4em] text-primary">Alert Sound & Escalation</h3>

      <div className={card}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary shadow-inner">
              {s.unlocked ? <Volume2 size={22} /> : <VolumeX size={22} />}
            </div>
            <div>
              <p className="text-sm font-black uppercase tracking-tighter">
                Sound alerts {s.unlocked ? 'enabled' : 'locked'}
              </p>
              <p className="text-[9px] font-bold uppercase opacity-60">
                {s.unlocked ? 'Browser audio unlocked — urgent loop active' : 'One tap unlocks audio (browser policy)'}
              </p>
            </div>
          </div>
          {!s.unlocked ? (
            <Button onClick={() => setS(saveDispatchSound({ unlocked: unlockDispatchAudio() }))}>Enable sound</Button>
          ) : (
            <Button variant="outline" onClick={() => { playAlertBlip(); }}>Test sound</Button>
          )}
        </div>

        {s.unlocked && (
          <div className="mt-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="dispatch-mute" className="text-xs font-bold uppercase">Mute all</label>
              <Switch id="dispatch-mute" checked={!s.enabled} onCheckedChange={(v) => patch({ enabled: !v })} />
            </div>
            <div>
              <label htmlFor="dispatch-vol" className="text-xs font-bold uppercase">Volume — {Math.round(s.volume * 100)}%</label>
              <input
                id="dispatch-vol"
                type="range"
                min={0}
                max={100}
                value={Math.round(s.volume * 100)}
                onChange={(e) => patch({ volume: Number(e.target.value) / 100 })}
                className="mt-2 w-full"
              />
            </div>
            <div>
              <span className="text-xs font-bold uppercase">Sound</span>
              <div className="mt-2 flex gap-2">
                {(['siren', 'chime', 'pulse'] as DispatchSoundName[]).map((name) => (
                  <Button
                    key={name}
                    size="sm"
                    variant={s.sound === name ? 'default' : 'outline'}
                    onClick={() => {
                      patch({ sound: name });
                      setTimeout(() => playAlertBlib(name), 50);
                    }}
                  >
                    {name}
                  </Button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase">Urgent bypasses quiet hours</p>
                <p className="text-[10px] opacity-60">Explicit opt-in only. DND otherwise always wins.{saved ? ' ✓ saved' : ''}</p>
              </div>
              <Switch checked={bypass} onCheckedChange={saveBypass} />
            </div>
            <p className="flex items-center gap-2 text-[10px] uppercase opacity-60">
              <BellRing size={14} /> Unacknowledged urgent alerts escalate to admins after 5 min (configurable in Notification Settings).
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

// Helper indirection keeps the sound-button handler tiny.
function playAlertBlib(name: DispatchSoundName): void {
  saveDispatchSound({ sound: name });
  playAlertBlip();
}

export default DispatchSoundSettings;
