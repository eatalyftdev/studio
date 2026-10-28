"use client";
import React from "react";
import { VerifyButton } from "./VerifyButton";
import { ShieldCheck } from "lucide-react";

export default function VerifyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm flex flex-col items-center text-center">
        <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-4">
          <ShieldCheck className="h-6 w-6" />
        </div>

        <h1 className="text-xl font-bold tracking-tight mb-2">Identity Verification</h1>
        <p className="text-sm text-muted-foreground mb-6">
          To comply with regulatory standards and protect your account, please complete identity verification.
        </p>

        <VerifyButton />
      </div>
    </div>
  );
}
