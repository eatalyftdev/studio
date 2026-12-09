'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import { ArrowDownLeft, ArrowUpRight, BookOpen, Coins, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getValidV2AccessToken } from '@/lib/auth-v2-client';

type Overview = {
  currency: string;
  windowDays: number;
  wallet: { creditsMinor:number; debitsMinor:number; netMovementMinor:number; transactions:number };
  verticals: Array<{serviceVertical:string;transactions:number;grossMinor:number;feesMinor:number;netMinor:number}>;
  daily: Array<{day:string;grossMinor:number;feesMinor:number;netMinor:number;transactions:number}>;
  recentLedger: Array<{id:number;transaction_id:string;direction:string;amountMinor:number;currency:string;entry_type:string;reference:string|null;service_vertical:string|null;created_at:string}>;
  busSettlement: {tickets:number;ticketFareMinor:number;platformFeeMinor:number;totalPaidMinor:number;recent:Array<{ticket_id:string;trip_id:string;agency_uid:string;passenger_uid:string;ticketFareMinor:number;platformFeeMinor:number;totalPaidMinor:number;created_at:string}>};
};

const money = (minor:number) => new Intl.NumberFormat('fr-FR',{style:'currency',currency:'XAF',maximumFractionDigits:0}).format(minor/100);
const title = (s:string) => s.replace(/[_-]/g,' ').replace(/\b\w/g,c=>c.toUpperCase());

