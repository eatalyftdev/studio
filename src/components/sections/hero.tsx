'use client';

import React, { useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";

export default function HeroSection() {
  const [isBuying, setIsBuyingOpen] = useState(false);
  const [isSelling, setIsSellingOpen] = useState(false);

  const leftAnimation = {
    initial: { x: "-100%", opacity: 0 },
    animate: { x: 0, opacity: 1 },
    exit: { x: "-100%", opacity: 0 },
    transition: { duration: 0.6 },
  };

  const rightAnimation = {
    initial: { x: "100%", opacity: 0 },
    animate: { x: 0, opacity: 1 },
    exit: { x: "100%", opacity: 0 },
    transition: { duration: 0.6 },
  };

  return (
    <section
      className="relative py-24 pt-48 overflow-hidden z-1"
      id="main-banner"
    >
      <div className="container">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <motion.div {...leftAnimation} className="flex flex-col items-center lg:items-start gap-10">
            <div className="flex flex-col gap-4 text-center lg:text-left">
              <div className="flex gap-6 items-center lg:justify-start justify-center">
                <Badge
                  variant="outline"
                  className="text-base py-1.5 px-4 bg-primary/10 rounded-full border border-white/10 text-primary font-medium h-9"
                >
                  EataLyft Horizon v2.0
                </Badge>
              </div>
              <h1 className="font-medium xl:text-[72px] md:text-6xl sm:text-5xl text-4xl text-white">
                One App, Infinite Moves
              </h1>
              <p className="text-white">
                Cameroon's premier integrated smart mobility ecosystem. Bus booking, hotel stays, handyman services, nanny care, agent fulfillment, and secure XAF payments.
              </p>
            </div>
            <div className="flex items-center md:justify-start justify-center gap-8">
              <Button
                asChild
                className="text-base bg-primary hover:bg-primary/80 flex items-center gap-2 border border-primary rounded-lg font-semibold text-background py-6 px-7 cursor-pointer h-12"
              >
                <Link href="/#services">
                  Explore Services
                  <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 ml-2"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path d="M9.05 5.05a1 1 0 011.464 0l3.85 3.85a1 1 0 01-.707 1.707L10.5 6.707l-3.063 3.063a1 1 0 01-1.707-.707z" />
                  <path d="M15.5 10.5a1 1 0 010 1.414l-3 3a1 1 0 01-1.414-.707l3-3a1 1 0 011.414 1.414zM1 15a4 4 0 004 4h2a4 4 0 000-8h-2a4 4 0 00-4 4z" />
                </svg>
                </Link>
              </Button>
            </div>
          </motion.div>
          <motion.div {...rightAnimation} className="justify-self-center">
            <div className="w-full h-full">
              <div className="relative w-full h-64 bg-gradient-to-br from-primary/20 to-secondary/20 rounded-lg overflow-hidden">
                <div className="absolute inset-0 flex items-center justify-center">
                  <svg
                    className="w-32 h-32 text-primary/60"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                    <rect x="3" y="4" width="18" height="14" rx="2" fill="currentColor" />
                  </svg>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Dialogs for actions */}
        <Dialog open={isBuying} onOpenChange={setIsBuyingOpen}>
          <DialogContent className="max-w-md bg-dark_grey/90 backdrop-blur-md border border-border p-8 pt-14 text-center">
            <h3 className="text-lg font-medium text-white mb-4">Book a Bus</h3>
            <p className="text-muted/60 mb-6">
              Select your route and schedule your trip across Cameroon
            </p>
            <Button className="w-full bg-primary hover:bg-primary/90 text-white py-3 rounded-lg">
              Start Booking
            </Button>
          </DialogContent>
        </Dialog>

        <Dialog open={isSelling} onOpenChange={setIsSellingOpen}>
          <DialogContent className="max-w-md bg-dark_grey/90 backdrop-blur-md border border-border p-8 pt-14 text-center">
            <h3 className="text-lg font-medium text-white mb-4">Find a Service</h3>
            <p className="text-muted/60 mb-6">
              Connect with handymen, nannies, agents, and more
            </p>
            <Button className="w-full bg-primary hover:bg-primary/90 text-white py-3 rounded-lg">
              Find Services
            </Button>
          </DialogContent>
        </Dialog>
      </div>
    </section>
  );
}