import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatXAF } from '@/lib/bus/pricing';

export const metadata = {
  title: 'Bus Pricing Policy | EataLyft Admin',
};

export default function BusPricingSettingsPage() {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Bus pricing policy</h1>
          <Badge variant="secondary">Fixed policy</Badge>
        </div>
        <p className="max-w-2xl text-sm text-muted-foreground">
          The approved bus-ticket pricing rules. Trip base fares remain under the
          agency's control; platform fees and fare distribution are fixed.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Customer platform fee</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums">{formatXAF(200)}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Charged per ticketed seat, in addition to the agency-set base fare.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Agency base-fare allocation</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums">100%</p>
            <p className="mt-2 text-sm text-muted-foreground">
              The agency receives the full base fare. EataLyft does not deduct a
              commission from the agency's fare.
            </p>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Allocation per ticketed seat</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between border-b pb-3">
            <span>Agency</span><strong>100% of base fare</strong>
          </div>
          <div className="flex items-center justify-between border-b pb-3">
            <span>EataLyft platform</span><strong>{formatXAF(200)} fixed fee</strong>
          </div>
          <div className="flex items-center justify-between">
            <span>Sub-agent fare commission</span><strong>0%</strong>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Dynamic route overrides, peak multipliers and editable commission splits
        are not enabled. The fee is applied once per ticketed seat and is recorded
        in the MariaDB financial ledger in minor units.
      </p>
    </main>
  );
}
