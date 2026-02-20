/**
 * @fileOverview Universal Email Template Registry.
 * Brand-aligned HTML nodes for the Horizon 2.0 ecosystem.
 */

const ACCENT_COLOR = "#f20d0d";

const baseLayout = (content: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: 'Plus Jakarta Sans', Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1c2434; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 24px; overflow: hidden; margin-top: 40px; margin-bottom: 40px; border: 1px solid #e2e8f0; }
    .header { padding: 40px; text-align: center; background-color: #1c2434; color: white; }
    .content { padding: 40px; line-height: 1.6; }
    .footer { padding: 24px; text-align: center; font-size: 10px; color: #64748b; background-color: #f1f5f9; text-transform: uppercase; letter-spacing: 0.1em; }
    .button { display: inline-block; padding: 16px 32px; background-color: ${ACCENT_COLOR}; color: white !important; text-decoration: none; border-radius: 12px; font-weight: 800; font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; margin-top: 24px; }
    .badge { display: inline-block; padding: 4px 12px; background: #fef2f2; color: ${ACCENT_COLOR}; border-radius: 8px; font-size: 10px; font-weight: 800; text-transform: uppercase; margin-bottom: 16px; }
    h1 { margin: 0; font-size: 24px; font-weight: 900; letter-spacing: -0.02em; text-transform: uppercase; }
    p { margin: 0 0 16px; color: #475569; }
    .ledger-table { width: 100%; border-collapse: collapse; margin: 24px 0; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; }
    .ledger-row td { padding: 12px 24px; font-size: 12px; border-bottom: 1px solid #f1f5f9; }
    .label { font-weight: 800; color: #64748b; text-transform: uppercase; font-size: 10px; }
    .value { text-align: right; font-weight: 800; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>EATALYFT</h1>
      <p style="color: rgba(255,255,255,0.6); font-size: 10px; letter-spacing: 0.2em; margin: 8px 0 0;">One App, Infinite Moves.</p>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      © ${new Date().getFullYear()} EATALYFT TECHNOLOGIES LTD • HORIZON PROTOCOL AM-04
    </div>
  </div>
</body>
</html>
`;

export const templates = {
  welcome: (name: string) => baseLayout(`
    <div class="badge">Ecosystem Entry</div>
    <h2>Welcome to the Hub, ${name}!</h2>
    <p>Your unique node in the Eatalyft ecosystem is now active. Whether you need an elite ride, a gourmet meal, or precision logistics, your city is now at your command.</p>
    <p>Access your dashboard to synchronize your identity and top-up your EataPay wallet.</p>
    <a href="https://eatalyft.cm/dashboard" class="button">Access Terminal</a>
  `),

  passwordReset: (resetUrl: string) => baseLayout(`
    <div class="badge">Security Protocol</div>
    <h2>Reset Your Master Key</h2>
    <p>A request was received to re-initialize the security manifest for your account. Click the button below to establish a new access key.</p>
    <p>If you did not request this, please ignore this alert. Your current node remains secure.</p>
    <a href="${resetUrl}" class="button">Reset Access Key</a>
  `),

  invoice: (data: { type: string, id: string, amount: number, tax?: number, fees?: number, date: string, route?: string }) => baseLayout(`
    <div class="badge">Financial Finality</div>
    <h2>Mission Complete: #${data.id.substring(0,8).toUpperCase()}</h2>
    <p>A settlement for your ${data.type} mission has been verified and recorded in the global ledger.</p>
    <div class="ledger-table">
      <table style="width: 100%; border-collapse: collapse;">
        <tr class="ledger-row"><td class="label">Vertical</td><td class="value">${data.type.toUpperCase()}</td></tr>
        <tr class="ledger-row"><td class="label">Manifest Sync</td><td class="value">${data.date}</td></tr>
        ${data.route ? `<tr class="ledger-row"><td class="label">Corridor</td><td class="value">${data.route}</td></tr>` : ''}
        ${data.tax ? `<tr class="ledger-row"><td class="label">Platform Tax</td><td class="value" style="color: ${ACCENT_COLOR};">₣${data.tax.toLocaleString()}</td></tr>` : ''}
        ${data.fees ? `<tr class="ledger-row"><td class="label">Logistics & Insurance</td><td class="value">₣${data.fees.toLocaleString()}</td></tr>` : ''}
        <tr style="background: #f8fafc;"><td style="padding: 20px 24px; font-weight: 900; color: #1c2434;">TOTAL SETTLEMENT</td><td style="padding: 20px 24px; text-align: right; font-weight: 900; color: ${ACCENT_COLOR}; font-size: 20px;">₣${data.amount.toLocaleString()}</td></tr>
      </table>
    </div>
    <a href="https://eatalyft.cm/history/${data.type.toLowerCase()}/${data.id}" class="button">View Official Manifest</a>
  `)
};
