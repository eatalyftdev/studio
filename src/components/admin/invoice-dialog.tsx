'use client';

import React, { useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Printer, Download, Mail, Receipt, MapPin, Phone, Globe } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

export type InvoiceItem = {
  description: string;
  quantity: number;
  price: number;
};

export type InvoiceData = {
  id: string;
  date: Date;
  status: string;
  type: 'Ride' | 'Food Order' | 'Parcel' | 'Bus Ticket';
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
  items: InvoiceItem[];
  subtotal: number;
  tax?: number;
  fees?: number;
  total: number;
  notes?: string;
};

interface InvoiceDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  data: InvoiceData | null;
}

export default function InvoiceDialog({ isOpen, onOpenChange, data }: InvoiceDialogProps) {
  const printRef = useRef<HTMLDivElement>(null);

  if (!data) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-0 gap-0 border-none bg-background sm:rounded-2xl shadow-2xl">
        <DialogHeader className="p-6 border-b bg-secondary/30 flex flex-row items-center justify-between print:hidden">
          <div>
            <DialogTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-2">
              <Receipt className="text-primary" /> Invoice Summary
            </DialogTitle>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Transaction Document Preview</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-9 gap-2 font-bold text-xs" onClick={handlePrint}>
              <Printer size={14} /> Print
            </Button>
            <Button size="sm" className="h-9 gap-2 font-bold text-xs shadow-lg shadow-primary/20">
              <Download size={14} /> Export PDF
            </Button>
          </div>
        </DialogHeader>

        <div ref={printRef} className="p-8 md:p-12 bg-white text-slate-900 font-sans print:p-0">
          {/* Invoice Header */}
          <div className="flex flex-col md:flex-row justify-between gap-8 mb-12">
            <div className="flex flex-col gap-4">
              <div className="size-16 bg-primary rounded-xl flex items-center justify-center shadow-lg">
                <span className="text-white text-3xl font-black italic">E</span>
              </div>
              <div>
                <h1 className="text-2xl font-black tracking-tighter uppercase">EATALYFT</h1>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-[0.2em] mt-1">Horizon Smart Mobility</p>
              </div>
              <div className="text-sm text-slate-500 space-y-1 mt-2">
                <p className="flex items-center gap-2"><MapPin size={14}/> Akwa, Douala, Cameroon</p>
                <p className="flex items-center gap-2"><Phone size={14}/> +237 676 998 732</p>
                <p className="flex items-center gap-2"><Globe size={14}/> www.eatalyft.cm</p>
              </div>
            </div>

            <div className="text-right flex flex-col justify-end">
              <h2 className="text-5xl font-black text-slate-200 uppercase tracking-tighter mb-4">INVOICE</h2>
              <div className="space-y-1">
                <p className="text-sm font-bold uppercase tracking-widest text-slate-400">Invoice Number</p>
                <p className="text-lg font-mono font-black text-primary">#{data.id.substring(0, 8).toUpperCase()}</p>
              </div>
              <div className="space-y-1 mt-4">
                <p className="text-sm font-bold uppercase tracking-widest text-slate-400">Date Issued</p>
                <p className="text-sm font-bold">{format(data.date, 'MMMM dd, yyyy')}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 mb-12 border-y border-slate-100 py-10">
            <div>
              <p className="text-xs font-black text-primary uppercase tracking-[0.2em] mb-4">Bill To</p>
              <h3 className="text-xl font-black mb-2">{data.customer.name}</h3>
              <div className="text-sm text-slate-500 space-y-1">
                {data.customer.email && <p className="flex items-center gap-2"><Mail size={14}/> {data.customer.email}</p>}
                {data.customer.phone && <p className="flex items-center gap-2"><Phone size={14}/> {data.customer.phone}</p>}
                {data.customer.address && <p className="flex items-center gap-2"><MapPin size={14}/> {data.customer.address}</p>}
              </div>
            </div>
            {data.provider && (
              <div className="md:text-right">
                <p className="text-xs font-black text-primary uppercase tracking-[0.2em] mb-4">Service Provider</p>
                <h3 className="text-xl font-black mb-2">{data.provider.name}</h3>
                <p className="text-sm text-slate-500">{data.provider.details}</p>
                <div className={cn(
                  "inline-flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest mt-4 border",
                  data.status === 'paid' ? "bg-green-50 text-green-600 border-green-100" : "bg-orange-50 text-orange-600 border-orange-100"
                )}>
                  {data.status}
                </div>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="mb-12">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b-2 border-slate-900">
                  <th className="py-4 text-xs font-black uppercase tracking-widest">Description</th>
                  <th className="py-4 text-xs font-black uppercase tracking-widest text-center">Qty</th>
                  <th className="py-4 text-xs font-black uppercase tracking-widest text-right">Unit Price</th>
                  <th className="py-4 text-xs font-black uppercase tracking-widest text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((item, index) => (
                  <tr key={index}>
                    <td className="py-5">
                      <p className="font-bold text-slate-900">{item.description}</p>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight mt-0.5">{data.type} Item</p>
                    </td>
                    <td className="py-5 text-center font-bold text-slate-600">{item.quantity}</td>
                    <td className="py-5 text-right font-bold text-slate-600">₣{item.price.toLocaleString()}</td>
                    <td className="py-5 text-right font-black text-slate-900">₣{(item.quantity * item.price).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary */}
          <div className="flex flex-col md:flex-row justify-between gap-12">
            <div className="flex-1">
              <div className="bg-slate-50 p-6 rounded-2xl">
                <h4 className="text-xs font-black uppercase tracking-widest mb-3 text-slate-400">Important Notes</h4>
                <p className="text-xs text-slate-500 leading-relaxed italic">
                  {data.notes || "This is a computer-generated document. No signature is required. Please keep this for your records. Eatalyft Horizon mobility services are provided by independent partners."}
                </p>
              </div>
            </div>
            <div className="w-full md:w-72 space-y-3">
              <div className="flex justify-between items-center text-sm font-bold text-slate-500">
                <span className="uppercase tracking-widest text-[10px]">Subtotal</span>
                <span>₣{data.subtotal.toLocaleString()}</span>
              </div>
              {data.tax && (
                <div className="flex justify-between items-center text-sm font-bold text-slate-500">
                  <span className="uppercase tracking-widest text-[10px]">Tax (10%)</span>
                  <span>₣{data.tax.toLocaleString()}</span>
                </div>
              )}
              {data.fees && (
                <div className="flex justify-between items-center text-sm font-bold text-slate-500">
                  <span className="uppercase tracking-widest text-[10px]">Service Fees</span>
                  <span>₣{data.fees.toLocaleString()}</span>
                </div>
              )}
              <div className="h-px bg-slate-900 my-4"></div>
              <div className="flex justify-between items-end">
                <span className="text-xs font-black uppercase tracking-[0.2em] text-primary">Total Amount</span>
                <span className="text-3xl font-black tracking-tighter text-slate-900">₣{data.total.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="mt-20 pt-8 border-t border-slate-100 text-center">
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-300">Thank you for moving with Eatalyft</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
