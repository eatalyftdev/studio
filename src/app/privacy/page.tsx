'use client';

import React from 'react';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { Card, CardContent } from '@/components/ui/card';
import { ShieldCheck, Lock, Globe, Database, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export default function PrivacyPolicyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteNav />
      <main className="flex-1 py-32 bg-secondary/30">
        <div className="container mx-auto max-w-4xl px-4">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-xs font-black uppercase tracking-widest mb-4">
              <ShieldCheck size={14} /> Data Protection Core
            </div>
            <h1 className="text-4xl md:text-6xl font-black font-headline text-foreground uppercase tracking-tighter">
              Privacy Policy
            </h1>
            <p className="text-muted-foreground mt-4 font-bold uppercase text-[10px] tracking-[0.3em]">
              Effective Date: {new Date().toLocaleDateString()}
            </p>
          </div>

          <Card className="border-none shadow-xl rounded-[2.5rem] overflow-hidden bg-card">
            <CardContent className="p-8 md:p-16 space-y-12 prose prose-slate max-w-none prose-headings:font-black prose-headings:uppercase prose-headings:tracking-tighter prose-p:font-medium prose-p:text-muted-foreground">
              
              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">01.</span> Introduction
                </h2>
                <p>
                  At EATALYFT, your privacy and trust are paramount. This policy explains what data we collect, how we protect it, and the legal rights you hold within our smart mobility ecosystem.
                </p>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">02.</span> Information We Collect
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                    <div className="p-6 rounded-2xl bg-secondary/50 border border-border/50">
                        <h4 className="font-black text-sm uppercase tracking-widest text-primary mb-3">Directly Provided</h4>
                        <ul className="text-xs space-y-2 list-none p-0 m-0">
                            <li>• Full Name & Identity Docs</li>
                            <li>• Email & Verified Phone</li>
                            <li>• Payment (Credit/Wallet)</li>
                            <li>• Profile Media</li>
                        </ul>
                    </div>
                    <div className="p-6 rounded-2xl bg-secondary/50 border border-border/50">
                        <h4 className="font-black text-sm uppercase tracking-widest text-primary mb-3">Automatically Synced</h4>
                        <ul className="text-xs space-y-2 list-none p-0 m-0">
                            <li>• IP Address & Device ID</li>
                            <li>• Real-time GPS Location</li>
                            <li>• Mission Logs & Crash Data</li>
                            <li>• Browser Preferences</li>
                        </ul>
                    </div>
                </div>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">03.</span> Data Retention Node
                </h2>
                <p>We retain your data based on the following synchronization schedule:</p>
                <div className="overflow-hidden rounded-2xl border border-border/50">
                    <table className="w-full text-left text-xs m-0">
                        <thead className="bg-secondary/50">
                            <tr>
                                <th className="p-4 uppercase tracking-widest font-black">Segment</th>
                                <th className="p-4 uppercase tracking-widest font-black">Retention</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            <tr>
                                <td className="p-4 font-bold">Support Threads</td>
                                <td className="p-4">3 Years</td>
                            </tr>
                            <tr>
                                <td className="p-4 font-bold">Financial Records</td>
                                <td className="p-4">7 Years</td>
                            </tr>
                            <tr>
                                <td className="p-4 font-bold">Location Telemetry</td>
                                <td className="p-4">24 Months</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
              </section>

              <section className="space-y-8">
                <div className="p-8 rounded-[2rem] bg-primary/5 border border-primary/10">
                    <div className="flex items-center gap-3 mb-4">
                        <Globe className="text-primary" />
                        <h3 className="text-xl font-black uppercase tracking-tighter m-0">GDPR Addendum (EU)</h3>
                    </div>
                    <p className="text-sm leading-relaxed">
                        Under the General Data Protection Regulation (EU) 2016/679, EU residents have the right to access, rectify, erase ("Right to be Forgotten"), and object to processing. Requests are handled within 72 hours via our dedicated privacy node.
                    </p>
                    <Badge variant="outline" className="mt-4 border-primary/20 text-primary uppercase font-black tracking-widest">Controller: EATALYFT</Badge>
                </div>

                <div className="p-8 rounded-[2rem] bg-blue-500/5 border border-blue-500/10">
                    <div className="flex items-center gap-3 mb-4">
                        <UserCheck className="text-blue-500" />
                        <h3 className="text-xl font-black uppercase tracking-tighter m-0">CCPA / CPRA (USA)</h3>
                    </div>
                    <p className="text-sm leading-relaxed">
                        California residents hold the right to know what personal data is collected, opt-out of data sales (Eatalyft does not sell personal data), and receive non-discriminatory service upon exercising rights.
                    </p>
                </div>

                <div className="p-8 rounded-[2rem] bg-emerald-500/5 border border-emerald-500/10">
                    <div className="flex items-center gap-3 mb-4">
                        <Database className="text-emerald-500" />
                        <h3 className="text-xl font-black uppercase tracking-tighter m-0">Cameroon Compliance</h3>
                    </div>
                    <p className="text-sm leading-relaxed">
                        In accordance with Law No. 2010/012 on Cybersecurity and Cybercrime, Eatalyft mirrors data locally where required and cooperates fully with the Republic of Cameroon's judicial and regulatory bodies.
                    </p>
                </div>
              </section>

              <section>
                <h2 className="text-2xl text-foreground flex items-center gap-3">
                  <span className="text-primary">04.</span> Security Protocol
                </h2>
                <p>
                  We implement end-to-end encryption (transit & rest), secure key storage, and mandatory access controls. However, no digital node is 100% immune to breach. Users agree to notify the core immediately of suspected credential loss.
                </p>
              </section>

              <div className="pt-12 border-t border-border/50 text-center">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em]">Privacy Queries</p>
                <p className="text-sm font-black text-primary mt-2">privacy@eatalyft.cm</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