export default function FinancialOverview() {
  const [data,setData] = useState<Overview|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const load = async () => {
    setLoading(true); setError('');
    try {
      const token = await getValidV2AccessToken();
      const response = await fetch('/api/admin/analytics/financial-overview',{credentials:'include',cache:'no-store',headers:token?{Authorization:`Bearer ${token}`}:undefined});
      if (!response.ok) throw new Error(`Request failed (${response.status})`);
      setData(await response.json());
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load financial overview'); }
    finally { setLoading(false); }
  };
  useEffect(()=>{ void load(); },[]);
  const chartData = useMemo(()=>data?.daily.map(d=>({...d,label:new Date(d.day+'T00:00:00').toLocaleDateString(undefined,{day:'2-digit',month:'short'})})) ?? [],[data]);

  return <section className="space-y-5 mt-8" aria-label="Financial and service analytics">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Financial control centre</h2><p className="text-sm text-muted-foreground">Verified MariaDB ledger activity · last 30 days · XAF</p></div>
      <Button variant="outline" size="sm" onClick={()=>void load()} disabled={loading}><RefreshCw className={`mr-2 size-4 ${loading?'animate-spin':''}`}/>Refresh</Button>
    </div>
    {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}. Confirm the MariaDB migration and admin permission are active.</div>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card><CardContent className="p-5"><div className="flex items-center justify-between text-sm text-muted-foreground"><span>Wallet credits</span><ArrowDownLeft className="size-4 text-emerald-600"/></div><p className="mt-3 text-2xl font-semibold">{loading?'—':money(data?.wallet.creditsMinor||0)}</p><p className="text-xs text-muted-foreground mt-1">Ledger credit entries</p></CardContent></Card>
      <Card><CardContent className="p-5"><div className="flex items-center justify-between text-sm text-muted-foreground"><span>Wallet debits</span><ArrowUpRight className="size-4 text-rose-600"/></div><p className="mt-3 text-2xl font-semibold">{loading?'—':money(data?.wallet.debitsMinor||0)}</p><p className="text-xs text-muted-foreground mt-1">Ledger debit entries</p></CardContent></Card>
      <Card><CardContent className="p-5"><div className="flex items-center justify-between text-sm text-muted-foreground"><span>Net wallet movement</span><Coins className="size-4 text-primary"/></div><p className="mt-3 text-2xl font-semibold">{loading?'—':money(data?.wallet.netMovementMinor||0)}</p><p className="text-xs text-muted-foreground mt-1">Credits less debits</p></CardContent></Card>
      <Card><CardContent className="p-5"><div className="flex items-center justify-between text-sm text-muted-foreground"><span>Ledger transactions</span><BookOpen className="size-4 text-primary"/></div><p className="mt-3 text-2xl font-semibold">{loading?'—':(data?.wallet.transactions||0).toLocaleString()}</p><p className="text-xs text-muted-foreground mt-1">Distinct posted activity window</p></CardContent></Card>
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      <Card><CardHeader><CardTitle>Gross volume and platform fees</CardTitle><CardDescription>Daily settled amounts from the ledger transaction headers.</CardDescription></CardHeader><CardContent className="h-[280px]">
        {chartData.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="grossFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#16a34a" stopOpacity={0.28}/><stop offset="100%" stopColor="#16a34a" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="label" tickLine={false}/><YAxis tickFormatter={v=>new Intl.NumberFormat('en',{notation:'compact'}).format(v/100)} width={55}/><Tooltip formatter={(v:any)=>money(Number(v))}/><Legend/><Area type="monotone" dataKey="grossMinor" name="Gross volume" stroke="#16a34a" fill="url(#grossFill)"/><Area type="monotone" dataKey="feesMinor" name="Platform fees" stroke="#d97706" fillOpacity={0}/></AreaChart></ResponsiveContainer> : <div className="h-full grid place-items-center text-sm text-muted-foreground">{loading?'Loading financial data…':'No settled ledger activity yet.'}</div>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Service vertical performance</CardTitle><CardDescription>Gross transaction value, separated platform fees and net settlement.</CardDescription></CardHeader><CardContent className="h-[280px]">
        {data?.verticals.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={data.verticals} layout="vertical" margin={{left:16,right:18}}><CartesianGrid strokeDasharray="3 3" horizontal={false}/><XAxis type="number" tickFormatter={v=>new Intl.NumberFormat('en',{notation:'compact'}).format(v/100)}/><YAxis type="category" dataKey="serviceVertical" width={90} tickFormatter={title}/><Tooltip formatter={(v:any)=>money(Number(v))}/><Legend/><Bar dataKey="grossMinor" name="Gross" fill="#16a34a" radius={[0,4,4,0]}/><Bar dataKey="feesMinor" name="Platform fee" fill="#d97706" radius={[0,4,4,0]}/><Bar dataKey="netMinor" name="Net" fill="#64748b" radius={[0,4,4,0]}/></BarChart></ResponsiveContainer> : <div className="h-full grid place-items-center text-sm text-muted-foreground">{loading?'Loading service metrics…':'No service-level ledger records yet.'}</div>}
      </CardContent></Card>
    </div>
    <Card><CardHeader><CardTitle>Service settlement breakdown</CardTitle><CardDescription>Ticket fares and platform fees are recorded as separate ledger legs. Bus total paid = ticket fare + 200 XAF platform fee.</CardDescription></CardHeader><CardContent>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="py-2 pr-3">Service</th><th className="py-2 pr-3 text-right">Transactions</th><th className="py-2 pr-3 text-right">Gross</th><th className="py-2 pr-3 text-right">Fees</th><th className="py-2 text-right">Net</th></tr></thead><tbody>
      {(data?.verticals||[]).map(v=><tr key={v.serviceVertical} className="border-b last:border-0"><td className="py-3 pr-3 font-medium">{title(v.serviceVertical)}</td><td className="py-3 pr-3 text-right tabular-nums">{v.transactions.toLocaleString()}</td><td className="py-3 pr-3 text-right tabular-nums">{money(v.grossMinor)}</td><td className="py-3 pr-3 text-right tabular-nums">{money(v.feesMinor)}</td><td className="py-3 text-right tabular-nums">{money(v.netMinor)}</td></tr>)}
      {!loading && !data?.verticals.length && <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">No vertical transactions recorded.</td></tr>}
      </tbody></table></div>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Bus ticket settlement</CardTitle><CardDescription>Each ticket is settled as ticket fare + separate 200 XAF platform fee = total paid. Amounts are stored in integer minor units.</CardDescription></CardHeader><CardContent>
      <div className="grid gap-3 sm:grid-cols-4 mb-5">
        <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Tickets settled</p><p className="mt-1 text-xl font-semibold">{loading?'—':(data?.busSettlement.tickets||0).toLocaleString()}</p></div>
        <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Ticket fare</p><p className="mt-1 text-xl font-semibold">{loading?'—':money(data?.busSettlement.ticketFareMinor||0)}</p></div>
        <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Platform fees</p><p className="mt-1 text-xl font-semibold">{loading?'—':money(data?.busSettlement.platformFeeMinor||0)}</p></div>
        <div className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Total paid</p><p className="mt-1 text-xl font-semibold">{loading?'—':money(data?.busSettlement.totalPaidMinor||0)}</p></div>
      </div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="py-2 pr-3">Ticket</th><th className="py-2 pr-3">Trip</th><th className="py-2 pr-3 text-right">Ticket fare</th><th className="py-2 pr-3 text-right">Platform fee</th><th className="py-2 text-right">Total paid</th></tr></thead><tbody>
      {(data?.busSettlement.recent||[]).map(row=><tr key={row.ticket_id} className="border-b last:border-0"><td className="py-3 pr-3 font-mono text-xs">{row.ticket_id}</td><td className="py-3 pr-3">{row.trip_id}</td><td className="py-3 pr-3 text-right tabular-nums">{money(row.ticketFareMinor)}</td><td className="py-3 pr-3 text-right tabular-nums">{money(row.platformFeeMinor)}</td><td className="py-3 text-right font-semibold tabular-nums">{money(row.totalPaidMinor)}</td></tr>)}
      {!loading && !data?.busSettlement.recent.length && <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">No bus tickets settled in MariaDB yet.</td></tr>}
      </tbody></table></div>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Recent ledger entries</CardTitle><CardDescription>Read-only financial audit trail; entries are immutable.</CardDescription></CardHeader><CardContent>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Reference</th><th className="py-2 pr-3">Service</th><th className="py-2 pr-3">Entry</th><th className="py-2 text-right">Amount</th></tr></thead><tbody>
      {(data?.recentLedger||[]).map((e,i)=><tr key={String(e.id)+i} className="border-b last:border-0"><td className="py-3 pr-3 whitespace-nowrap">{new Date(e.created_at).toLocaleString()}</td><td className="py-3 pr-3 font-mono text-xs">{e.reference||e.transaction_id.slice(0,12)}</td><td className="py-3 pr-3">{title(e.service_vertical||'other')}</td><td className="py-3 pr-3"><span className={e.direction==='credit'?'text-emerald-600':'text-rose-600'}>{e.direction} · {e.entry_type}</span></td><td className="py-3 text-right tabular-nums">{money(e.amountMinor)}</td></tr>)}
      {!loading && !data?.recentLedger.length && <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">No ledger entries yet.</td></tr>}
      </tbody></table></div>
    </CardContent></Card>
  </section>;
}
