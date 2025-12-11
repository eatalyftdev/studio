'use client';

import Header from '@/components/header';
import Footer from '@/components/footer';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function TermsOfServicePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 py-16 lg:py-24 bg-secondary">
        <div className="container mx-auto max-w-4xl">
          <Card>
            <CardHeader>
              <CardTitle className="text-4xl font-bold font-headline">Terms of Service</CardTitle>
              <p className="text-muted-foreground pt-2">Last Updated: {new Date().toLocaleDateString()}</p>
            </CardHeader>
            <CardContent className="space-y-6 prose prose-invert prose-p:text-muted-foreground prose-headings:text-foreground prose-strong:text-foreground">
              <section>
                <h2>1. Introduction</h2>
                <p>
                  Welcome to Eatalyft Horizon ("Eatalyft", "we", "us", or "our"). These Terms of Service ("Terms") govern your use of our mobile applications, websites, and technology platform (collectively, the "Eatalyft Platform"). By using the Eatalyft Platform, you agree to these Terms.
                </p>
              </section>

              <section>
                <h2>2. The Eatalyft Platform</h2>
                <p>
                  The Eatalyft Platform provides a marketplace where persons who seek transportation, food delivery, parcel delivery, and other on-demand services ("Users") can be matched with third-party providers, including drivers, restaurant partners, and handymen ("Service Providers"). You acknowledge that Eatalyft does not provide transportation, food, or other professional services directly and that all such services are provided by independent third-party contractors who are not employed by Eatalyft.
                </p>
              </section>

              <section>
                <h2>3. User Accounts</h2>
                <p>
                  You must register for and maintain an active personal user account to use most aspects of the Eatalyft Platform. You must be at least 18 years of age to obtain an account. You are responsible for all activity that occurs under your account, and you agree to maintain the security and secrecy of your account username and password at all times.
                </p>
              </section>

              <section>
                <h2>4. Payments & Wallet</h2>
                <p>
                  You understand that use of the Services may result in charges to you for the services or goods you receive ("Charges"). Eatalyft will facilitate your payment of the applicable Charges on behalf of the Service Provider as such Service Provider's limited payment collection agent. Payment of the Charges in such manner shall be considered the same as payment made directly by you to the Service Provider.
                </p>
                 <p>
                  The Eatalyft Wallet allows you to store value that you can use to pay for services. All funds in your Wallet are non-refundable and cannot be exchanged for cash.
                </p>
              </section>
                
               <section>
                <h2>5. Service-Specific Terms</h2>
                <p>
                  <strong>LyftGo (Ridesharing):</strong> You agree to treat drivers with respect and not to cause damage to their vehicles.
                </p>
                <p>
                  <strong>Eatz (Food Delivery):</strong> Restaurant availability varies by location. Eatalyft is not responsible for food preparation or quality.
                </p>
                 <p>
                  <strong>Parcel Delivery:</strong> You may not send illegal or hazardous materials. Weight and size limitations apply.
                </p>
              </section>


              <section>
                <h2>6. Limitation of Liability</h2>
                <p>
                  THE EATALYFT PLATFORM IS PROVIDED "AS IS" AND "AS AVAILABLE." EATALYFT DISCLAIMS ALL REPRESENTATIONS AND WARRANTIES, EXPRESS, IMPLIED, OR STATUTORY, NOT EXPRESSLY SET OUT IN THESE TERMS. IN NO EVENT SHALL EATALYFT'S TOTAL LIABILITY TO YOU IN CONNECTION WITH THE SERVICES FOR ALL DAMAGES, LOSSES, AND CAUSES OF ACTION EXCEED FIVE HUNDRED CAMEROONIAN FRANCS (₣500).
                </p>
              </section>

              <section>
                <h2>7. Contact Us</h2>
                <p>If you have any questions about these Terms, please contact us at support@eatalyft.cm.</p>
              </section>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}