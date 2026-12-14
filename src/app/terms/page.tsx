'use client';

import React from 'react';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShieldAlert, Scale, Gavel } from 'lucide-react';

export default function TermsOfServicePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteNav />
      <main className="flex-1 py-32 bg-secondary/30">
        <div className="container mx-auto max-w-4xl px-4">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-black uppercase tracking-widest mb-4">
              <Scale size={14} /> Legal Framework
            </div>
            <h1 className="text-4xl md:text-6xl font-black font-headline text-foreground uppercase tracking-tighter">
              Terms of Service
            </h1>
            <p className="text-muted-foreground mt-4 font-bold uppercase text-[10px] tracking-[0.3em]">
              Last Updated: {new Date().toLocaleDateString()} • Version 2.0
            </p>
          </div>

          <Card className="border-none shadow-xl rounded-[2.5rem] overflow-hidden bg-card">
            <CardContent className="p-8 md:p-16 space-y-12 prose prose-slate max-w-none prose-headings:font-black prose-headings:uppercase prose-headings:tracking-tighter prose-p:font-medium prose-p:text-muted-foreground prose-strong:text-foreground">
              
              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">01.</span> Acceptance of Terms
                </h2>
                <p>
                  By accessing or using any EATALYFT platform, application, website, API, or service (collectively, the “Services”), you agree to be bound by these Terms of Service (“Terms”). If you do not agree, you must immediately discontinue use of the ecosystem.
                </p>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">02.</span> Services Covered
                </h2>
                <p>
                  These Terms apply to every vertical under the EATALYFT Horizon ecosystem, including:
                </p>
                <ul>
                  <li>Ride-hailing & Premium Mobility (LyftGo, LyftGo Premium)</li>
                  <li>Logistics, Parcel & Mail Delivery (E-send)</li>
                  <li>Culinary & Grocery Delivery (Eatz)</li>
                  <li>Digital Wallet & Financial Services (EataPay)</li>
                  <li>Inter-City Travel & Bus Ticketing (Travey)</li>
                  <li>Real Estate & Professional Services (LyftCare)</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">03.</span> User Eligibility & Obligations
                </h2>
                <p>
                  You must be at least 18 years old to maintain an account. You agree to provide accurate data and maintain the confidentiality of your credentials. You strictly agree NOT to:
                </p>
                <ul>
                  <li>Engage in fraud, abuse, or harvest data without explicit authorization.</li>
                  <li>Interfere with the encrypted nodes or system security.</li>
                  <li>Circumvent platform pricing or promotional safeguards.</li>
                </ul>
              </section>

              <section className="p-8 rounded-[2rem] bg-primary/5 border border-primary/20">
                <h2 className="text-2xl text-primary flex items-center gap-3 mb-4">
                  <ShieldAlert className="size-6" /> 04. Penalties, Fines & Damages
                </h2>
                <p className="text-foreground font-bold">
                  In accordance with the laws applicable to EATALYFT, any user, partner, or third party found guilty of data misuse, privacy breach, platform abuse, or unauthorized access shall be liable to:
                </p>
                <div className="text-3xl font-black text-primary tracking-tighter my-6">
                  ₣500,000 CFA (Minimum Fine)
                </div>
                <p className="text-sm">
                  This fine is inclusive of additional compensation based on the severity of the breach, financial loss incurred by Eatalyft or its users, and all associated legal/investigative costs. Eatalyft reserves the right to pursue full criminal and civil remedies under Cameroonian and international law.
                </p>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">05.</span> Payments & Settlement
                </h2>
                <p>
                  Prices are displayed before confirmation. Payments may be completed through the payment methods shown at checkout, including EataPay wallet or supported mobile-money rails. Payments include service fees, taxes, and platform commissions. EataPay wallet balances are non-transferable and subject to our internal audit protocols. A gateway error does not confirm a successful payment; users should keep their reference and contact support before retrying repeatedly.
                </p>
              </section>

              <section className="p-8 rounded-[2rem] bg-secondary/50 border">
                <h2 className="text-2xl text-foreground flex items-center gap-3 mb-4">
                  <Gavel className="size-6 text-primary" /> Service guarantee
                </h2>
                <p>We commit to clear pricing, status communication, and reasonable support for accepted requests. A service guarantee does not promise a specific arrival time or uninterrupted availability where safety, weather, network, partner capacity, or payment-gateway conditions affect operations.</p>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">06.</span> Limitation of Liability
                </h2>
                <p>
                  To the maximum extent permitted by law, EATALYFT shall not be liable for indirect or consequential damages, loss of profits, or third-party actions beyond our reasonable control. Services are provided “as is” and “as available.”
                </p>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">07.</span> Governing Law
                </h2>
                <p>
                  These Terms are governed by the laws of the Republic of Cameroon, without prejudice to mandatory international consumer protections in jurisdictions where we operate.
                </p>
              </section>

              <div className="pt-12 border-t border-border/50 text-center">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em]">Contact Legal Node</p>
                <p className="text-sm font-black text-primary mt-2">legal@eatalyft.cm • support@eatalyft.cm</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
