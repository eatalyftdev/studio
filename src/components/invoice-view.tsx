'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { format, isValid } from 'date-fns';
import { 
    Receipt, 
    MapPin, 
    Phone, 
    Globe, 
    Mail, 
    ShieldCheck, 
    CheckCircle, 
    Clock, 
    AlertTriangle, 
    Info, 
    Printer, 
    Download,
    ChevronRight,
    QrCode,
    Bus,
    Shield
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

export type InvoiceItem = {
  description: string;
  quantity: number;
  price: number;
};

export type InvoiceData = {
  id: string;
  date: Date;
  status: string;
  type: 'Ride' | 'Food' | 'Parcel' | 'Bus' | 'Support' | 'Transaction';
  customer: {
    name: string;
    email?: string;
    phone?: string;
    address?: string;
  };
  provider?: {
    name: string;
    details?: string;
  };
  busNumber?: string;
  busClass?: 'classic' | 'vip';
  items: InvoiceItem[];
  subtotal: number;
  tax?: number;
  fees?: number;
  total: number;
  notes?: string;
  taxRate?: number;
};

const getStatusStyles = (status: string) => {
  const s = status ? status.toLowerCase() : 'unknown';
  if (['completed', 'delivered', 'used', 'paid', 'resolved'].includes(s)) 
    return { color: "text-green-500 bg-green-500/10 border-green-500/20", icon: CheckCircle };
  if (['cancelled', 'failed', 'expired', 'urgent'].includes(s)) 
    return { color: "text-primary bg-primary/10 border-primary/20", icon: AlertTriangle };
  if (['searching', 'requested', 'pending', 'open'].includes(s)) 
    return { color: "text-orange-500 bg-orange-500/10 border-orange-500/20", icon: Clock };
  return { color: "text-blue-500 bg-blue-500/10 border-blue-500/20", icon: Info };
};

export default function InvoiceView({ data }: { data: InvoiceData }) {
  const [uniqueReference, setUniqueReference] = useState('');
  useEffect(() => {
    const prefix = data.type.substring(0, 3).toUpperCase();
    const shortId = data.id.substring(0, 5).toUpperCase();
    setUniqueReference(`${prefix}-${shortId}-${Math.floor(100 + Math.random() * 900)}`);
  }, [data.id]);

  const statusStyle = getStatusStyles(data.status);
  const StatusIcon = statusStyle.icon;

  const formattedDate = useMemo(() => {
    try {
        if (!data.date || !isValid(data.date)) return 'Pending Settlement';
        return format(data.date, 'MMMM dd, yyyy • p');
    } catch (e) {
        return 'Date Unverified';
    }
  }, [data.date]);

  const handlePrint = () => {
    if (typeof window !== 'undefined') window.print();
  };

  return (
    <div className="w-full bg-background min-h-screen animate-in fade-in duration-[length:700ms]">
      <div className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border/50 px-6 py-4 flex items-center justify-between print:hidden">
        <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
                <Receipt className="text-white size-5" />
            </div>
            <div>
                <h1 className="text-sm font-black uppercase tracking-[0.2em]">Transaction Node</h1>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Ref: {uniqueReference}</p>
            </div>
        </div>
        <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="rounded-full bg-secondary/50" onClick={handlePrint}>
                <Printer size={18} />
            </Button>
            <Button variant="ghost" size="icon" className="rounded-full bg-secondary/50">
                <Download size={18} />
            </Button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto p-6 md:p-12 print:p-0">
        <div className="flex flex-col md:flex-row justify-between gap-10 mb-16">
            <div className="space-y-6">
                <div className="flex items-center gap-4">
                    <div className="size-16 bg-primary rounded-[1.5rem] flex items-center justify-center shadow-2xl shadow-primary/30">
                        <span className="text-white text-3xl font-black italic">E</span>
                    </div>
                    <div>
                        <h2 className="text-2xl font-black tracking-tighter uppercase leading-none">EATALYFT</h2>
                        <p className="text-[10px] font-bold text-primary tracking-[0.3em] uppercase mt-1.5">Horizon Technologies</p>
                    </div>
                </div>
                <div className="space-y-1 text-sm font-medium text-muted-foreground">
                    <p className="flex items-center gap-2 uppercase tracking-widest text-[10px]"><MapPin size={12} className="text-primary"/> Commercial ave, Bamenda, CM</p>
                    <p className="flex items-center gap-2 uppercase tracking-widest text-[10px]"><Phone size={12} className="text-primary"/> +237 676 998 732</p>
                    <p className="flex items-center gap-2 uppercase tracking-widest text-[10px]"><Globe size={12} className="text-primary"/> eatalyft.cm</p>
                </div>
            </div>

            <div className="text-right flex flex-col justify-end space-y-6">
                <div className="space-y-1">
                    <h2 className="text-5xl font-black text-foreground/5 uppercase tracking-tighter leading-none mb-4 select-none">CERTIFIED</h2>
                    <p className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Settlement Date</p>
                    <p className="text-sm font-bold text-foreground">{formattedDate}</p>
                </div>
                <div className="flex items-center justify-end gap-3">
                    <div className={cn("px-4 py-1.5 rounded-full border text-[10px] font-black uppercase tracking-[0.2em] flex items-center gap-2 shadow-sm", statusStyle.color)}>
                        <StatusIcon size={12} />
                        {data.status ? data.status.replace('_', ' ') : 'PENDING'}
                    </div>
                </div>
            </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 mb-16 py-12 border-y border-border/50">
            <div className="space-y-4">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em] ml-1">Billed To</span>
                <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50">
                    <h3 className="text-xl font-black uppercase tracking-tight mb-3">{data.customer.name}</h3>
                    <div className="space-y-2 text-xs font-bold text-muted-foreground uppercase tracking-widest">
                        {data.customer.email && <p className="flex items-center gap-2"><Mail size={12}/> {data.customer.email}</p>}
                        {data.customer.phone && <p className="flex items-center gap-2"><Phone size={12}/> {data.customer.phone}</p>}
                        {data.customer.address && <p className="flex items-center gap-2"><MapPin size={12} className="text-primary"/> {data.customer.address}</p>}
                    </div>
                </div>
            </div>

            <div className="space-y-4 md:text-right">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mr-1">Service Entity</span>
                <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10">
                    <h3 className="text-xl font-black uppercase tracking-tight text-primary mb-1">{data.provider?.name || 'Eatalyft Core'}</h3>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest leading-relaxed mb-4">
                        {data.provider?.details || 'System-managed automated mission execution.'}
                    </p>
                    
                    {data.type === 'Bus' && (
                        <div className="flex flex-col items-end gap-2 pt-2 border-t border-primary/10">
                            <div className="flex items-center gap-2 text-[10px] font-black uppercase text-primary">
                                <Bus size={12} /> Bus Number: {data.busNumber || 'TBD'}
                            </div>
                            <div className={cn(
                                "flex items-center gap-2 px-2 py-0.5 rounded-lg border text-[8px] font-black uppercase tracking-widest",
                                data.busClass === 'vip' ? "bg-amber-50/10 text-amber-600 border-amber-500/20" : "bg-slate-500/10 text-slate-600 border-slate-500/20"
                            )}>
                                <Shield size={10} /> {data.busClass || 'Classic'} Node
                            </div>
                        </div>
                    )}

                    <div className="mt-6 flex justify-end">
                        <div className="size-12 rounded-xl bg-background flex items-center justify-center border border-border shadow-inner">
                            <QrCode size={24} className="opacity-20" />
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div className="mb-16">
            <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mb-6 ml-1">Asset Breakdown</h3>
            <div className="overflow-x-auto">
                <table className="w-full text-left">
                    <thead>
                        <tr className="border-b-2 border-foreground">
                            <th className="py-4 text-[10px] font-black uppercase tracking-widest">Descriptor</th>
                            <th className="py-4 text-[10px] font-black uppercase tracking-widest text-center">Unit</th>
                            <th className="py-4 text-[10px] font-black uppercase tracking-widest text-right">Price</th>
                            <th className="py-4 text-[10px] font-black uppercase tracking-widest text-right">Total</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                        {data.items.map((item, index) => (
                            <tr key={index} className="group hover:bg-secondary/20 transition-colors">
                                <td className="py-6">
                                    <p className="font-black text-sm uppercase tracking-tight text-foreground">{item.description}</p>
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">{data.type} Segment</p>
                                </td>
                                <td className="py-6 text-center font-bold text-sm">{item.quantity}</td>
                                <td className="py-6 text-right font-bold text-sm">₣{item.price.toLocaleString()}</td>
                                <td className="py-6 text-right font-black text-sm">₣{(item.quantity * item.price).toLocaleString()}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>

        <div className="flex flex-col md:flex-row justify-between gap-12 mb-20">
            <div className="flex-1">
                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 relative overflow-hidden group">
                    <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-40"></div>
                    <div className="flex items-center gap-2 mb-4">
                        <ShieldCheck size={14} className="text-primary" />
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Protocol Guarantee</h4>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed font-medium italic">
                        "This transaction was synchronized via the Horizon node cluster. End-to-end security verified. Every mission supports the future of urban mobility in Cameroon."
                    </p>
                    {data.notes && (
                        <div className="mt-6 pt-6 border-t border-border/50">
                            <p className="text-[10px] font-bold text-muted-foreground leading-relaxed">
                                <span className="text-foreground">Node Logs:</span> {data.notes}
                            </p>
                        </div>
                    )}
                </div>
            </div>

            <div className="w-full md:w-80 space-y-4">
                <div className="flex justify-between items-center px-1">
                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Asset Subtotal</span>
                    <span className="font-bold text-sm text-foreground">₣{data.subtotal.toLocaleString()}</span>
                </div>
                {data.tax !== undefined && data.tax > 0 && (
                    <div className="flex justify-between items-center px-1 text-primary">
                        <span className="text-[10px] font-black uppercase tracking-widest">Platform Tax {data.taxRate ? `(${data.taxRate}%)` : ''}</span>
                        <span className="font-black text-sm">₣{data.tax.toLocaleString()}</span>
                    </div>
                )}
                {data.fees !== undefined && data.fees > 0 && (
                    <div className="flex justify-between items-center px-1">
                        <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Logistics & Insurance</span>
                        <span className="font-bold text-sm text-foreground">₣{data.fees.toLocaleString()}</span>
                    </div>
                )}
                <div className="h-px bg-foreground my-6"></div>
                <div className="flex justify-between items-end px-1">
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Final Settlement</span>
                        <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-40">Fully Authorized</span>
                    </div>
                    <span className="text-4xl font-black tracking-tighter text-foreground leading-none">₣{data.total.toLocaleString()}</span>
                </div>
            </div>
        </div>

        <div className="pt-12 border-t border-border/50 text-center space-y-4 opacity-40">
            <p className="text-[10px] font-black uppercase tracking-[0.5em] text-muted-foreground">© {new Date().getFullYear()} EATALYFT HORIZON Cluster AM-04</p>
            <div className="flex items-center justify-center gap-6">
                <span className="text-[8px] font-black uppercase tracking-widest border border-border px-2 py-0.5 rounded">Security Compliant</span>
                <span className="text-[8px] font-black uppercase tracking-widest border border-border px-2 py-0.5 rounded">GPS Synchronized</span>
                <span className="text-[8px] font-black uppercase tracking-widest border border-border px-2 py-0.5 rounded">Non-Refundable Node</span>
            </div>
        </div>
      </div>
    </div>
  );
}
