/**
 * @fileOverview BACKWARD-COMPAT SHIM — re-exports everything from meta-whatsapp.ts
 *
 * The self-hosted WAHA gateway has been retired. All WhatsApp messaging now
 * goes through the Meta Cloud API via src/lib/meta-whatsapp.ts.
 *
 * Existing imports of the form:
 *   import { wahaClient, buildTemplateMessage, ... } from '@/lib/waha'
 * continue to work unchanged.
 */

export {
  buildTemplateMessage,
  sendText,
  sendAudio,
  sendLocalisedNotification,
  sendNotificationWhatsApp,
  sendMetaTemplate,
  wahaClient,
  checkMetaStatus,
  isMetaConfigured,
  type WaTemplate,
  type WahaTemplate,
  type MetaTemplate,
  type WahaUser,
  type MetaUser,
  type NotificationUser,
  type MetaSendResult,
  type WahaSendResult,
} from '@/lib/meta-whatsapp';
