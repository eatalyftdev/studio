/**
 * @fileOverview EataLyft — WhatsApp Food Order Triggers
 */

import { sendTemplateMessage } from '../sendMessage';
import { sendAdminAlert } from './adminAlert';
import type { FoodOrder, FoodOrderWithAgent } from '../types';

export async function notifyFoodOrderConfirmed(order: FoodOrder): Promise<void> {
  await sendTemplateMessage({
    to: order.customer.phone,
    templateName: 'eatalyft_food_order_confirmed',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: order.customer.name },
        { type: 'text', text: order.id },
        { type: 'text', text: order.restaurant.name },
        { type: 'text', text: order.items.map(i => `${i.qty}x ${i.name}`).join(', ') },
        { type: 'text', text: `${order.currency} ${order.total}` },
        { type: 'text', text: String(order.estimatedMinutes) },
        { type: 'text', text: order.deliveryAddress },
      ],
    }],
    relatedService: 'food_order',
    relatedId: order.id,
  });

  await sendAdminAlert({
    serviceType: 'Food Order',
    eventType: 'New Order Confirmed',
    referenceId: order.id,
    userPhone: order.customer.phone,
    amount: `${order.currency} ${order.total}`,
    details: `${order.restaurant.name} — ${order.items.length} item(s)`,
  }).catch(() => {});
}

export async function notifyFoodOrderDelivered(
  order: Pick<FoodOrder, 'id' | 'customer' | 'restaurant' | 'deliveryAddress' | 'currency' | 'total'>,
): Promise<void> {
  await sendTemplateMessage({
    to: order.customer.phone,
    templateName: 'eatalyft_food_order_delivered',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: order.customer.name },
        { type: 'text', text: order.id },
        { type: 'text', text: order.restaurant.name },
        { type: 'text', text: order.deliveryAddress },
        { type: 'text', text: `${order.currency} ${order.total}` },
      ],
    }],
    relatedService: 'food_order',
    relatedId: order.id,
  });

  await sendAdminAlert({
    serviceType: 'Food Order',
    eventType: 'Order Delivered',
    referenceId: order.id,
    userPhone: order.customer.phone,
    amount: `${order.currency} ${order.total}`,
    details: `${order.restaurant.name} → ${order.deliveryAddress}`,
  }).catch(() => {});
}

export async function notifyDeliveryAgentAssigned(
  order: FoodOrder,
  agent: FoodOrderWithAgent['agent'],
): Promise<void> {
  await sendTemplateMessage({
    to: order.customer.phone,
    templateName: 'eatalyft_delivery_agent_assigned',
    languageCode: 'en',
    components: [
      {
        type: 'header',
        parameters: [{ type: 'image', image: { link: agent.photoUrl } }],
      },
      {
        type: 'body',
        parameters: [
          { type: 'text', text: order.customer.name },
          { type: 'text', text: order.id },
          { type: 'text', text: agent.name },
          { type: 'text', text: agent.phone },
          { type: 'text', text: agent.photoUrl },
          { type: 'text', text: agent.vehicle },
          { type: 'text', text: String(agent.eta) },
        ],
      },
    ],
    relatedService: 'food_order',
    relatedId: order.id,
  });
}
