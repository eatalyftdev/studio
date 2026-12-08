import Link from 'next/link';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { ArrowLeft, ReceiptText } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const metadata = {
  title: 'Bill Payments | EataLyft',
  description: 'Bill payment services on EataLyft.',
};

export default function BillPaymentsPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteNav />
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <section className="mx-auto max-w-xl space-y-5 text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <ReceiptText size={30} aria-hidden />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground">
            EataLyft services
          </p>
          <h1 className="text-3xl font-black tracking-tight">Bill payments</h1>
          <p className="text-muted-foreground">
            Bill payments are not yet enabled on the web experience. No payment can be initiated from this page.
            The Boxo bill-payment integration will be enabled here after its payment and fulfilment flow has passed staging tests.
          </p>
          <Button asChild variant="outline">
            <Link href="/user/boxo">
              <ArrowLeft size={16} className="mr-2" aria-hidden />
              Back to services
            </Link>
          </Button>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
