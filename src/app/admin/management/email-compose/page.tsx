'use client';

/**
 * Email Compose — Admin personalised email sender
 *
 * Features:
 *  • Search & select users from Firestore (extracts real name + email)
 *  • OR target a whole audience segment (All Users, Drivers, Vendors…)
 *  • Pick any saved Firestore template → variables auto-populated from user data
 *  • Full {{variable}} override panel before sending
 *  • Invoice mode with structured line-item fields
 *  • Live sandboxed HTML preview
 *  • Select any configured sender address
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import {
  useFirestore, useCollection, useMemoFirebase, useUser, useDoc,
} from '@/firebase';
import {
  collection, query, doc, getDocs, where, orderBy, limit, startAt, endAt,
} from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import {
  Mail, Send, Users, User, Search, X, ChevronDown, Eye, Code2, Variable,
  ReceiptText, PlusCircle, Trash2, Loader2, CheckCircle2, AtSign,
  Megaphone, UserCheck, Car, Truck, Utensils, Wrench, Baby, LayoutTemplate,
  AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { DEFAULT_SENDERS, type EmailSender, type CustomSenderEntry } from '@/lib/mail/types';

// ─── Types ────────────────────────────────────────────────────────────────────

type UserResult = {
  uid: string;
  email: string;      // stored email (shown for identification)
  sendEmail: string;  // derived @eatalyft.cm address (used for sending)
  name: string;
  role: string;
  photoURL?: string;
};

type InvoiceItem = { description: string; qty: string; unitPrice: string };

type AudienceSegment = {
  key: string;
  label: string;
  icon: React.ElementType;
  color: string;
};

type EmailTemplate = {
  id: string;
  name?: string;
  subject: string;
  category?: string;
  fromSender?: string;
  htmlContent: string;
  updatedAt?: any;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const AUDIENCE_SEGMENTS: AudienceSegment[] = [
  { key: 'users',    label: 'All Users',    icon: Users,   color: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
  { key: 'drivers',  label: 'All Drivers',  icon: Car,     color: 'bg-primary/10 text-primary border-primary/20' },
  { key: 'vendors',  label: 'All Vendors',  icon: Utensils,color: 'bg-green-500/10 text-green-600 border-green-500/20' },
  { key: 'agents',   label: 'All Agents',   icon: Truck,   color: 'bg-orange-500/10 text-orange-600 border-orange-500/20' },
  { key: 'handymen', label: 'Technicians',  icon: Wrench,  color: 'bg-slate-500/10 text-slate-600 border-slate-500/20' },
  { key: 'nannies',  label: 'Caregivers',   icon: Baby,    color: 'bg-pink-500/10 text-pink-600 border-pink-500/20' },
];

const SENDER_OPTIONS = Object.entries(DEFAULT_SENDERS).map(([key, val]) => ({
  value: key,
  label: `${key}@eatalyft.cm`,
  description: val.description,
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────

function extractVariables(html: string): string[] {
  const m = html.match(/\{\{(\w+)\}\}/g) || [];
  return [...new Set(m.map(s => s.replace(/[{}]/g, '')))];
}

function applyPreview(html: string, vars: Record<string, string>): string {
  return html.replace(/\{\{(\w+)\}\}/g, (_, k) =>
    k in vars ? vars[k]
      : `<span style="background:#fef3c7;color:#92400e;padding:1px 4px;border-radius:3px;font-size:10px">{{${k}}}</span>`
  );
}

/**
 * Derives an @eatalyft.cm email address from a user's display name or UID.
 * If the stored email already ends with @eatalyft.cm, use it directly.
 */
function deriveEatalyftEmail(storedEmail: string, name: string, uid: string): string {
  if (storedEmail && storedEmail.toLowerCase().endsWith('@eatalyft.cm')) return storedEmail.toLowerCase();
  const sanitized = name
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join('.');
  return `${sanitized || uid.slice(0, 8)}@eatalyft.cm`;
}

