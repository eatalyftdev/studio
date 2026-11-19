# EataLyft → Fapshi: Questions for Fapshi Onboarding

This document lists the questions EataLyft needs answered by Fapshi before going live with Fapshi as the sole payment provider (replacing Notch Pay). It is **read-only** — no money moves, no API calls, no secrets.

## 1. Marketplace / Aggregator Model

Fapshi's documentation states it does not onboard platforms that collect payments on behalf of multiple merchants (payment aggregators). EataLyft collects money for bus agencies, hotels, vendors, handymen, nannies, and Boxo miniapps.

**Questions:**

1. Is EataLyft's model allowed under Fapshi's terms?
2. If yes, under which conditions? For example:
   - EataLyft as merchant of record, with settlement to partners by separate payouts?
   - EataLyft as a payment facilitator under a specific license?
   - Any restrictions on service types (bus, hotel, handyman, nanny, eSIM, gift cards)?
3. What documentation or KYC does Fapshi require from EataLyft as the platform entity?

## 2. Direct Pay Activation

Direct Pay is off by default in live mode and activation is reviewed per use case. It is not available to payment aggregators.

**Questions:**

4. Can Direct Pay be activated for EataLyft's use case? What is the review process and timeline?
5. If Direct Pay is not available, can we rely solely on Initiate Pay (hosted checkout link)?
6. Are there any rate limits or volume restrictions on Direct Pay during the sandbox → live transition?

## 3. Payouts

Payouts are disabled by default in live mode (after sandbox tests, ask Fapshi support to enable it for the live payout API user).

**Questions:**

7. What is the process to enable payouts for the live payout API user?
8. Are there payout fees? If so, what are they (flat or percentage)?
9. What are the daily and monthly payout limits?
10. Is there a minimum/maximum per payout beyond the documented 100–500,000 XAF?

## 4. Collection Fee Refund Policy

Fapshi takes a 3% collection fee. The current PaymentSheet shows a 2% fee.

**Questions:**

11. When EataLyft refunds a customer (via payout), is the 3% collection fee refunded by Fapshi?
12. If not fully refunded, what portion (if any) is returned?
13. How should this be reflected in margin reports for bus, hotel, services, and Boxo orders?

## 5. Settlement and Transfers

**Questions:**

14. What are the settlement timings for collections (time from SUCCESSFUL to available balance)?
15. How does balance transfer work between collection balance and payout balance?
16. Is there a reporting or statement API for transactions and settlements?

## 6. Webhooks and Reliability

Fapshi webhooks: one attempt only, no automatic retry (manual resend exists in the dashboard).

**Questions:**

17. Are there any webhook retry options or plans for automatic retry?
18. What is the webhook delivery SLA?
19. What support channels and SLA does Fapshi offer for production issues?

## 7. Card Payments

Fapshi supports MTN Mobile Money and Orange Money only. There are no card payments.

**Questions:**

20. Are card payments planned for the future? If so, what is the timeline?
21. In the interim, should EataLyft keep a second provider behind the same interface for card payments? If yes, which provider is recommended?

## 8. Test Environment

**Questions:**

22. What are the documented sandbox test numbers for MTN and Orange?
23. What are the documented payout test recipients?
24. Are there any sandbox-specific rate limits or restrictions?

## 9. Additional

**Questions:**

25. Does Fapshi support IP whitelisting for API access? (EataLyft runs on Vercel with dynamic egress IPs, so this may not be applicable.)
26. What is the process for moving from sandbox to live (account activation, KYC, contract signing)?
27. What is the expected go-live timeline once all questions are answered?

---

**Prepared by:** EataLyft Engineering  
**Status:** Draft — ready to send to Fapshi support  
**Blocker:** Go-live is blocked on written answers to Q1–Q3 (aggregator model) and Q7 (Direct Pay activation).
