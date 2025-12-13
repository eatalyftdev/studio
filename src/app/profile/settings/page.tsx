'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import Link from 'next/link';
import LoadingSpinner from '@/components/loading-spinner';

export default function SettingsPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const [isDarkTheme, setIsDarkTheme] = useState(true);
  const [is2faEnabled, setIs2faEnabled] = useState(false);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    // Check initial theme from localStorage or system preference
    const isDark = document.documentElement.classList.contains('dark');
    setIsDarkTheme(isDark);
  }, []);

  const toggleTheme = (checked: boolean) => {
    setIsDarkTheme(checked);
    if (checked) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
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
        <div className="container mx-auto max-w-2xl space-y-8">
          <Card>
            <CardHeader>
              <CardTitle>Appearance</CardTitle>
              <CardDescription>Customize the look and feel of the app.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <Label htmlFor="theme-switch" className="flex items-center gap-2">
                  {isDarkTheme ? <Moon /> : <Sun />}
                  <span>Dark Mode</span>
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
              <CardTitle>Security</CardTitle>
              <CardDescription>Manage your account's security settings.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <Label htmlFor="2fa-switch">
                  <span>Two-Factor Authentication</span>
                </Label>
                <Switch
                  id="2fa-switch"
                  checked={is2faEnabled}
                  onCheckedChange={setIs2faEnabled}
                />
              </div>
               <p className="text-xs text-muted-foreground mt-2">
                  This is a placeholder. Full 2FA functionality is not yet implemented.
                </p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
