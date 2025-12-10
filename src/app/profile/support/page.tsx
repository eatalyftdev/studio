'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Mail, MessageSquare, Facebook, Instagram } from 'lucide-react';
import Link from 'next/link';

export default function SupportPage() {
    const phoneNumber = "676998732";
    const whatsappMessage = encodeURIComponent("Hello Eatalyft Support, I need help with...");
    const whatsappLink = `https://wa.me/${phoneNumber}?text=${whatsappMessage}`;
    const email = "support@eatalyft.cm";
    const emailLink = `mailto:${email}`;
    const facebookLink = "https://facebook.com/eatalyft"; // Replace with actual URL
    const instagramLink = "https://instagram.com/eatalyft"; // Replace with actual URL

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
          <h1 className="text-lg font-bold ml-4">Help & Support</h1>
        </div>
      </header>
      <main className="flex-1 p-4 md:p-6">
        <div className="container mx-auto max-w-2xl">
          <Card>
            <CardHeader>
              <CardTitle>Contact Us</CardTitle>
              <CardDescription>
                Have a question or need assistance? Reach out to us through one of the channels below.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button asChild className="w-full justify-start gap-3" size="lg">
                <a href={whatsappLink} target="_blank" rel="noopener noreferrer">
                  <MessageSquare />
                  Chat on WhatsApp
                </a>
              </Button>
              <Button asChild variant="outline" className="w-full justify-start gap-3" size="lg">
                 <a href={emailLink}>
                    <Mail />
                    Send us an Email
                 </a>
              </Button>
               <Button asChild variant="outline" className="w-full justify-start gap-3" size="lg">
                 <a href={facebookLink} target="_blank" rel="noopener noreferrer">
                    <Facebook />
                    Follow on Facebook
                 </a>
              </Button>
               <Button asChild variant="outline" className="w-full justify-start gap-3" size="lg">
                 <a href={instagramLink} target="_blank" rel="noopener noreferrer">
                    <Instagram />
                    Follow on Instagram
                 </a>
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
