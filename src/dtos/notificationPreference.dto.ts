import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

const NOTIFICATION_TYPES = [
  'new_login_detected',
  'password_changed',
  'employee_updates',
  'leave_request',
  'overtime_request',
  'documents_signature',
  'onboarding_updated',
  'offboarding_updated',
  'leave_request_submitted',
  'overtime_request_submitted',
] as const;

export interface UpdatePreferencesInput {
  preferences: { type: string; enabled: boolean }[];
}

export const updatePreferencesSchema = z
  .object({
    preferences: z
      .array(
        z.object({
          type: z.string().min(1),
          enabled: z.boolean(),
        }),
      )
      .min(1, 'At least one preference is required'),
  })
  .openapi('NotificationPreferencesUpdateInput');

export const notificationPreferenceSchema = z
  .object({
    type: z.enum(NOTIFICATION_TYPES),
    group: z.enum(['security', 'email']),
    label: z.string().openapi({ example: 'New Login Detected' }),
    description: z.string().openapi({
      description: 'Plain-language explanation of what triggers this notification, meant for a UI tooltip.',
      example: 'Email me when my account is signed into from a device or location not seen before.',
    }),
    enabled: z.boolean(),
  })
  .openapi('NotificationPreference', {
    description:
      "Only the notification types relevant to the caller's role are returned. Types with no stored row default to enabled. Even when enabled, delivery still requires the server's MAIL_HOST to be configured. " +
      'admin sees new_login_detected, password_changed, employee_updates; lead additionally sees leave_request_submitted, overtime_request_submitted; employee/intern see security + employee_updates + leave_request, overtime_request, documents_signature, onboarding_updated, offboarding_updated.',
  });

export function toUpdatePreferencesInput(body: unknown): UpdatePreferencesInput {
  return bindAndValidate(updatePreferencesSchema, body, 'preferences array (type, enabled) is required');
}
