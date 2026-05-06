'use client';

/**
 * EL-Registry — Admin view of /auth_index and /counters/sequences.
 * Shows every role's custom UID → auth uid mapping and the current
 * sequence counters so admins can audit the EL-schema at a glance.
 */

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useCollection, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { ShieldCheck, Hash, RefreshCw } from 'lucide-react';

type IndexEntry = {
  id:         string;
  auth_uid:   string;
  custom_uid: string;
  role:       string;
  collection: string;
  status:     string;
};

const ROLE_COLOR: Record<string, string> = {
  driver:      'text-blue-600 bg-blue-500/10 border-blue-500/30',
  handyman:    'text-orange-600 bg-orange-500/10 border-orange-500/30',
  dispatcher:  'text-purple-600 bg-purple-500/10 border-purple-500/30',
  sub_agent:   'text-cyan-600 bg-cyan-500/10 border-cyan-500/30',
  agency:      'text-indigo-600 bg-indigo-500/10 border-indigo-500/30',
  accountant:  'text-emerald-600 bg-emerald-500/10 border-emerald-500/30',
  customer:    'text-pink-600 bg-pink-500/10 border-pink-500/30',
  admin:       'text-red-600 bg-red-500/10 border-red-500/30',
};

const PREFIXES = ['DRV','HMN','DSP','SAG','ACC','AGN','CST','ADM','TXN','ORD','RDE','DLV'];

export default function ELRegistryPage() {
  const firestore = useFirestore();

  const indexQ = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'auth_index')) : null,
    [firestore],
  );
  const seqRef = useMemoFirebase(
    () => firestore ? doc(firestore, 'counters', 'sequences') : null,
    [firestore],
  );

  const { data: entries,   isLoading: indexLoading } = useCollection<IndexEntry>(indexQ);
  const { data: sequences, isLoading: seqLoading }   = useDoc<Record<string, number>>(seqRef);

  if (indexLoading || seqLoading) return <LoadingSpinner />;

  const list = (entries || []).filter(e => e.id !== '_init');

  const byRole: Record<string, number> = {};
  list.forEach(e => { byRole[e.role] = (byRole[e.role] || 0) + 1; });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight flex items-center gap-2"><ShieldCheck size={22} /> EL-Registry</h1>
        <p className="text-sm text-muted-foreground">Auth index mapping and sequence counters for the EL-schema custom UID system.</p>
      </div>

      {/* Sequence counters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Hash size={18} /> Sequence Counters</CardTitle>
          <CardDescription>Current next-sequence value per role prefix stored in /counters/sequences.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-4 gap-3">
            {PREFIXES.map(p => (
              <div key={p} className="rounded-xl bg-secondary/40 border border-border/50 p-3">
                <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">EL-{p}</p>
                <p className="text-2xl font-black tracking-tight mt-1">{sequences?.[p] ?? 0}</p>
                <p className="text-[10px] text-muted-foreground">issued</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Auth index summary */}
      <Card>
        <CardHeader>
          <CardTitle>Auth Index — Role Distribution</CardTitle>
          <CardDescription>{list.length} mapped accounts in /auth_index</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2 mb-4">
            {Object.entries(byRole).map(([role, count]) => (
              <Badge key={role} variant="outline" className={cn('font-black uppercase text-xs', ROLE_COLOR[role] || '')}>
                {role}: {count}
              </Badge>
            ))}
          </div>

          {list.length === 0 ? (
            <p className="text-muted-foreground text-sm py-8 text-center">No EL-schema accounts created yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50">
                    {['Custom UID', 'Role', 'Collection', 'Auth UID', 'Status'].map(h => (
                      <th key={h} className="text-left py-2 px-3 text-[11px] font-black uppercase tracking-widest text-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map(e => (
                    <tr key={e.id} className="border-b border-border/20 hover:bg-secondary/30">
                      <td className="py-2 px-3 font-mono text-xs font-bold text-primary">{e.custom_uid}</td>
                      <td className="py-2 px-3">
                        <Badge variant="outline" className={cn('text-[9px] font-black uppercase', ROLE_COLOR[e.role] || '')}>
                          {e.role}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 text-xs text-muted-foreground">/{e.collection}</td>
                      <td className="py-2 px-3 font-mono text-xs text-muted-foreground truncate max-w-[160px]">{e.auth_uid}</td>
                      <td className="py-2 px-3">
                        <Badge variant="outline" className={cn('text-[9px] font-black uppercase',
                          e.status === 'active' ? 'text-emerald-600 bg-emerald-500/10 border-emerald-500/30' : 'text-red-600 bg-red-500/10 border-red-500/30')}>
                          {e.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
