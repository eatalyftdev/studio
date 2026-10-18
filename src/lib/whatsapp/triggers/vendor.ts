/**
 * @fileOverview EataLyft — WhatsApp Vendor New Order Trigger
 */

import { sendTemplateMessage } from '../sendMessage';
import { sendAdminAlert } from './adminAlert';
import type { VendorOrder } from '../types';

export async function notifyVendorNewOrder(order: VendorOrder): Promise<void> {
  const itemsList = order.items
    .map((item, idx) => `${idx + 1}. ${item.qty}x ${item.name}`)
    .join('\n');

  await sendTemplateMessage({
    to: order.vendor.phone,
    templateName: 'eatalyft_vendor_new_order',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: order.vendor.name },
        { type: 'text', text: order.id },
        { type: 'text', text: order.customer.name },
        { type: 'text', text: itemsList },
        { type: 'text', text: `${order.currency} ${order.total}` },
        { type: 'text', text: order.deliveryType },
        { type: 'text', text: order.scheduledTime },
      ],
    }],
    relatedService: 'vendor',
    relatedId: order.id,
  });

  await sendAdminAlert({
    serviceType: 'Vendor',
    eventType: 'New Order',
    referenceId: order.id,
    userPhone: order.vendor.phone,
    amount: `${order.currency} ${order.total}`,
    details: `${order.vendor.name} — ${order.items.length} item(s)`,
  }).catch(() => {});
}
