'use client';

import Header from '@/components/header';
import Footer from '@/components/footer';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function PrivacyPolicyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 py-16 lg:py-24 bg-secondary">
        <div className="container mx-auto max-w-4xl">
          <Card>
            <CardHeader>
              <CardTitle className="text-4xl font-bold font-headline">Privacy Policy</CardTitle>
               <p className="text-muted-foreground pt-2">Last Updated: {new Date().toLocaleDateString()}</p>
            </CardHeader>
            <CardContent className="space-y-6 prose prose-invert prose-p:text-muted-foreground prose-headings:text-foreground prose-strong:text-foreground">
              <section>
                <h2>1. Information We Collect</h2>
                <p>
                  We collect information you provide directly to us, such as when you create or modify your account, request on-demand services, contact customer support, or otherwise communicate with us. This information may include: name, email, phone number, postal address, profile picture, payment method, and other information you choose to provide.
                </p>
                 <p>
                  We also collect transaction details related to your use of our Services, including the type of service requested, date and time the service was provided, amount charged, distance traveled, and other related transaction details.
                </p>
              </section>

              <section>
                <h2>2. Use of Information</h2>
                <p>
                  We may use the information we collect about you to:
                  <ul>
                    <li>Provide, maintain, and improve our Services, including, for example, to facilitate payments, send receipts, provide products and services you request (and send related information), develop new features, and provide customer support.</li>
                    <li>Perform internal operations, including, for example, to prevent fraud and abuse of our Services; to troubleshoot software bugs and operational problems; to conduct data analysis, testing, and research; and to monitor and analyze usage and activity trends.</li>
                    <li>Send or facilitate communications between you and a Service Provider, such as an estimated time of arrival (ETA).</li>
                  </ul>
                </p>
              </section>

              <section>
                <h2>3. Sharing of Information</h2>
                <p>
                  We may share the information we collect about you as described in this Statement or as described at the time of collection or sharing, including as follows:
                  <ul>
                    <li>With Service Providers to enable them to provide the Services you request. For example, we share your name, photo (if you provide one), and pickup and/or drop-off locations with drivers.</li>
                    <li>With the general public if you submit content in a public forum, such as blog comments, social media posts, or other features of our Services that are viewable by the general public.</li>
                    <li>With third parties with whom you choose to let us share information, for example, other apps or websites that integrate with our API or Services, or those with an API or Service with which we integrate.</li>
                  </ul>
                </p>
              </section>

              <section>
                <h2>4. Your Choices</h2>
                <p>
                  You may correct your account information at any time by logging into your online or in-app account. If you wish to cancel your account, please email us at support@eatalyft.cm. Please note that in some cases we may retain certain information about you as required by law, or for legitimate business purposes to the extent permitted by law.
                </p>
              </section>

              <section>
                <h2>5. Contact Us</h2>
                <p>
                  If you have any questions about this Privacy Statement, please contact us at support@eatalyft.cm.
                </p>
              </section>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}