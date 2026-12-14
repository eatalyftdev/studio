'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Mail, MessageSquare, Facebook, Instagram, Linkedin, Link as LinkIcon, Phone, MapPin } from 'lucide-react';
import Link from 'next/link';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';

export default function ContactPage() {
    const phoneNumber = "237676998732";
    const whatsappMessage = encodeURIComponent("Hello Eatalyft Support, I need help with...");
    const whatsappLink = `https://wa.me/${phoneNumber}?text=${whatsappMessage}`;
    const phoneLink = `tel:${phoneNumber}`;
    const email = "support@eatalyft.cm";
    const emailLink = `mailto:${email}`;
    const facebookLink = "https://www.facebook.com/Eatalyft/";
    const instagramLink = "https://www.instagram.com/eatalyft/";
    const linkedinLink = "https://www.linkedin.com/company/eatalyft";
    const linktreeLink = "https://linktr.ee/eatalyft";
    const companyLocation = "Bamenda, Cameroon";

    const contactMethods = [
        { href: whatsappLink, text: 'Chat on WhatsApp', icon: MessageSquare, variant: 'default' as const, target: '_blank' },
        { href: phoneLink, text: 'Call Us', icon: Phone, variant: 'outline' as const, target: '_self' },
        { href: emailLink, text: 'Send an Email', icon: Mail, variant: 'outline' as const, target: '_self' },
    ];

    const socialLinks = [
        { href: facebookLink, text: 'Follow on Facebook', icon: Facebook },
        { href: instagramLink, text: 'Follow on Instagram', icon: Instagram },
        { href: linkedinLink, text: 'Connect on LinkedIn', icon: Linkedin },
        { href: linktreeLink, text: 'View Our Linktree', icon: LinkIcon },
    ];

  return (
    <div className="flex min-h-screen flex-col">
        <SiteNav />
        <main className="flex-1 py-16 lg:py-24 bg-background">
            <div className="container mx-auto max-w-2xl">
            <Card>
                <CardHeader className="text-center">
                <CardTitle className="text-4xl font-bold font-headline">Get in Touch</CardTitle>
                <CardDescription className="text-lg mt-2">
                    We're here to help. Contact us through any of the channels below.
                </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="space-y-4">
                        {contactMethods.map(method => (
                            <Button key={method.text} asChild className="w-full justify-start gap-4" size="lg" variant={method.variant}>
                                <a href={method.href} target={method.target} rel="noopener noreferrer">
                                <method.icon className="h-5 w-5" />
                                {method.text}
                                </a>
                            </Button>
                        ))}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="flex items-center gap-3 p-4 rounded-xl bg-secondary/50 border">
                        <Mail className="text-primary h-6 w-6" />
                        <div>
                          <p className="text-sm font-bold">Support email</p>
                          <a className="text-sm text-primary hover:text-primary/80" href={emailLink}>{email}</a>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 p-4 rounded-xl bg-secondary/50 border">
                        <Phone className="text-primary h-6 w-6" />
                        <div>
                          <p className="text-sm font-bold">Support hours</p>
                          <p className="text-sm text-muted-foreground">Monday–Saturday, 7:30 a.m.–7:00 p.m. WAT</p>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">
                      For payment problems, include your payment reference and do not retry repeatedly after a gateway error. Our team will confirm the payment status before advising the next step.
                    </div>

                    <div className="flex items-center gap-3 p-4 rounded-xl bg-secondary/50 border">
                        <MapPin className="text-primary h-6 w-6" />
                        <div>
                            <p className="text-sm font-bold">Our Headquarters</p>
                            <p className="text-sm text-muted-foreground">{companyLocation}</p>
                        </div>
                    </div>

                    <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                            <span className="w-full border-t" />
                        </div>
                        <div className="relative flex justify-center text-xs uppercase">
                            <span className="bg-background px-2 text-muted-foreground">
                            Our Socials
                            </span>
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {socialLinks.map(social => (
                             <Button key={social.text} asChild variant="outline" className="w-full justify-start gap-3">
                                <a href={social.href} target="_blank" rel="noopener noreferrer">
                                <social.icon className="h-5 w-5" />
                                {social.text}
                                </a>
                            </Button>
                        ))}
                    </div>
                </CardContent>
            </Card>
            </div>
        </main>
        <SiteFooter />
    </div>
  );
}
