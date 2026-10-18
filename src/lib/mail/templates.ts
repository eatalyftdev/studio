/**
 * @fileOverview Universal Email Template Registry — EataLyft Horizon 2.0
 * Brand-aligned HTML nodes for all communication sequences.
 * Covers onboarding, retention, earning, promotions, and transactional emails.
 */

const ACCENT = "#f20d0d";
const DARK = "#1c2434";

function safeHref(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.toString().replace(/&/g, '&amp;');
  } catch {
    return url.replace(/&/g, '&amp;');
  }
}

const baseLayout = (content: string, previewText = '') => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${previewText ? `<meta name="description" content="${previewText}">` : ''}
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Plus Jakarta Sans', Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f0f4f8; color: ${DARK}; }
    .wrapper { padding: 40px 16px; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 24px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 40px rgba(0,0,0,0.06); }
    .header { padding: 40px; text-align: center; background-color: ${DARK}; }
    .header-logo { font-size: 22px; font-weight: 900; color: #fff; letter-spacing: -0.03em; text-transform: uppercase; }
    .header-sub { color: rgba(255,255,255,0.5); font-size: 10px; letter-spacing: 0.2em; margin: 8px 0 0; text-transform: uppercase; }
    .content { padding: 40px; line-height: 1.7; }
    .footer { padding: 24px; text-align: center; font-size: 10px; color: #64748b; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-transform: uppercase; letter-spacing: 0.1em; }
    .btn { display: inline-block; padding: 16px 36px; background-color: ${ACCENT}; color: #ffffff !important; text-decoration: none; border-radius: 12px; font-weight: 900; font-size: 12px; text-transform: uppercase; letter-spacing: 0.12em; margin-top: 28px; }
    .btn-outline { display: inline-block; padding: 14px 32px; border: 2px solid ${DARK}; color: ${DARK} !important; text-decoration: none; border-radius: 12px; font-weight: 900; font-size: 12px; text-transform: uppercase; letter-spacing: 0.12em; margin-top: 12px; }
    .badge { display: inline-block; padding: 5px 14px; background: #fef2f2; color: ${ACCENT}; border-radius: 8px; font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 20px; }
    .badge-dark { display: inline-block; padding: 5px 14px; background: ${DARK}; color: #fff; border-radius: 8px; font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 20px; }
    h2 { font-size: 26px; font-weight: 900; margin: 0 0 16px; color: ${DARK}; letter-spacing: -0.02em; }
    p { margin: 0 0 16px; color: #475569; font-size: 15px; }
    ul { margin: 0 0 20px; padding-left: 0; list-style: none; }
    li { padding: 8px 0; color: #475569; font-size: 14px; border-bottom: 1px solid #f1f5f9; }
    li:last-child { border-bottom: none; }
    .ledger-table { width: 100%; border-collapse: collapse; margin: 24px 0; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; }
    .ledger-row td { padding: 14px 24px; font-size: 12px; border-bottom: 1px solid #f1f5f9; }
    .label { font-weight: 900; color: #64748b; text-transform: uppercase; font-size: 10px; letter-spacing: 0.1em; }
    .value { text-align: right; font-weight: 800; }
    .divider { height: 1px; background: #f1f5f9; margin: 28px 0; }
    .highlight-box { background: #fef2f2; border-left: 4px solid ${ACCENT}; padding: 16px 20px; border-radius: 0 12px 12px 0; margin: 20px 0; }
    .highlight-box p { color: ${DARK}; margin: 0; font-weight: 700; }
    .feature-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin: 24px 0; }
    .feature-item { background: #f8fafc; border-radius: 16px; padding: 20px; text-align: center; }
    .feature-emoji { font-size: 28px; margin-bottom: 8px; }
    .feature-label { font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.1em; color: ${DARK}; }
    .unsubscribe { color: #94a3b8; text-decoration: underline; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="header">
        <div class="header-logo">⚡ EATALYFT</div>
        <p class="header-sub">One App. Infinite Moves.</p>
      </div>
      <div class="content">
        ${content}
      </div>
      <div class="footer">
        © ${new Date().getFullYear()} EataLyft Technologies Ltd — Cameroon<br/>
        <a href="https://eatalyft.cm/unsubscribe" class="unsubscribe">Unsubscribe</a> · 
        <a href="https://eatalyft.cm/privacy" style="color:#94a3b8; text-decoration:underline;">Privacy Policy</a>
      </div>
    </div>
  </div>
</body>
</html>
`;

/** Standalone wrapper used by signup API for welcome emails */
export function welcomeTemplate({ name, role }: { name: string; role: string }): string {
  return templates.welcome(name);
}

export const templates = {
  // ─── TRANSACTIONAL ───────────────────────────────────────────────────────

  welcome: (name: string) => baseLayout(`
    <div class="badge">Ecosystem Entry</div>
    <h2>Welcome to the Hub, ${name}!</h2>
    <p>Your unique node in the EataLyft ecosystem is now active. Whether you need an elite ride, a gourmet meal, or precision logistics, your city is now at your command.</p>
    <div class="feature-grid">
      <div class="feature-item"><div class="feature-emoji">🚗</div><div class="feature-label">Book Rides</div></div>
      <div class="feature-item"><div class="feature-emoji">🍔</div><div class="feature-label">Order Food</div></div>
      <div class="feature-item"><div class="feature-emoji">📦</div><div class="feature-label">Send Parcels</div></div>
      <div class="feature-item"><div class="feature-emoji">💰</div><div class="feature-label">Earn Money</div></div>
    </div>
    <a href="https://eatalyft.cm/dashboard" class="btn">Access Terminal →</a>
  `, `Welcome to EataLyft, ${name}! Your city is now at your command.`),

  passwordReset: (resetUrl: string) => baseLayout(`
    <div class="badge">Security Protocol</div>
    <h2>Reset Your Master Key</h2>
    <p>A request was received to re-initialize the security manifest for your account. Click the button below to establish a new access key.</p>
    <div class="highlight-box"><p>⚠️ This link expires in 1 hour. If you did not request this, your account remains secure.</p></div>
    <a href="${safeHref(resetUrl)}" class="btn">Reset Access Key →</a>
    <p style="margin-top:16px;font-size:12px;color:#94a3b8;word-break:break-all;">If the button doesn&apos;t work, copy and paste this link into your browser:<br/><span style="color:${ACCENT};">${safeHref(resetUrl)}</span></p>
  `, 'Reset your EataLyft password.'),

  invoice: (data: { type: string, id: string, amount: number, tax?: number, fees?: number, date: string, route?: string }) => baseLayout(`
    <div class="badge">Financial Finality</div>
    <h2>Mission Complete: #${data.id.substring(0,8).toUpperCase()}</h2>
    <p>A settlement for your ${data.type} mission has been verified and recorded in the global ledger.</p>
    <table class="ledger-table">
      <tr class="ledger-row"><td class="label">Vertical</td><td class="value">${data.type.toUpperCase()}</td></tr>
      <tr class="ledger-row"><td class="label">Manifest Sync</td><td class="value">${data.date}</td></tr>
      ${data.route ? `<tr class="ledger-row"><td class="label">Corridor</td><td class="value">${data.route}</td></tr>` : ''}
      ${data.tax ? `<tr class="ledger-row"><td class="label">Platform Tax</td><td class="value" style="color:${ACCENT};">₣${data.tax.toLocaleString()}</td></tr>` : ''}
      ${data.fees ? `<tr class="ledger-row"><td class="label">Fees</td><td class="value">₣${data.fees.toLocaleString()}</td></tr>` : ''}
      <tr style="background:#f8fafc;"><td style="padding:20px 24px; font-weight:900; color:${DARK};">TOTAL SETTLEMENT</td><td style="padding:20px 24px; text-align:right; font-weight:900; color:${ACCENT}; font-size:20px;">₣${data.amount.toLocaleString()}</td></tr>
    </table>
    <a href="https://eatalyft.cm/history/${data.type.toLowerCase()}/${data.id}" class="btn">View Official Manifest →</a>
  `),

  // ─── ONBOARDING SEQUENCE ─────────────────────────────────────────────────

  welcomeDay0: (name: string) => baseLayout(`
    <div class="badge">Welcome — Day 0</div>
    <h2>Hi ${name}, welcome to EataLyft! 🚀</h2>
    <p>You've just joined Cameroon's most powerful mobility super-app. We're excited to have you onboard.</p>
    <p>Here's what you can do right now:</p>
    <ul>
      <li>🚗 <strong>Book a ride</strong> in seconds across Bamenda & major cities</li>
      <li>🍔 <strong>Order food</strong> from top restaurants near you</li>
      <li>📦 <strong>Send parcels</strong> reliably and affordably</li>
      <li>💰 <strong>Earn money</strong> by joining our driver or delivery fleet</li>
    </ul>
    <a href="https://eatalyft.cm/dashboard" class="btn">Start Using EataLyft →</a>
  `, `Welcome to EataLyft, ${name}!`),

  welcomeDay1: (name: string) => baseLayout(`
    <div class="badge">Quick Guide — Day 1</div>
    <h2>How to Book Your First Ride, ${name}</h2>
    <p>Getting a ride with EataLyft is fast and simple. Here's how:</p>
    <ul>
      <li>1️⃣ Open the app and tap <strong>"Book a Ride"</strong></li>
      <li>2️⃣ Enter your pickup and destination locations</li>
      <li>3️⃣ Choose your vehicle type and confirm fare</li>
      <li>4️⃣ Track your driver in real-time</li>
      <li>5️⃣ Pay securely via EataPay (MTN/Orange Money)</li>
    </ul>
    <a href="https://eatalyft.cm/ride" class="btn">Book Your First Ride →</a>
    <div class="divider"></div>
    <p style="font-size:13px; color:#94a3b8;">Questions? Reply to this email or visit our <a href="https://eatalyft.cm/faq">FAQ Hub</a>.</p>
  `),

  welcomeDay2: (name: string) => baseLayout(`
    <div class="badge">Explore — Day 2</div>
    <h2>There's More to EataLyft, ${name}</h2>
    <p>Beyond rides, EataLyft is a full mobility ecosystem built for Cameroon:</p>
    <div class="feature-grid">
      <div class="feature-item"><div class="feature-emoji">🍔</div><div class="feature-label">Food Delivery</div></div>
      <div class="feature-item"><div class="feature-emoji">📦</div><div class="feature-label">Parcel Logistics</div></div>
      <div class="feature-item"><div class="feature-emoji">🚌</div><div class="feature-label">Bus Tickets</div></div>
      <div class="feature-item"><div class="feature-emoji">🔧</div><div class="feature-label">Handyman Pro</div></div>
    </div>
    <a href="https://eatalyft.cm/services" class="btn">Explore All Services →</a>
  `),

  welcomeDay3: (name: string) => baseLayout(`
    <div class="badge">Special Offer — Day 3</div>
    <h2>Your First Order Awaits, ${name} 🎁</h2>
    <p>As a new member, we're giving you a special discount on your first food order or ride.</p>
    <div class="highlight-box"><p>🎉 Use code <strong>WELCOME10</strong> for 10% off your first order. Valid for 7 days.</p></div>
    <a href="https://eatalyft.cm/food" class="btn">Claim Your Discount →</a>
  `),

  // ─── EARNING SEQUENCE ────────────────────────────────────────────────────

  earnDay0: (name: string) => baseLayout(`
    <div class="badge-dark">Earn — Day 0</div>
    <h2>Start Earning Today, ${name} 💰</h2>
    <p>Thousands of drivers and delivery agents are already earning daily income with EataLyft. You can too.</p>
    <ul>
      <li>🚗 <strong>Drive with LyftGo</strong> — earn per trip, daily payouts</li>
      <li>📦 <strong>Deliver packages</strong> — flexible hours, great pay</li>
      <li>📢 <strong>Share your promo code</strong> — earn referral bonuses</li>
    </ul>
    <a href="https://eatalyft.cm/launch#driver" class="btn">Apply to Earn →</a>
  `),

  earnDay1: (name: string) => baseLayout(`
    <div class="badge-dark">Earn Guide — Day 1</div>
    <h2>Your Earning Journey Starts Here</h2>
    <p>Hi ${name}, here's everything you need to know to start earning with EataLyft:</p>
    <ul>
      <li>✅ Complete your identity verification (ID + selfie)</li>
      <li>✅ Add your vehicle or bike details</li>
      <li>✅ Accept your first mission via the driver app</li>
      <li>✅ Get paid daily to your Mobile Money account</li>
    </ul>
    <a href="https://eatalyft.cm/driver/dashboard" class="btn">Access Driver Hub →</a>
  `),

  earnDay2: (name: string) => baseLayout(`
    <div class="badge-dark">Earnings — Day 2</div>
    <h2>How Much Can You Earn? 📊</h2>
    <p>Hi ${name}, here's what our top drivers earn on EataLyft:</p>
    <table class="ledger-table">
      <tr class="ledger-row"><td class="label">Part-time (3 hrs/day)</td><td class="value">₣15,000 – ₣25,000/day</td></tr>
      <tr class="ledger-row"><td class="label">Full-time (8 hrs/day)</td><td class="value">₣40,000 – ₣70,000/day</td></tr>
      <tr class="ledger-row"><td class="label">Top earner bonus</td><td class="value">+₣10,000/week</td></tr>
    </table>
    <a href="https://eatalyft.cm/launch#driver" class="btn">Start Earning Now →</a>
  `),

  // ─── RETENTION SEQUENCE ──────────────────────────────────────────────────

  retentionDay3: (name: string) => baseLayout(`
    <div class="badge">We Miss You</div>
    <h2>Hey ${name}, We Miss You! 👋</h2>
    <p>It's been a few days since your last activity. We wanted to check in and remind you that EataLyft is here whenever you need us.</p>
    <ul>
      <li>🚗 Need a ride? Your city is one tap away.</li>
      <li>🍔 Craving food? Fast delivery from top restaurants.</li>
      <li>📦 Got a package? Send it anywhere in Cameroon.</li>
    </ul>
    <a href="https://eatalyft.cm" class="btn">Come Back →</a>
  `),

  retentionDay5: (name: string) => baseLayout(`
    <div class="badge">Special Offer</div>
    <h2>A Discount Just for You, ${name} 🎁</h2>
    <p>We've missed having you around. Here's a special discount to welcome you back:</p>
    <div class="highlight-box"><p>🔥 Use code <strong>COMEBACK15</strong> for 15% off your next ride or food order. Expires in 48 hours.</p></div>
    <a href="https://eatalyft.cm" class="btn">Claim Discount →</a>
  `),

  retentionDay7: (name: string) => baseLayout(`
    <div class="badge">Come Back Bonus</div>
    <h2>Last Chance — Bonus Waiting for You, ${name} ⚡</h2>
    <p>This is our final reminder — your special comeback bonus expires today!</p>
    <div class="highlight-box"><p>🎉 Use code <strong>EATABACK</strong> for 20% off + double loyalty points on your next order. Today only!</p></div>
    <a href="https://eatalyft.cm" class="btn">Activate Bonus Now →</a>
  `),

  // ─── BROADCAST / PROMO ───────────────────────────────────────────────────

  promoAnnouncement: (data: { name: string; title: string; body: string; ctaUrl: string; ctaText: string; code?: string }) => baseLayout(`
    <div class="badge">Announcement</div>
    <h2>Hi ${data.name} — ${data.title}</h2>
    <p>${data.body}</p>
    ${data.code ? `<div class="highlight-box"><p>🔥 Use code <strong>${data.code}</strong> to activate your offer.</p></div>` : ''}
    <a href="${data.ctaUrl}" class="btn">${data.ctaText} →</a>
  `),

  driverWelcome: (name: string) => baseLayout(`
    <div class="badge-dark">LyftGo Fleet</div>
    <h2>Welcome to the Fleet, ${name}! 🚗</h2>
    <p>Your LyftGo pilot account is now active and ready. Here's what to do next:</p>
    <ul>
      <li>1️⃣ Download the EataLyft Driver App</li>
      <li>2️⃣ Complete your vehicle verification</li>
      <li>3️⃣ Go online and accept your first mission</li>
      <li>4️⃣ Get paid daily to your Mobile Money account</li>
    </ul>
    <a href="https://eatalyft.cm/driver/dashboard" class="btn">Access Driver Dashboard →</a>
  `),

  tripCompleted: (data: { name: string; origin: string; destination: string; tripId: string; stationName: string }) => baseLayout(`
    <div class="badge">Journey Complete</div>
    <h2>Your Trip Has Arrived, ${data.name}! ✅</h2>
    <p>Your bus journey from <strong>${data.origin}</strong> to <strong>${data.destination}</strong> has been marked as completed by the station.</p>
    <table class="ledger-table">
      <tr class="ledger-row"><td class="label">Route</td><td class="value">${data.origin} → ${data.destination}</td></tr>
      <tr class="ledger-row"><td class="label">Station</td><td class="value">${data.stationName}</td></tr>
      <tr class="ledger-row"><td class="label">Trip Reference</td><td class="value">${data.tripId.substring(0,8).toUpperCase()}</td></tr>
    </table>
    <p style="margin-top:16px;">Thank you for travelling with EataLyft Bus. We hope you had a comfortable journey.</p>
    <a href="https://eatalyft.cm/travel" class="btn">Book Your Next Trip →</a>
  `, 'Your trip has been completed.'),

  tripCancelled: (data: { name: string; origin: string; destination: string; tripId: string; stationName: string }) => baseLayout(`
    <div class="badge" style="background:rgba(239,68,68,0.15);color:#ef4444;border-color:rgba(239,68,68,0.3);">Trip Cancelled</div>
    <h2>Your Trip Was Cancelled, ${data.name} ❌</h2>
    <p>Unfortunately your bus trip from <strong>${data.origin}</strong> to <strong>${data.destination}</strong> has been cancelled by the station.</p>
    <table class="ledger-table">
      <tr class="ledger-row"><td class="label">Route</td><td class="value">${data.origin} → ${data.destination}</td></tr>
      <tr class="ledger-row"><td class="label">Station</td><td class="value">${data.stationName}</td></tr>
      <tr class="ledger-row"><td class="label">Trip Reference</td><td class="value">${data.tripId.substring(0,8).toUpperCase()}</td></tr>
    </table>
    <div class="highlight-box"><p>If you made a payment, a refund will be processed within 24–48 hours. Contact support if you have any questions.</p></div>
    <a href="https://eatalyft.cm/travel" class="btn">Find an Alternative Trip →</a>
  `, 'Your trip has been cancelled.'),

  vendorWelcome: (name: string) => baseLayout(`
    <div class="badge-dark">Vendor Hub</div>
    <h2>Your Restaurant is Now Live, ${name}! 🍽️</h2>
    <p>Congratulations! Your vendor profile on EataLyft is now active. Thousands of users can now discover and order from your menu.</p>
    <ul>
      <li>🍔 Update your menu with prices and photos</li>
      <li>📊 Track orders and revenue in real-time</li>
      <li>💰 Receive daily payouts to your account</li>
    </ul>
    <a href="https://eatalyft.cm/vendor/dashboard" class="btn">Access Vendor Dashboard →</a>
  `),

  // ─── SERVICE-SPECIFIC TRANSACTIONAL ──────────────────────────────────────

  /** 🚗 LyftGo — Ride confirmation */
  rideBooked: (data: {
    userName: string;
    bookingId: string;
    pickupLocation: string;
    dropoffLocation: string;
    dateTime: string;
    driverName?: string;
    vehicleDetails?: string;
    eta?: string;
    totalAmount: number;
    paymentMethod: string;
    trackingUrl?: string;
  }) => baseLayout(`
    <div class="badge">🚗 LyftGo · Ride Confirmed</div>
    <h2>Your ride is booked, ${data.userName}!</h2>
    <p>Your driver is on the way. Here are your trip details:</p>
    <table class="ledger-table">
      <tr class="ledger-row"><td class="label">Booking ID</td><td class="value">${data.bookingId.substring(0,10).toUpperCase()}</td></tr>
      <tr class="ledger-row"><td class="label">Pickup</td><td class="value">${data.pickupLocation}</td></tr>
      <tr class="ledger-row"><td class="label">Drop-off</td><td class="value">${data.dropoffLocation}</td></tr>
      <tr class="ledger-row"><td class="label">When</td><td class="value">${data.dateTime}</td></tr>
      ${data.driverName ? `<tr class="ledger-row"><td class="label">Driver</td><td class="value">${data.driverName}</td></tr>` : ''}
      ${data.vehicleDetails ? `<tr class="ledger-row"><td class="label">Vehicle</td><td class="value">${data.vehicleDetails}</td></tr>` : ''}
      ${data.eta ? `<tr class="ledger-row"><td class="label">ETA</td><td class="value" style="color:${ACCENT};">${data.eta}</td></tr>` : ''}
      <tr class="ledger-row"><td class="label">Payment</td><td class="value">${data.paymentMethod}</td></tr>
      <tr style="background:#f8fafc;"><td style="padding:20px 24px; font-weight:900; color:${DARK};">FARE</td><td style="padding:20px 24px; text-align:right; font-weight:900; color:${ACCENT}; font-size:20px;">₣${data.totalAmount.toLocaleString()}</td></tr>
    </table>
    <a href="${safeHref(data.trackingUrl || `https://eatalyft.cm/ride/${data.bookingId}`)}" class="btn">Track Ride →</a>
    <a href="https://eatalyft.cm/support" class="btn-outline">Contact Support</a>
  `, `Ride confirmed — ${data.pickupLocation} → ${data.dropoffLocation}`),

  /** 🍔 Eatz — Food order receipt */
  foodOrdered: (data: {
    userName: string;
    bookingId: string;
    restaurantName: string;
    orderItems: Array<{ name: string; qty: number; price: number }> | string;
    deliveryAddress: string;
    estimatedDeliveryTime: string;
    totalAmount: number;
    paymentMethod: string;
    trackingUrl?: string;
  }) => {
    const itemsHtml = Array.isArray(data.orderItems)
      ? data.orderItems.map(i =>
          `<li><span style="font-weight:700;">${i.qty}× ${i.name}</span><span style="float:right; color:${DARK};">₣${i.price.toLocaleString()}</span></li>`
        ).join('')
      : `<li>${data.orderItems}</li>`;
    return baseLayout(`
      <div class="badge">🍔 Eatz · Order Received</div>
      <h2>Your order is on the way, ${data.userName}!</h2>
      <p><strong>${data.restaurantName}</strong> is preparing your meal. We'll notify you when a delivery agent picks it up.</p>
      <table class="ledger-table">
        <tr class="ledger-row"><td class="label">Order ID</td><td class="value">${data.bookingId.substring(0,10).toUpperCase()}</td></tr>
        <tr class="ledger-row"><td class="label">Restaurant</td><td class="value">${data.restaurantName}</td></tr>
        <tr class="ledger-row"><td class="label">Deliver To</td><td class="value">${data.deliveryAddress}</td></tr>
        <tr class="ledger-row"><td class="label">Estimated Arrival</td><td class="value" style="color:${ACCENT};">${data.estimatedDeliveryTime}</td></tr>
        <tr class="ledger-row"><td class="label">Payment</td><td class="value">${data.paymentMethod}</td></tr>
      </table>
      <h3 style="margin:24px 0 12px; font-size:14px; color:${DARK}; text-transform:uppercase; letter-spacing:0.1em;">Your Items</h3>
      <ul style="background:#f8fafc; border-radius:16px; padding:16px 20px;">${itemsHtml}</ul>
      <table class="ledger-table">
        <tr style="background:#f8fafc;"><td style="padding:20px 24px; font-weight:900; color:${DARK};">TOTAL</td><td style="padding:20px 24px; text-align:right; font-weight:900; color:${ACCENT}; font-size:20px;">₣${data.totalAmount.toLocaleString()}</td></tr>
      </table>
      <a href="${safeHref(data.trackingUrl || `https://eatalyft.cm/orders/${data.bookingId}`)}" class="btn">View Order →</a>
    `, `Order from ${data.restaurantName} — ETA ${data.estimatedDeliveryTime}`);
  },

  /** 📦 Parcel shipment confirmation */
  parcelCreated: (data: {
    userName: string;
    bookingId: string;
    referenceCode: string;
    senderName: string;
    senderPhone: string;
    receiverName: string;
    receiverPhone: string;
    pickupLocation: string;
    dropoffLocation: string;
    parcelDescription: string;
    totalAmount: number;
    paymentMethod: string;
    trackingUrl?: string;
  }) => baseLayout(`
    <div class="badge">📦 Parcel · Shipment Created</div>
    <h2>Shipment confirmed, ${data.userName}!</h2>
    <p>Your parcel has been booked and assigned a tracking reference. Here's everything you need:</p>
    <table class="ledger-table">
      <tr class="ledger-row"><td class="label">Tracking ID</td><td class="value" style="color:${ACCENT};">${data.referenceCode}</td></tr>
      <tr class="ledger-row"><td class="label">Booking</td><td class="value">${data.bookingId.substring(0,10).toUpperCase()}</td></tr>
      <tr class="ledger-row"><td class="label">From</td><td class="value">${data.senderName} · ${data.senderPhone}</td></tr>
      <tr class="ledger-row"><td class="label">To</td><td class="value">${data.receiverName} · ${data.receiverPhone}</td></tr>
      <tr class="ledger-row"><td class="label">Pickup</td><td class="value">${data.pickupLocation}</td></tr>
      <tr class="ledger-row"><td class="label">Drop-off</td><td class="value">${data.dropoffLocation}</td></tr>
      <tr class="ledger-row"><td class="label">Description</td><td class="value">${data.parcelDescription}</td></tr>
      <tr class="ledger-row"><td class="label">Payment</td><td class="value">${data.paymentMethod}</td></tr>
      <tr style="background:#f8fafc;"><td style="padding:20px 24px; font-weight:900; color:${DARK};">TOTAL</td><td style="padding:20px 24px; text-align:right; font-weight:900; color:${ACCENT}; font-size:20px;">₣${data.totalAmount.toLocaleString()}</td></tr>
    </table>
    <div class="highlight-box"><p>📲 Share the tracking ID <strong>${data.referenceCode}</strong> with your receiver so they can follow the delivery.</p></div>
    <a href="${safeHref(data.trackingUrl || `https://eatalyft.cm/track/${data.bookingId}`)}" class="btn">Track Parcel →</a>
  `, `Parcel shipment ${data.referenceCode} created`),

  /** 🚌 Bus e-ticket with embedded QR code (localised EN/FR) */
  busTicketBooked: (data: {
    userName: string;
    bookingId: string;
    referenceCode: string;
    busCompany: string;
    pickupLocation: string;
    dropoffLocation: string;
    departureDateTime: string;
    seatNumber: string | string[];
    totalAmount: number;
    paymentMethod: string;
    qrCodeDataUrl: string;
    downloadUrl?: string;
    locale?: 'en' | 'fr';
  }) => {
    const seats = Array.isArray(data.seatNumber) ? data.seatNumber.join(', ') : data.seatNumber;
    const fr = data.locale === 'fr';
    const multi = Array.isArray(data.seatNumber) && data.seatNumber.length > 1;
    const t = fr
      ? {
          badge: '🚌 EataLyft Bus · Billet Électronique',
          heading: `Bon voyage, ${data.userName} ! 🎫`,
          intro: "Votre billet est confirmé. Présentez le code QR ci-dessous à l'embarquement — il fonctionne hors ligne.",
          scan: "Scannez à l'embarquement",
          passenger: 'Passager',
          busCompany: 'Compagnie',
          from: 'Départ',
          to: 'Arrivée',
          departure: 'Départ',
          seat: multi ? 'Sièges' : 'Siège',
          bookingRef: 'Référence',
          payment: 'Paiement',
          total: 'TOTAL PAYÉ',
          note: "⏰ Merci d'arriver à la gare <strong>30 minutes</strong> avant le départ, avec une pièce d'identité.",
          download: 'Télécharger le billet →',
          bookReturn: 'Réserver le retour',
          preview: `Billet bus ${data.referenceCode} — ${data.pickupLocation} → ${data.dropoffLocation}`,
        }
      : {
          badge: '🚌 EataLyft Bus · E-Ticket',
          heading: `Bon Voyage, ${data.userName}! 🎫`,
          intro: 'Your ticket is confirmed. Show the QR code below at boarding — it works offline.',
          scan: 'Scan at boarding',
          passenger: 'Passenger',
          busCompany: 'Bus Company',
          from: 'From',
          to: 'To',
          departure: 'Departure',
          seat: multi ? 'Seats' : 'Seat',
          bookingRef: 'Booking Ref',
          payment: 'Payment',
          total: 'TOTAL PAID',
          note: '⏰ Please arrive at the station <strong>30 minutes</strong> before departure. Carry a valid ID.',
          download: 'Download Ticket →',
          bookReturn: 'Book Return Trip',
          preview: `Bus ticket ${data.referenceCode} — ${data.pickupLocation} → ${data.dropoffLocation}`,
        };
    return baseLayout(`
      <div class="badge">${t.badge}</div>
      <h2>${t.heading}</h2>
      <p>${t.intro}</p>

      <div style="text-align:center; background:#fff; border:2px dashed ${ACCENT}; border-radius:20px; padding:24px; margin:24px 0;">
        <img src="${data.qrCodeDataUrl}" alt="Boarding QR Code" width="200" height="200" style="display:block; margin:0 auto; image-rendering:pixelated;"/>
        <p style="margin:14px 0 0; font-size:11px; color:${DARK}; font-weight:900; letter-spacing:0.2em; text-transform:uppercase;">${data.referenceCode}</p>
        <p style="margin:4px 0 0; font-size:10px; color:#94a3b8;">${t.scan}</p>
      </div>

      <table class="ledger-table">
        <tr class="ledger-row"><td class="label">${t.passenger}</td><td class="value">${data.userName}</td></tr>
        <tr class="ledger-row"><td class="label">${t.busCompany}</td><td class="value">${data.busCompany}</td></tr>
        <tr class="ledger-row"><td class="label">${t.from}</td><td class="value">${data.pickupLocation}</td></tr>
        <tr class="ledger-row"><td class="label">${t.to}</td><td class="value">${data.dropoffLocation}</td></tr>
        <tr class="ledger-row"><td class="label">${t.departure}</td><td class="value" style="color:${ACCENT};">${data.departureDateTime}</td></tr>
        <tr class="ledger-row"><td class="label">${t.seat}</td><td class="value" style="font-size:16px; color:${ACCENT};">${seats}</td></tr>
        <tr class="ledger-row"><td class="label">${t.bookingRef}</td><td class="value">${data.bookingId.substring(0,10).toUpperCase()}</td></tr>
        <tr class="ledger-row"><td class="label">${t.payment}</td><td class="value">${data.paymentMethod}</td></tr>
        <tr style="background:#f8fafc;"><td style="padding:20px 24px; font-weight:900; color:${DARK};">${t.total}</td><td style="padding:20px 24px; text-align:right; font-weight:900; color:${ACCENT}; font-size:20px;">₣${data.totalAmount.toLocaleString()}</td></tr>
      </table>

      <div class="highlight-box"><p>${t.note}</p></div>

      <a href="${safeHref(data.downloadUrl || `https://eatalyft.cm/history/bus/${data.bookingId}`)}" class="btn">${t.download}</a>
      <a href="https://eatalyft.cm/travel" class="btn-outline">${t.bookReturn}</a>
    `, t.preview);
  },

  /** 💰 EataPay wallet top-up confirmation */
  walletFunded: (data: {
    userName: string;
    transactionId: string;
    amount: number;
    previousBalance: number;
    newBalance: number;
    paymentMethod: string;
    dateTime: string;
  }) => baseLayout(`
    <div class="badge-dark">💰 EataPay · Wallet Funded</div>
    <h2>Top-up successful, ${data.userName}!</h2>
    <p>Your wallet has been credited. Here's a summary of the transaction:</p>
    <table class="ledger-table">
      <tr class="ledger-row"><td class="label">Transaction ID</td><td class="value">${data.transactionId.substring(0,12).toUpperCase()}</td></tr>
      <tr class="ledger-row"><td class="label">Date</td><td class="value">${data.dateTime}</td></tr>
      <tr class="ledger-row"><td class="label">Method</td><td class="value">${data.paymentMethod}</td></tr>
      <tr class="ledger-row"><td class="label">Previous Balance</td><td class="value">₣${data.previousBalance.toLocaleString()}</td></tr>
      <tr class="ledger-row"><td class="label">Amount Funded</td><td class="value" style="color:${ACCENT};">+ ₣${data.amount.toLocaleString()}</td></tr>
      <tr style="background:#f8fafc;"><td style="padding:20px 24px; font-weight:900; color:${DARK};">NEW BALANCE</td><td style="padding:20px 24px; text-align:right; font-weight:900; color:${ACCENT}; font-size:22px;">₣${data.newBalance.toLocaleString()}</td></tr>
    </table>
    <div class="highlight-box"><p>🔒 If you didn't authorise this top-up, contact support immediately.</p></div>
    <a href="https://eatalyft.cm/wallet" class="btn">View Wallet →</a>
  `, `Wallet funded — ₣${data.amount.toLocaleString()} via ${data.paymentMethod}`),
};
