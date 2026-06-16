'use client';

import React, { useState } from 'react';
import { LifeBuoy, Send, MessageSquare, ChevronDown, ChevronUp, Loader2, CheckCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore } from '@/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { cn } from '@/lib/utils';

const FAQS = [
  { q: 'How do I get paid for my orders?', a: 'Order revenue is automatically credited to your EataPay wallet after each completed order. You can withdraw to your mobile money at any time from the Wallet section.' },
  { q: 'How long does verification take?', a: 'Shop verification typically takes 1–3 business days. Our team reviews your profile, products, and compliance before granting the verified badge.' },
  { q: 'Can I change my shop type after registration?', a: 'Yes, you can update your shop type, description, and other details from your Profile page. Changes take effect immediately.' },
  { q: 'How do I handle a dispute with a customer?', a: 'Use the Contact Support form below to report disputes. Our team will investigate and mediate within 24 hours.' },
  { q: 'What commission does EataLyft charge?', a: 'EataLyft charges a 5% commission on completed orders. This is automatically deducted from your wallet earnings.' },
];

export default function ShopSupportPage() {
  const { toast } = useToast();
  const { user } = useUser();
  const firestore = useFirestore();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [form, setForm] = useState({ subject: '', message: '' });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.subject || !form.message) { toast({ title: 'Please fill all fields', variant: 'destructive' }); return; }
    if (!firestore || !user) return;
    setSubmitting(true);
    try {
      await addDoc(collection(firestore, 'support_tickets'), {
        userId:    user.uid,
        userEmail: user.email,
        role:      'shop',
        subject:   form.subject,
        message:   form.message,
        status:    'open',
        createdAt: serverTimestamp(),
      });
      setSubmitted(true);
      setForm({ subject: '', message: '' });
      toast({ title: 'Ticket submitted!', description: 'Our support team will respond within 24 hours.' });
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-2xl mx-auto">
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Help Centre</p>
        <h1 className="text-2xl font-black tracking-tight">Support</h1>
      </div>

      {/* FAQ */}
      <Card className="border-none shadow-sm rounded-3xl">
        <CardHeader>
          <div className="flex items-center gap-2">
            <MessageSquare size={16} className="text-primary" />
            <CardTitle className="text-sm font-black uppercase tracking-widest">Frequently Asked Questions</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {FAQS.map((faq, i) => (
            <div key={i} className="border border-border/30 rounded-2xl overflow-hidden">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full flex items-center justify-between p-4 text-left hover:bg-secondary/30 transition-colors"
              >
                <span className="font-bold text-sm pr-4">{faq.q}</span>
                {openFaq === i ? <ChevronUp size={16} className="text-primary flex-shrink-0" /> : <ChevronDown size={16} className="text-muted-foreground flex-shrink-0" />}
              </button>
              {openFaq === i && (
                <div className="px-4 pb-4 text-sm text-muted-foreground font-medium leading-relaxed border-t border-border/20 pt-3">
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Contact form */}
      <Card className="border-none shadow-sm rounded-3xl">
        <CardHeader>
          <div className="flex items-center gap-2">
            <LifeBuoy size={16} className="text-primary" />
            <CardTitle className="text-sm font-black uppercase tracking-widest">Contact Support</CardTitle>
          </div>
          <p className="text-xs text-muted-foreground font-medium">We respond within 24 hours, usually much faster.</p>
        </CardHeader>
        <CardContent>
          {submitted ? (
            <div className="py-10 text-center space-y-3">
              <div className="size-16 rounded-3xl bg-green-500/10 flex items-center justify-center mx-auto">
                <CheckCircle size={32} className="text-green-500" />
              </div>
              <h3 className="font-black text-lg">Ticket Submitted!</h3>
              <p className="text-sm text-muted-foreground">Our support team will get back to you within 24 hours.</p>
              <Button variant="outline" onClick={() => setSubmitted(false)} className="rounded-2xl font-black mt-2">Submit Another</Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Subject</Label>
                <Input value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} placeholder="Brief description of your issue" className="mt-1.5 h-12 bg-secondary/50 border-none rounded-xl font-bold" />
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Message</Label>
                <Textarea value={form.message} onChange={e => setForm(f => ({ ...f, message: e.target.value }))} placeholder="Please describe your issue in detail…" rows={5} className="mt-1.5 bg-secondary/50 border-none rounded-xl font-medium resize-none" />
              </div>
              <Button type="submit" disabled={submitting} className="w-full h-13 rounded-2xl bg-primary hover:bg-red-600 text-white font-black shadow-lg shadow-primary/20">
                {submitting ? <Loader2 className="animate-spin size-5 mr-2" /> : <Send size={16} className="mr-2" />}
                Send Message
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
