import Link from 'next/link';
import { CheckCircle2, ClipboardList, MapPin, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AGENT_WORKFLOW_LABELS, type AgentWorkflowStatus } from '@/lib/agent-workflow';

export const metadata = {
  title: 'Agent Fulfillment | EataLyft',
  description: 'Manage assigned EataLyft delivery and shopping requests through a clear fulfillment workflow.',
};

const workflow: AgentWorkflowStatus[] = ['requested', 'assigned', 'accepted', 'in_progress', 'proof_submitted', 'confirmed'];

export default function AgentRequestsPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-12 md:px-8 md:py-16">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border bg-card p-6 shadow-sm md:flex-row md:items-center md:p-8">
          <div><p className="text-xs font-black uppercase tracking-[0.24em] text-primary">Agent operations</p><h1 className="mt-2 text-3xl font-black uppercase tracking-tight">Fulfillment queue</h1><p className="mt-2 max-w-2xl text-muted-foreground">Agent work follows request → assign → fulfill → confirm. This workflow does not use driver-style live GPS matching.</p></div>
          <Button asChild variant="outline"><Link href="/agent/dashboard">Open dashboard</Link></Button>
        </header>
        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border bg-card p-5"><ClipboardList className="text-primary" /><p className="mt-4 text-2xl font-black">0</p><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Requests waiting</p></div>
          <div className="rounded-2xl border bg-card p-5"><MapPin className="text-primary" /><p className="mt-4 text-2xl font-black">0</p><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Assigned to you</p></div>
          <div className="rounded-2xl border bg-card p-5"><CheckCircle2 className="text-primary" /><p className="mt-4 text-2xl font-black">0</p><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Completed today</p></div>
        </section>
        <section className="rounded-3xl border bg-card p-6 shadow-sm md:p-8"><div className="flex items-center gap-3"><ShieldCheck className="text-primary" /><h2 className="text-xl font-black uppercase tracking-tight">Workflow contract</h2></div><div className="mt-6 grid gap-3 md:grid-cols-6">{workflow.map((status, index) => <div key={status} className="rounded-xl border bg-background p-3"><p className="text-xs font-black text-primary">{index + 1}</p><p className="mt-2 text-sm font-bold">{AGENT_WORKFLOW_LABELS[status]}</p></div>)}</div><p className="mt-6 text-sm text-muted-foreground">Live assignment data will populate this panel after the Agent API and permissions are connected. No driver records or tables are altered by this foundation.</p></section>
      </div>
    </main>
  );
}