// Role icon badge
function RoleBadge({ role }: { role: string }) {
  const map: Record<string, { icon: React.ElementType; color: string }> = {
    user:     { icon: User,    color: 'text-blue-500 bg-blue-500/10' },
    driver:   { icon: Car,     color: 'text-primary bg-primary/10' },
    vendor:   { icon: Utensils,color: 'text-green-500 bg-green-500/10' },
    agent:    { icon: Truck,   color: 'text-orange-500 bg-orange-500/10' },
    handyman: { icon: Wrench,  color: 'text-slate-500 bg-slate-500/10' },
    nanny:    { icon: Baby,    color: 'text-pink-500 bg-pink-500/10' },
  };
  const meta = map[role] || { icon: User, color: 'text-muted-foreground bg-secondary' };
  const Icon = meta.icon;
  return (
    <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[8px] font-black uppercase', meta.color)}>
      <Icon size={8} /> {role}
    </span>
  );
}

// ─── User search component ─────────────────────────────────────────────────────

// All Firestore collections that hold sendable users
const SEARCHABLE_COLLECTIONS: { col: string; role: string }[] = [
  { col: 'users',     role: 'user' },
  { col: 'drivers',   role: 'driver' },
  { col: 'vendors',   role: 'vendor' },
  { col: 'agencies',  role: 'agent' },
  { col: 'handymen',  role: 'handyman' },
  { col: 'nannies',   role: 'nanny' },
];

