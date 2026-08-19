'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Shield, Bell, Globe, Volume2, Vibrate } from 'lucide-react';
import { ThemeSwitch } from '@/components/shadcn-space/switch/switch-03';
import { readFeedbackPreference, writeFeedbackPreference } from '@/lib/user-preferences';
import Link from 'next/link';
import LoadingSpinner from '@/components/loading-spinner';
import { useTranslation } from '@/lib/i18n';

export default function SettingsPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const { language, setLanguage } = useTranslation();
  const [is2faEnabled, setIs2faEnabled] = useState(false);
  const [alertSoundEnabled, setAlertSoundEnabled] = useState(true);
  const [alertVibrationEnabled, setAlertVibrationEnabled] = useState(true);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/login');
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    setAlertSoundEnabled(readFeedbackPreference('sound'));
    setAlertVibrationEnabled(readFeedbackPreference('vibration'));
  }, []);

  const toggleFeedbackPreference = (key: 'sound' | 'vibration', enabled: boolean) => {
    writeFeedbackPreference(key, enabled);
    if (key === 'sound') setAlertSoundEnabled(enabled);
    else setAlertVibrationEnabled(enabled);
  };

  const toggleLanguage = (checked: boolean) => {
    setLanguage(checked ? 'fr' : 'en');
  };

  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-sm border-b">
        <div className="container mx-auto flex h-16 items-center">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/profile">
              <ArrowLeft />
              <span className="sr-only">Back to Profile</span>
            </Link>
          </Button>
          <h1 className="text-lg font-bold ml-4">Settings</h1>
        </div>
      </header>
      <main className="flex-1 p-4 md:p-6">
        <div className="container mx-auto max-w-2xl space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Appearance</CardTitle>
              <CardDescription>Customize the look and feel of the app.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <Label className="flex items-center gap-3 cursor-pointer">
                  <div className="p-2 rounded-lg bg-secondary"><Globe className="h-5 w-5" /></div>
                  <div className="flex flex-col">
                    <span className="font-bold">Theme</span>
                    <span className="text-xs text-muted-foreground">Switch between light and dark themes</span>
                  </div>
                </Label>
                <ThemeSwitch className="self-start sm:self-auto" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Localization</CardTitle>
              <CardDescription>Manage your language and region settings.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <Label htmlFor="lang-switch" className="flex items-center gap-3 cursor-pointer">
                  <div className="p-2 rounded-lg bg-secondary">
                    <Globe className="h-5 w-5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-bold">Language</span>
                    <span className="text-xs text-muted-foreground">Currently: {language === 'en' ? 'English' : 'Français'}</span>
                  </div>
                </Label>
                <Switch
                  id="lang-switch"
                  checked={language === 'fr'}
                  onCheckedChange={toggleLanguage}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Security</CardTitle>
              <CardDescription>Manage your account's security settings.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="2fa-switch" className="flex items-center gap-3 cursor-pointer">
                   <div className="p-2 rounded-lg bg-secondary">
                    <Shield className="h-5 w-5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-bold">Two-Factor Authentication</span>
                    <span className="text-xs text-muted-foreground">Add an extra layer of security</span>
                  </div>
                </Label>
                <Switch
                  id="2fa-switch"
                  checked={is2faEnabled}
                  onCheckedChange={setIs2faEnabled}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Notifications</CardTitle>
              <CardDescription>Control how we send you updates.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-secondary"><Bell className="h-5 w-5" /></div>
                  <div className="flex flex-col"><span className="font-bold">Push Notifications</span><span className="text-xs text-muted-foreground">Receive real-time trip and order updates</span></div>
                </Label>
                <Switch defaultChecked aria-label="Toggle push notifications" />
              </div>
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-secondary"><Volume2 className="h-5 w-5" /></div>
                  <div className="flex flex-col"><span className="font-bold">Alert sounds</span><span className="text-xs text-muted-foreground">Play sound for success, warning, and error alerts</span></div>
                </Label>
                <Switch checked={alertSoundEnabled} onCheckedChange={(enabled) => toggleFeedbackPreference('sound', enabled)} aria-label="Toggle alert sounds" />
              </div>
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-secondary"><Vibrate className="h-5 w-5" /></div>
                  <div className="flex flex-col"><span className="font-bold">Vibration feedback</span><span className="text-xs text-muted-foreground">Use supported device haptics for alerts</span></div>
                </Label>
                <Switch checked={alertVibrationEnabled} onCheckedChange={(enabled) => toggleFeedbackPreference('vibration', enabled)} aria-label="Toggle vibration feedback" />
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
