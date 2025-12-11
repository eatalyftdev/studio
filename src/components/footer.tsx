import Link from "next/link";
import { Car, Facebook, Twitter, Instagram, Linkedin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function Footer() {
  return (
    <footer id="contact-footer" className="bg-accent text-accent-foreground py-12 md:py-16">
      <div className="container mx-auto grid grid-cols-1 gap-8 px-4 md:grid-cols-2 lg:grid-cols-4 md:px-6">
        <div className="flex flex-col gap-4">
          <Link href="#" className="flex items-center gap-2" prefetch={false}>
            <Car className="h-8 w-8 text-primary" />
            <span className="text-2xl font-bold font-headline">
              Eatalyft
            </span>
          </Link>
          <p className="text-sm">
            One app for all your needs. From rides to food, we've got you covered.
          </p>
          <div className="flex gap-4">
            <Link href="#" className="hover:text-primary" prefetch={false}>
              <Twitter className="h-5 w-5" />
            </Link>
            <Link href="#" className="hover:text-primary" prefetch={false}>
              <Facebook className="h-5 w-5" />
            </Link>
            <Link href="#" className="hover:text-primary" prefetch={false}>
              <Linkedin className="h-5 w-5" />
            </Link>
            <Link href="#" className="hover:text-primary" prefetch={false}>
              <Instagram className="h-5 w-5" />
            </Link>
          </div>
        </div>
        <div className="grid gap-2">
          <h3 className="text-lg font-semibold font-headline">Quick Links</h3>
          <Link href="#home" className="text-sm hover:text-primary" prefetch={false}>
            Home
          </Link>
          <Link href="#services" className="text-sm hover:text-primary" prefetch={false}>
            Services
          </Link>
          <Link href="#restaurants" className="text-sm hover:text-primary" prefetch={false}>
            Restaurants
          </Link>
          <Link href="/contact" className="text-sm hover:text-primary" prefetch={false}>
            Contact
          </Link>
        </div>
        <div className="grid gap-2">
          <h3 className="text-lg font-semibold font-headline">Legal</h3>
          <Link href="/terms" className="text-sm hover:text-primary" prefetch={false}>
            Terms of Service
          </Link>
          <Link href="/privacy" className="text-sm hover:text-primary" prefetch={false}>
            Privacy Policy
          </Link>
          <Link href="/cookie-policy" className="text-sm hover:text-primary" prefetch={false}>
            Cookie Policy
          </Link>
        </div>
        <div className="grid gap-2">
          <h3 className="text-lg font-semibold font-headline">Newsletter</h3>
          <p className="text-sm">
            Subscribe to our newsletter for the latest updates and offers.
          </p>
          <form className="flex gap-2">
            <Input
              type="email"
              placeholder="Enter your email"
              className="flex-1 bg-background text-foreground"
            />
            <Button type="submit">Subscribe</Button>
          </form>
        </div>
      </div>
      <div className="container mx-auto mt-8 border-t border-muted pt-6 text-center text-sm">
        © {new Date().getFullYear()} Eatalyft Technologies. All rights reserved.
      </div>
    </footer>
  );
}