function UserSearch({
  onSelect,
  selected,
}: {
  onSelect: (u: UserResult) => void;
  selected: UserResult[];
}) {
  const firestore = useFirestore();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<UserResult[]>([]);
  const [searching, setSearching] = useState(false);
  const timeoutRef = useRef<any>(null);

  const search = useCallback(async (term: string) => {
    if (!firestore || term.length < 2) { setResults([]); return; }
    setSearching(true);
    try {
      const termLc = term.toLowerCase();

      // Build queries across ALL role collections — 2 per collection (email + name)
      const allQueries = SEARCHABLE_COLLECTIONS.flatMap(({ col }) => [
        getDocs(query(
          collection(firestore, col),
          orderBy('email'), startAt(termLc), endAt(termLc + '\uf8ff'), limit(6)
        )),
        getDocs(query(
          collection(firestore, col),
          orderBy('displayName'), startAt(term), endAt(term + '\uf8ff'), limit(6)
        )),
      ]);

      const snaps = await Promise.all(allQueries);

      const map = new Map<string, UserResult>();
      snaps.forEach((snap, idx) => {
        const colIdx = Math.floor(idx / 2);
        const { col, role } = SEARCHABLE_COLLECTIONS[colIdx];
        snap.docs.forEach(d => {
          if (map.has(d.id)) return;
          const data = d.data();
          const storedEmail = data.email || '';
          const name = data.displayName ||
            `${data.firstName || ''} ${data.lastName || ''}`.trim() ||
            storedEmail.split('@')[0] ||
            d.id.slice(0, 8);
          const sendEmail = deriveEatalyftEmail(storedEmail, name, d.id);
          const resolvedRole = data.role || role;
          map.set(d.id, {
            uid: d.id,
            email: storedEmail,
            sendEmail,
            name,
            role: resolvedRole,
            photoURL: data.photoURL,
          });
        });
      });

      setResults(
        [...map.values()]
          .filter(u => !selected.find(s => s.uid === u.uid))
          .slice(0, 12)
      );
    } catch (err) {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }, [firestore, selected]);

  const handleInput = (val: string) => {
    setQ(val);
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => search(val), 300);
  };

  return (
    <div className="relative">
      <div className="flex items-center h-12 bg-secondary/50 rounded-xl px-4 gap-2">
        {searching ? <Loader2 size={14} className="text-muted-foreground animate-spin shrink-0" />
                   : <Search size={14} className="text-muted-foreground shrink-0" />}
        <input
          className="flex-1 bg-transparent text-sm font-medium outline-none placeholder:text-muted-foreground"
          placeholder="Search by name or email — all roles…"
          value={q}
          onChange={e => handleInput(e.target.value)}
        />
        {q && <button onClick={() => { setQ(''); setResults([]); }}><X size={12} className="text-muted-foreground" /></button>}
      </div>
      {results.length > 0 && (
        <div className="absolute top-14 left-0 right-0 z-50 rounded-2xl border border-border/50 bg-card shadow-2xl overflow-hidden max-h-80 overflow-y-auto">
          {results.map(u => (
            <button
              key={u.uid}
              onClick={() => { onSelect(u); setQ(''); setResults([]); }}
              className="w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary transition-colors text-left"
            >
              <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-black text-xs shrink-0">
                {u.name[0]?.toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm truncate">{u.name}</p>
                {/* Show stored email for identification */}
                {u.email && (
                  <p className="text-[10px] text-muted-foreground truncate opacity-70">{u.email}</p>
                )}
                {/* Show the send address (derived @eatalyft.cm) if different */}
                {u.sendEmail !== u.email && (
                  <p className="text-[9px] text-primary font-bold truncate flex items-center gap-1">
                    <AtSign size={7} /> {u.sendEmail}
                  </p>
                )}
              </div>
              <RoleBadge role={u.role} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Invoice builder ──────────────────────────────────────────────────────────

function InvoiceBuilder({
  invoice,
  onChange,
}: {
  invoice: any;
  onChange: (v: any) => void;
}) {
  const set = (k: string, v: string) => onChange({ ...invoice, [k]: v });
  const setItem = (i: number, k: keyof InvoiceItem, v: string) => {
    const items = [...(invoice.items || [])];
    items[i] = { ...items[i], [k]: v };
    onChange({ ...invoice, items });
  };
  const addItem = () => onChange({ ...invoice, items: [...(invoice.items || []), { description: '', qty: '1', unitPrice: '' }] });
  const removeItem = (i: number) => onChange({ ...invoice, items: invoice.items.filter((_: any, idx: number) => idx !== i) });

  const total = (invoice.items || []).reduce((sum: number, item: InvoiceItem) => {
    return sum + (parseFloat(item.qty || '0') * parseFloat(item.unitPrice || '0'));
  }, 0);

  return (
    <div className="space-y-5 p-5 rounded-2xl bg-secondary/30 border border-border/50">
      <div className="flex items-center gap-2 mb-1">
        <ReceiptText size={14} className="text-primary" />
        <span className="text-[10px] font-black uppercase tracking-widest text-primary">Invoice Fields</span>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1 block">Reference #</label>
          <Input value={invoice.reference || ''} onChange={e => set('reference', e.target.value)}
            placeholder="INV-2026-001" className="h-10 rounded-xl bg-secondary/50 border-none text-xs font-bold" />
        </div>
        <div>
          <label className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1 block">Service</label>
          <Input value={invoice.service || ''} onChange={e => set('service', e.target.value)}
            placeholder="Ride Booking" className="h-10 rounded-xl bg-secondary/50 border-none text-xs font-bold" />
        </div>
        <div>
          <label className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1 block">Total Amount (₣)</label>
          <Input value={invoice.amount || ''} onChange={e => set('amount', e.target.value)}
            placeholder="5000" className="h-10 rounded-xl bg-secondary/50 border-none text-xs font-bold" />
        </div>
        <div>
          <label className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1 block">Due Date</label>
          <Input type="date" value={invoice.dueDate || ''} onChange={e => set('dueDate', e.target.value)}
            className="h-10 rounded-xl bg-secondary/50 border-none text-xs font-bold" />
        </div>
        <div className="col-span-2">
          <label className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1 block">Billing Address</label>
          <Input value={invoice.address || ''} onChange={e => set('address', e.target.value)}
            placeholder="123 Main St, Yaoundé, Cameroon" className="h-10 rounded-xl bg-secondary/50 border-none text-xs font-bold" />
        </div>
      </div>

      {/* Line items */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <label className="text-[9px] font-black uppercase tracking-widest opacity-60">Line Items</label>
          <button onClick={addItem} className="flex items-center gap-1 text-[9px] font-black uppercase text-primary hover:underline">
            <PlusCircle size={10} /> Add item
          </button>
        </div>
        <div className="space-y-2">
          {(invoice.items || []).map((item: InvoiceItem, i: number) => (
            <div key={i} className="flex items-center gap-2">
              <Input value={item.description} onChange={e => setItem(i, 'description', e.target.value)}
                placeholder="Description" className="flex-1 h-9 rounded-xl bg-secondary/50 border-none text-xs" />
              <Input value={item.qty} onChange={e => setItem(i, 'qty', e.target.value)}
                placeholder="Qty" className="w-16 h-9 rounded-xl bg-secondary/50 border-none text-xs text-center" />
              <Input value={item.unitPrice} onChange={e => setItem(i, 'unitPrice', e.target.value)}
                placeholder="₣ Price" className="w-24 h-9 rounded-xl bg-secondary/50 border-none text-xs" />
              <button onClick={() => removeItem(i)} className="text-destructive hover:opacity-70"><Trash2 size={12} /></button>
            </div>
          ))}
          {(invoice.items || []).length === 0 && (
            <div className="text-center py-3 text-[10px] text-muted-foreground opacity-50">No items yet — click Add Item</div>
          )}
        </div>
        {total > 0 && (
          <div className="mt-3 flex justify-end">
            <div className="bg-primary/10 rounded-xl px-4 py-2 text-right">
              <p className="text-[8px] font-black uppercase text-primary/70">Calculated Total</p>
              <p className="text-lg font-black text-primary">₣{total.toLocaleString()}</p>
            </div>
          </div>
        )}
      </div>

      <div>
        <label className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1 block">Notes</label>
        <Textarea value={invoice.notes || ''} onChange={e => set('notes', e.target.value)}
          rows={2} placeholder="Payment instructions, terms…"
          className="rounded-xl bg-secondary/50 border-none text-xs resize-none" />
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function EmailComposePage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const { data: user } = useUser();

  // ── Recipients ────────────────────────────────────────────────────────────
  const [recipientMode, setRecipientMode] = useState<'search' | 'audience'>('search');
  const [selectedUsers, setSelectedUsers] = useState<UserResult[]>([]);
  const [audience, setAudience] = useState<string>('');

  // ── Content ───────────────────────────────────────────────────────────────
  const [templateId, setTemplateId] = useState('');
  const [subject, setSubject] = useState('');
  const [fromSender, setFromSender] = useState<string>('noreply');
  const [extraVars, setExtraVars] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<'vars' | 'preview'>('vars');

  // ── Invoice ───────────────────────────────────────────────────────────────
  const [invoiceMode, setInvoiceMode] = useState(false);
  const [invoice, setInvoice] = useState<any>({ items: [] });

  // ── State ─────────────────────────────────────────────────────────────────
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sent: number; failed: number; total: number } | null>(null);

  // ── Load templates ────────────────────────────────────────────────────────
  const tplQuery = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'system/settings/email_templates')) : null,
    [firestore]
  );
  const { data: templates } = useCollection<EmailTemplate>(tplQuery);
  const filteredTemplates = templates?.filter(t => t.id !== '_init') || [];

  // ── Load senders config ───────────────────────────────────────────────────
  const sendersRef = useMemoFirebase(
    () => firestore ? doc(firestore, 'system/settings/email', 'senders') : null,
    [firestore]
  );
  const customSendersRef = useMemoFirebase(
    () => firestore ? doc(firestore, 'system/settings/email', 'custom_senders') : null,
    [firestore]
  );
  const { data: storedSenders } = useDoc<any>(sendersRef);
  const { data: storedCustomSenders } = useDoc<any>(customSendersRef);

  // Build final senders list (defaults merged with Firestore overrides + custom)
  const allSenders = React.useMemo(() => {
    const builtIn = Object.entries(DEFAULT_SENDERS).map(([key, def]) => ({
      value: key,
      label: `${key}@eatalyft.cm`,
      displayName: storedSenders?.[key]?.displayName || def.displayName,
      active: storedSenders?.[key]?.active ?? def.active,
      isCustom: false,
    })).filter(s => s.active);

    const custom: typeof builtIn = ((storedCustomSenders?.entries || []) as CustomSenderEntry[])
      .filter(s => s.active)
      .map(s => ({
        value: s.email,
        label: s.email,
        displayName: s.displayName,
        active: true,
        isCustom: true,
      }));

    return [...builtIn, ...custom];
  }, [storedSenders, storedCustomSenders]);

  // ── Active template HTML ──────────────────────────────────────────────────
  const activeTemplate = filteredTemplates.find(t => t.id === templateId) || null;
  const templateHtml   = activeTemplate?.htmlContent || '';

  // Auto-set from sender and subject from template
  useEffect(() => {
    if (activeTemplate) {
      if (activeTemplate.fromSender) setFromSender(activeTemplate.fromSender);
      if (activeTemplate.subject && !subject) setSubject(activeTemplate.subject);
    }
  }, [activeTemplate]);

  // ── Variables ─────────────────────────────────────────────────────────────
  const detectedVars = React.useMemo(() => extractVariables(templateHtml), [templateHtml]);

  // Build a preview variable map (uses first selected user's data, or placeholders)
  const previewVars: Record<string, string> = React.useMemo(() => {
    const now = new Date();
    const base: Record<string, string> = {
      name:      selectedUsers[0]?.name      || 'Jean-Pierre Fotso',
      firstName: selectedUsers[0]?.name?.split(' ')[0] || 'Jean-Pierre',
      email:     selectedUsers[0]?.sendEmail || selectedUsers[0]?.email || 'user@eatalyft.cm',
      year:      String(now.getFullYear()),
      date:      now.toLocaleDateString('en-GB'),
      // invoice defaults for preview
      invoiceReference: invoice.reference || 'INV-2026-001',
      invoiceService:   invoice.service   || 'Ride Booking',
      invoiceAmount:    invoice.amount    || '5000',
      invoiceAddress:   invoice.address   || '123 Main St, Yaoundé',
      invoiceDueDate:   invoice.dueDate   || '',
      invoiceNotes:     invoice.notes     || '',
      invoiceItems:     (invoice.items||[]).map((it: any) => `${it.description} × ${it.qty}`).join(' | ') || 'Sample item × 1',
    };
    return { ...base, ...extraVars };
  }, [selectedUsers, invoice, extraVars]);

  const recipientCount = recipientMode === 'audience'
    ? (audience ? '(all ' + audience + ')' : 'none selected')
    : `${selectedUsers.length} user${selectedUsers.length !== 1 ? 's' : ''}`;

  // ── Send handler ──────────────────────────────────────────────────────────
  const handleSend = async () => {
    if (!user) return;
    if (!templateId) { toast({ title: 'Select a Template', variant: 'destructive' }); return; }
    if (!subject)    { toast({ title: 'Enter a Subject', variant: 'destructive' }); return; }
    if (recipientMode === 'search' && selectedUsers.length === 0) {
      toast({ title: 'Select at least one recipient', variant: 'destructive' }); return;
    }
    if (recipientMode === 'audience' && !audience) {
      toast({ title: 'Select an audience segment', variant: 'destructive' }); return;
    }

    setSending(true);
    setResult(null);

    try {
      const token = await (user as any).getIdToken();
      const body: any = {
        templateId,
        subject,
        from: fromSender,
        extraVars,
      };
      if (recipientMode === 'search') {
        // Pass name + derived @eatalyft.cm send address directly — avoids
        // re-lookup since users can come from different collections (drivers, vendors…)
        body.rawRecipients = selectedUsers.map(u => ({
          email: u.sendEmail,
          name:  u.name,
        }));
      } else {
        body.audience = audience;
      }
      if (invoiceMode) {
        body.invoice = invoice;
      }

      const res = await fetch('/api/email/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Send failed');

      setResult(data);
      toast({
        title: `Sent ${data.sent} of ${data.total}`,
        description: data.failed > 0 ? `${data.failed} failed — check Email Registry` : 'All delivered successfully.',
      });
    } catch (err: any) {
      toast({ title: 'Send Failed', description: err.message, variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-700">

      {/* Header */}
      <div className="flex items-center gap-4">
        <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
          <Mail size={28} />
        </div>
        <div>
          <h2 className="text-3xl font-black uppercase tracking-tighter">Email Composer</h2>
          <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Send personalised emails with real user data from Firestore</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

        {/* ── LEFT: Compose form ─────────────────────────────────────────── */}
        <div className="xl:col-span-7 space-y-5">

          {/* 1 — Recipients */}
          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 px-6 py-5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                  <Users size={14} className="text-primary" /> Recipients
                </CardTitle>
                <div className="flex items-center gap-1 bg-secondary/60 rounded-xl p-1">
                  {(['search', 'audience'] as const).map(m => (
                    <button
                      key={m}
                      onClick={() => { setRecipientMode(m); setSelectedUsers([]); setAudience(''); }}
                      className={cn(
                        'text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg transition-all',
                        recipientMode === m ? 'bg-card shadow text-foreground' : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {m === 'search' ? 'Specific Users' : 'Audience'}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              {recipientMode === 'search' ? (
                <>
                  <UserSearch
                    onSelect={u => setSelectedUsers(prev => prev.find(p => p.uid === u.uid) ? prev : [...prev, u])}
                    selected={selectedUsers}
                  />
                  {selectedUsers.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {selectedUsers.map(u => (
                        <div key={u.uid} className="flex items-center gap-2 bg-secondary rounded-xl pl-3 pr-2 py-2">
                          <div className="size-6 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-black text-[9px]">
                            {u.name[0]?.toUpperCase()}
                          </div>
                          <div>
                            <p className="text-[10px] font-black leading-none">{u.name}</p>
                            {/* Real stored email — for identification */}
                            {u.email && (
                              <p className="text-[8px] text-muted-foreground leading-none mt-0.5">{u.email}</p>
                            )}
                            {/* Derived @eatalyft.cm send address */}
                            <p className="text-[8px] text-primary font-bold leading-none mt-0.5 flex items-center gap-0.5">
                              <AtSign size={6} />{u.sendEmail}
                            </p>
                          </div>
                          <button onClick={() => setSelectedUsers(prev => prev.filter(p => p.uid !== u.uid))}
                            className="ml-1 text-muted-foreground hover:text-destructive transition-colors">
                            <X size={10} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {selectedUsers.length === 0 && (
                    <p className="text-[10px] text-muted-foreground opacity-50 font-bold uppercase text-center py-2">
                      Search above — names and emails pulled live from Firestore
                    </p>
                  )}
                </>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {AUDIENCE_SEGMENTS.map(seg => (
                    <button
                      key={seg.key}
                      onClick={() => setAudience(prev => prev === seg.key ? '' : seg.key)}
                      className={cn(
                        'flex items-center gap-2 p-3 rounded-2xl border-2 transition-all text-left',
                        audience === seg.key
                          ? `${seg.color} border-current shadow-sm`
                          : 'border-border/50 hover:border-primary/20 bg-card'
                      )}
                    >
                      <seg.icon size={16} />
                      <span className="text-[10px] font-black uppercase tracking-tight">{seg.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2 — Template & Sender */}
          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 px-6 py-5">
              <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                <LayoutTemplate size={14} className="text-primary" /> Template & Sender
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              {/* Template selector */}
              <div>
                <label className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-2 block">Choose Template</label>
                {filteredTemplates.length === 0 ? (
                  <div className="rounded-xl bg-secondary/30 border border-dashed border-border p-5 text-center">
                    <LayoutTemplate size={20} className="mx-auto opacity-20 mb-2" />
                    <p className="text-[10px] font-bold uppercase text-muted-foreground opacity-60">No templates yet.</p>
                    <a href="/admin/management/email-templates" className="text-[10px] font-black text-primary hover:underline mt-1 block">
                      Open Template Builder →
                    </a>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 max-h-56 overflow-y-auto pr-1">
                    {filteredTemplates.map(t => (
                      <button
                        key={t.id}
                        onClick={() => setTemplateId(prev => prev === t.id ? '' : t.id)}
                        className={cn(
                          'flex items-center gap-3 p-3 rounded-2xl border-2 transition-all text-left',
                          templateId === t.id
                            ? 'border-primary/40 bg-primary/5 shadow-sm'
                            : 'border-border/50 hover:border-primary/20 bg-card'
                        )}
                      >
                        <div className={cn('size-8 rounded-lg flex items-center justify-center shrink-0',
                          templateId === t.id ? 'bg-primary text-white' : 'bg-secondary text-primary')}>
                          <Mail size={14} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-black text-xs truncate">{t.name || t.id}</p>
                          <p className="text-[9px] text-muted-foreground truncate opacity-60">{t.subject}</p>
                        </div>
                        {t.category && (
                          <Badge variant="outline" className="text-[7px] font-black uppercase h-4 shrink-0">{t.category}</Badge>
                        )}
                        {templateId === t.id && <CheckCircle2 size={14} className="text-primary shrink-0" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Subject */}
              <div>
                <label className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1.5 block">Email Subject</label>
                <Input
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                  placeholder="Your {{name}}, here's your update…"
                  className="h-12 rounded-xl bg-secondary/50 border-none font-bold"
                />
                <p className="text-[9px] opacity-50 mt-1">{'{{name}}'}, {'{{firstName}}'} etc. will be replaced with the user's real data</p>
              </div>

              {/* From sender */}
              <div>
                <label className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1.5 block">Send From</label>
                <Select value={fromSender} onValueChange={setFromSender}>
                  <SelectTrigger className="h-12 rounded-xl bg-secondary/50 border-none font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allSenders.filter(s => !s.isCustom).length > 0 && (
                      <div className="px-2 py-1.5">
                        <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-50">System Aliases</p>
                      </div>
                    )}
                    {allSenders.filter(s => !s.isCustom).map(s => (
                      <SelectItem key={s.value} value={s.value}>
                        <span className="font-bold">{s.label}</span>
                        <span className="text-muted-foreground ml-2 text-xs">— {s.displayName}</span>
                      </SelectItem>
                    ))}
                    {allSenders.filter(s => s.isCustom).length > 0 && (
                      <div className="px-2 py-1.5 mt-1 border-t border-border/30">
                        <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-50">Custom Addresses</p>
                      </div>
                    )}
                    {allSenders.filter(s => s.isCustom).map(s => (
                      <SelectItem key={s.value} value={s.value}>
                        <span className="font-mono font-bold text-xs">{s.label}</span>
                        <span className="text-muted-foreground ml-2 text-xs">— {s.displayName}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* 3 — Invoice toggle */}
          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 px-6 py-5">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                  <ReceiptText size={14} className="text-primary" /> Invoice Mode
                </CardTitle>
                <div className="flex items-center gap-3">
                  <span className="text-[9px] font-bold uppercase opacity-60">{invoiceMode ? 'Enabled' : 'Disabled'}</span>
                  <Switch checked={invoiceMode} onCheckedChange={setInvoiceMode} />
                </div>
              </div>
              {!invoiceMode && (
                <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-widest opacity-50 mt-1">
                  Enable to add invoice reference, line items, billing address and amounts
                </p>
              )}
            </CardHeader>
            {invoiceMode && (
              <CardContent className="p-6">
                <InvoiceBuilder invoice={invoice} onChange={setInvoice} />
              </CardContent>
            )}
          </Card>
        </div>

        {/* ── RIGHT: Variables + Preview + Send ──────────────────────────── */}
        <div className="xl:col-span-5 space-y-5 xl:sticky xl:top-24">

          {/* Variables & preview */}
          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 px-6 py-5">
              <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                <Eye size={14} className="text-primary" /> Preview & Variables
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <Tabs value={activeTab} onValueChange={v => setActiveTab(v as any)}>
                <TabsList className="w-full bg-secondary/40 h-10 p-1 rounded-2xl mb-4">
                  <TabsTrigger value="vars" className="flex-1 rounded-xl font-black text-[9px] uppercase tracking-widest h-8 data-[state=active]:bg-card data-[state=active]:shadow gap-1">
                    <Variable size={10} /> Variables
                  </TabsTrigger>
                  <TabsTrigger value="preview" className="flex-1 rounded-xl font-black text-[9px] uppercase tracking-widest h-8 data-[state=active]:bg-card data-[state=active]:shadow gap-1">
                    <Eye size={10} /> Preview
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="vars">
                  {!templateId ? (
                    <div className="py-8 text-center space-y-2">
                      <Variable size={28} className="mx-auto opacity-20" />
                      <p className="text-[10px] font-bold uppercase opacity-50">Select a template to see variables</p>
                    </div>
                  ) : detectedVars.length === 0 ? (
                    <div className="py-8 text-center space-y-2">
                      <CheckCircle2 size={28} className="mx-auto text-green-500 opacity-60" />
                      <p className="text-[10px] font-bold uppercase opacity-50">No variables in this template</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        {/* Auto-populated system vars — read-only */}
                        {['name','firstName','lastName','email','phone','role','year','date'].filter(v => detectedVars.includes(v)).map(v => (
                          <div key={v} className="space-y-1">
                            <label className="text-[8px] font-black uppercase tracking-widest flex items-center gap-1">
                              <span className="size-3 rounded bg-green-500/20 text-green-600 flex items-center justify-center text-[6px] font-black">A</span>
                              {'{{'}{v}{'}}'}
                            </label>
                            <div className="h-8 rounded-lg bg-green-500/10 border border-green-500/20 px-2 flex items-center">
                              <span className="text-[10px] font-bold text-green-700 truncate">{previewVars[v] || '—'}</span>
                            </div>
                          </div>
                        ))}
                        {/* Custom vars — editable */}
                        {detectedVars.filter(v => !['name','firstName','lastName','email','phone','role','year','date',
                          'invoiceReference','invoiceService','invoiceAmount','invoiceAddress','invoiceDueDate','invoiceNotes','invoiceItems'].includes(v)).map(v => (
                          <div key={v} className="space-y-1">
                            <label className="text-[8px] font-black uppercase tracking-widest">{'{{'}{v}{'}}'}</label>
                            <Input
                              value={extraVars[v] || ''}
                              onChange={e => setExtraVars(prev => ({ ...prev, [v]: e.target.value }))}
                              placeholder={`value for ${v}`}
                              className="h-8 rounded-lg bg-secondary/50 border-none text-[10px] font-medium"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="rounded-xl bg-green-500/5 border border-green-500/20 p-3">
                        <p className="text-[8px] font-black uppercase text-green-700">
                          <span className="size-3 rounded bg-green-500/30 inline-flex items-center justify-center text-[6px] mr-1">A</span>
                          Auto-filled from Firestore — unique per recipient
                        </p>
                      </div>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="preview">
                  {!templateId ? (
                    <div className="py-8 text-center space-y-2">
                      <Eye size={28} className="mx-auto opacity-20" />
                      <p className="text-[10px] font-bold uppercase opacity-50">Select a template to preview</p>
                    </div>
                  ) : (
                    <iframe
                      srcDoc={applyPreview(templateHtml, previewVars)}
                      className="w-full rounded-2xl border border-border/50 bg-white"
                      style={{ height: 500 }}
                      sandbox="allow-same-origin"
                      title="Email Preview"
                    />
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Send summary + button */}
          <Card className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardContent className="p-6 space-y-4">
              {/* Summary */}
              <div className="rounded-2xl bg-secondary/30 border border-border/50 divide-y divide-border/30">
                {[
                  { label: 'Recipients', value: recipientCount },
                  { label: 'Template', value: activeTemplate?.name || activeTemplate?.id || '—' },
                  { label: 'Subject', value: subject || '—' },
                  { label: 'From', value: allSenders.find(s => s.value === fromSender)?.label || `${fromSender}@eatalyft.cm` },
                  { label: 'Invoice', value: invoiceMode ? `₣${invoice.amount || '0'}` : 'Off' },
                ].map(row => (
                  <div key={row.label} className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-[9px] font-black uppercase tracking-widest opacity-50">{row.label}</span>
                    <span className="text-[10px] font-bold truncate max-w-[60%] text-right">{row.value}</span>
                  </div>
                ))}
              </div>

              {result && (
                <div className={cn(
                  'rounded-2xl p-4 flex items-center gap-3',
                  result.failed > 0 ? 'bg-yellow-500/10 border border-yellow-500/20' : 'bg-green-500/10 border border-green-500/20'
                )}>
                  {result.failed > 0 ? <AlertCircle size={18} className="text-yellow-600 shrink-0" /> : <CheckCircle2 size={18} className="text-green-600 shrink-0" />}
                  <div>
                    <p className="font-black text-sm">{result.sent} sent, {result.failed} failed</p>
                    <p className="text-[9px] opacity-60 font-bold uppercase">of {result.total} total recipients</p>
                  </div>
                </div>
              )}

              <Button
                onClick={handleSend}
                disabled={sending || !templateId || !subject}
                className="w-full h-14 rounded-2xl font-black uppercase tracking-[0.15em] text-[11px] shadow-xl shadow-primary/20 gap-2"
              >
                {sending
                  ? <><Loader2 size={16} className="animate-spin" /> Sending…</>
                  : <><Send size={16} /> Send Email{recipientMode === 'audience' && audience ? ` to all ${audience}` : selectedUsers.length > 1 ? ` (${selectedUsers.length})` : ''}</>
                }
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
