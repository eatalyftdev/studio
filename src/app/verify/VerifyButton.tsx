"use client";
import React, { useState } from "react";
import { DiditSdk, type VerificationResult } from "@didit-protocol/sdk-web";

// ── Types ──
interface VerifyButtonProps {
  onCompleted?: (result: VerificationResult) => void;
  className?: string;
}

export function VerifyButton({ onCompleted, className }: VerifyButtonProps) {
  const [loading, setLoading] = useState(false);
  const [consented, setConsented] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    if (!consented) {
      setError("Please acknowledge the identity verification consent to proceed.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || errorData.error || "Failed to initialize verification session");
      }

      const { url } = await res.json();
      if (!url) {
        throw new Error("No verification URL returned from server");
      }

      DiditSdk.shared.onComplete = (result) => {
        // UI hint only; the webhook is the authoritative source of truth for verification decision.
        console.log("flow finished:", result.type);
        if (onCompleted) {
          onCompleted(result);
        }
      };

      // Open the Didit verification modal
      await DiditSdk.shared.startVerification({ url });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to launch verification";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 w-full max-w-md">
      {/* ── User-Facing Consent & Disclosure ── */}
      <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-xs text-muted-foreground leading-relaxed">
        <label className="flex items-start gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={consented}
            onChange={(e) => setConsented(e.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 rounded border-muted-foreground/30 text-primary focus:ring-primary/20"
          />
          <span>
            I consent to secure identity verification, document OCR, and biometric face match
            conducted in compliance with applicable KYC regulations.
          </span>
        </label>
      </div>

      {error && (
        <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-2 text-xs text-destructive text-center">
          {error}
        </div>
      )}

      {/* ── Action Button ── */}
      <button
        type="button"
        onClick={start}
        disabled={loading || !consented}
        className={
          className ||
          "inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none"
        }
      >
        {loading ? (
          <span className="flex items-center gap-2">
            <svg
              className="animate-spin h-4 w-4 text-current"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v8H4z"
              />
            </svg>
            Preparing verification...
          </span>
        ) : (
          "Verify my identity"
        )}
      </button>
    </div>
  );
}

export default VerifyButton;
