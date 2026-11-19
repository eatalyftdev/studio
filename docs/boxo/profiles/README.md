# Boxo Miniapp Profiles

Per-category adapter reference. Each profile documents:
- What the category sells (amount/currency rules, refund policy)
- The canonical service state machine
- The provider event → state mapping
- The host-side side effects on confirm/fail/fulfil

Source of truth: `src/lib/boxo/adapters/<category>.ts`.

## eSIM & Data (`esim`)

**What it sells:** Data plans for Cameroon and beyond. Amount is in XAF minor units (integer). Minimum 100 XAF. Currency is always XAF.

**Flow:**
1. Host creates a trusted intent (`createOrderIntent`) — amount/currency/user are re-derived, never trusted from Boxo.
2. Boxo relays `Create Order Payment`; the adapter re-derives amount from the intent.
3. Fapshi charges the user; on SUCCESS `confirmPayment` provisions the eSIM via `POST /api/v1/esim/activate/` and records the (masked) ICCID.
4. Boxo fires `order.completed` → `fulfilPayment` records the ICCID and marks the SIM active in the service-order ledger.

**Refund policy:** If the provider fails to fulfil after we marked paid, `failPayment` triggers an automatic Fapshi payout back to the user. Fapshi has no refund endpoint — refund is a payout.

**Provider event mapping:**
| Event | State |
|---|---|
| `order.completed` | `fulfilled` |
| `order.failed` | `failed` |
| `order.expired` | `expired` |
| `order.cancelled` | `canceled` |

**Side effects:**
- `confirmPayment`: activate eSIM, record ICCID (masked in logs)
- `failPayment`: mark failed, trigger refund
- `fulfilPayment`: record ICCID, mark SIM active

## Hotels & Stays (`hotels`)

**What it sells:** Hotel, guesthouse, and apartment bookings across Cameroon. Amount in XAF minor units. Currency is always XAF.

**Flow:**
1. Host creates a trusted intent (room nights, amount, currency, user).
2. Boxo relays `Create Order Payment`; adapter re-derives amount from intent.
3. Fapshi charges; on SUCCESS `confirmPayment` creates a provisional reservation and issues a voucher code via `POST /api/v1/hotels/reserve/`.
4. Boxo fires `order.completed` → `fulfilPayment` confirms the reservation.

**Refund policy:** If the provider fails to fulfil, `failPayment` releases the room and triggers an automatic Fapshi payout.

**Provider event mapping:**
| Event | State |
|---|---|
| `order.completed` | `fulfilled` |
| `order.failed` | `failed` |
| `order.expired` | `expired` |
| `order.cancelled` | `canceled` |

**Side effects:**
- `confirmPayment`: reserve room, issue voucher
- `failPayment`: release room, trigger refund
- `fulfilPayment`: confirm reservation

## Bill Payments (`billpay`)

**What it sells:** Utilities and subscriptions (electricity, water, TV, internet). Amount in XAF minor units. Currency is always XAF.

**Flow:**
1. Host creates a trusted intent (biller, amount, currency, user).
2. Boxo relays `Create Order Payment`; adapter re-derives amount from intent.
3. Fapshi charges; on SUCCESS `confirmPayment` submits the bill payment batch via `POST /api/v1/billpay/submit/`.
4. Boxo fires `order.completed` → `fulfilPayment` records the receipt.

**Refund policy:** If the provider fails to fulfil, `failPayment` cancels the batch and triggers an automatic Fapshi payout.

**Provider event mapping:**
| Event | State |
|---|---|
| `order.completed` | `fulfilled` |
| `order.failed` | `failed` |
| `order.expired` | `expired` |
| `order.cancelled` | `canceled` |

**Side effects:**
- `confirmPayment`: submit bill payment batch
- `failPayment`: cancel batch, trigger refund
- `fulfilPayment`: record receipt

## Games & Rewards (`games`)

**What it sells:** In-game purchases and wallet top-ups. Amount in XAF minor units. Currency is always XAF.

**Flow:**
1. Host creates a trusted intent (in-game purchase, amount, currency, user).
2. Boxo relays `Create Order Payment`; adapter re-derives amount from intent.
3. Fapshi charges; on SUCCESS `confirmPayment` credits the user's game wallet via `POST /api/v1/games/credit/`.
4. Boxo fires `order.completed` → `fulfilPayment` records the wallet credit.

**Refund policy:** If the provider fails to fulfil, `failPayment` triggers an automatic Fapshi payout. No credits are issued on failure.

**Provider event mapping:**
| Event | State |
|---|---|
| `order.completed` | `fulfilled` |
| `order.failed` | `failed` |
| `order.expired` | `expired` |
| `order.cancelled` | `canceled` |

**Side effects:**
- `confirmPayment`: credit game wallet
- `failPayment`: trigger refund
- `fulfilPayment`: record wallet credit

## Gift Cards (`giftcards`)

Not yet implemented. When ready, add `src/lib/boxo/adapters/giftcards.ts`, register it in `adapters/index.ts`, and add the profile here.