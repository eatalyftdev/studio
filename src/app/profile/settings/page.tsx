'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Moon, Sun, Shield, Bell, Globe } from 'lucide-react';
import Link from 'next/link';
import LoadingSpinner from '@/components/loading-spinner';
import { useTranslation } from '@/lib/i18n';

export default function SettingsPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const { language, setLanguage } = useTranslation();
  const [isDarkTheme, setIsDarkTheme] = useState(true);
  const [is2faEnabled, setIs2faEnabled] = useState(false);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/login?next=' + encodeURIComponent(pathname));
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    const storedTheme = localStorage.getItem('theme') || 'light';
    setIsDarkTheme(storedTheme === 'dark');
  }, []);

  const toggleTheme = (checked: boolean) => {
    const newTheme = checked ? 'dark' : 'light';
    setIsDarkTheme(checked);
    localStorage.setItem('theme', newTheme);
    if (checked) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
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
              <div className="flex items-center justify-between">
                <Label htmlFor="theme-switch" className="flex items-center gap-3 cursor-pointer">
                  <div className="p-2 rounded-lg bg-secondary">
                    {isDarkTheme ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                  </div>
                  <div className="flex flex-col">
                    <span className="font-bold">Dark Mode</span>
                    <span className="text-xs text-muted-foreground">Switch between light and dark themes</span>
                  </div>
                </Label>
                <Switch
                  id="theme-switch"
                  checked={isDarkTheme}
                  onCheckedChange={toggleTheme}
                />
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
            <CardContent>
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-3">
                   <div className="p-2 rounded-lg bg-secondary">
                    <Bell className="h-5 w-5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-bold">Push Notifications</span>
                    <span className="text-xs text-muted-foreground">Receive real-time trip and order updates</span>
                  </div>
                </Label>
                <Switch defaultChecked />
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
