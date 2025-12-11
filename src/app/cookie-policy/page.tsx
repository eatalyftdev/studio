'use client';

import Header from '@/components/header';
import Footer from '@/components/footer';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function CookiePolicyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 py-16 lg:py-24 bg-secondary">
        <div className="container mx-auto max-w-4xl">
          <Card>
            <CardHeader>
              <CardTitle className="text-4xl font-bold font-headline">Cookie Policy</CardTitle>
               <p className="text-muted-foreground pt-2">Last Updated: {new Date().toLocaleDateString()}</p>
            </CardHeader>
            <CardContent className="space-y-6 prose prose-invert prose-p:text-muted-foreground prose-headings:text-foreground prose-strong:text-foreground">
              <section>
                <h2>1. What Are Cookies?</h2>
                <p>
                  Cookies are small text files stored on your device (computer, tablet, mobile phone) when you visit a website. They are widely used to make websites work, or work more efficiently, as well as to provide information to the owners of the site.
                </p>
              </section>

              <section>
                <h2>2. How We Use Cookies</h2>
                <p>
                  We use cookies for a variety of reasons detailed below. Unfortunately, in most cases, there are no industry-standard options for disabling cookies without completely disabling the functionality and features they add to this site.
                  <ul>
                    <li><strong>Account-related cookies:</strong> If you create an account with us, we will use cookies for the management of the signup process and general administration. These cookies will usually be deleted when you log out; however, in some cases, they may remain afterward to remember your site preferences.</li>
                    <li><strong>Login-related cookies:</strong> We use cookies when you are logged in so that we can remember this fact. This prevents you from having to log in every single time you visit a new page.</li>
                    <li><strong>Service-related cookies:</strong> This site offers ride-hailing, food delivery, and other e-commerce services, and some cookies are essential to ensure that your order is remembered between pages so that we can process it properly.</li>
                     <li><strong>Analytics cookies:</strong> We use third-party analytics (like Google Analytics) to track and measure usage of this site so that we can continue to produce engaging content. These cookies may track things such as how long you spend on the site or pages you visit which helps us to understand how we can improve the site for you.</li>
                  </ul>
                </p>
              </section>

              <section>
                <h2>3. Disabling Cookies</h2>
                <p>
                  You can prevent the setting of cookies by adjusting the settings on your browser (see your browser's Help for how to do this). Be aware that disabling cookies will affect the functionality of this and many other websites that you visit. Disabling cookies will usually result in also disabling certain functionality and features of this site. Therefore, it is recommended that you do not disable cookies.
                </p>
              </section>
              
               <section>
                <h2>4. More Information</h2>
                <p>
                  Hopefully, that has clarified things for you. If you are still looking for more information, then you can contact us through one of our preferred contact methods mentioned on our Contact page.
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
