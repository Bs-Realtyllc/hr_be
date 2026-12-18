import '../openapi/zod-extend';
import { z } from 'zod';

const CHANNEL_TYPES = ['text', 'voice', 'announcement'] as const;
const REQUIRED_ROLES = ['admin', 'lead', 'employee', 'intern'] as const;
const MEMBER_ROLES = ['admin', 'member', 'readonly'] as const;
const PRESENCE_STATUSES = ['online', 'away', 'dnd', 'offline'] as const;

export const categorySchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    position: z.number().int(),
    created_by: z.number().int().optional(),
    created_at: z.string().datetime().optional(),
  })
  .openapi('InboxCategory');

export const categoryBodySchema = z
  .object({ name: z.string().trim().min(1), position: z.coerce.number().int().optional() })
  .openapi('InboxCategoryRequest');

export const channelSchema = z
  .object({
    id: z.number().int(),
    name: z.string().openapi({ description: 'Slugified from the name sent on create (lowercase, hyphens).' }),
    type: z.enum(CHANNEL_TYPES),
    category: z.enum(['text', 'voice']),
    category_id: z.number().int().nullable(),
    category_name: z.string().nullable().optional(),
    description: z.string().nullable(),
    position: z.number().int().nullable(),
    required_role: z.enum(REQUIRED_ROLES).nullable(),
    is_archived: z.union([z.literal(0), z.literal(1)]),
    is_private: z.union([z.literal(0), z.literal(1)]),
    created_at: z.string().datetime().optional(),
    updated_at: z.string().datetime().optional(),
    created_by: z.number().int().optional(),
    updated_by: z.number().int().optional(),
  })
  .openapi('InboxChannel');

export const createChannelBodySchema = z
  .object({
    name: z.string().trim().min(1),
    type: z.enum(CHANNEL_TYPES),
    description: z.string().optional(),
    required_role: z.enum(REQUIRED_ROLES).optional(),
    category_id: z.coerce.number().int().optional(),
    is_private: z.boolean().optional(),
  })
  .openapi('InboxChannelCreateRequest');

export const updateChannelBodySchema = createChannelBodySchema.omit({ type: true }).partial().openapi('InboxChannelUpdateRequest');

export const setMemberRoleBodySchema = z.object({ role: z.enum(MEMBER_ROLES) }).openapi('InboxSetMemberRoleRequest');

const reactionSchema = z.object({ emoji: z.string(), users: z.array(z.number().int()) });

export const channelMessageSchema = z
  .object({
    id: z.string().openapi({ description: 'MongoDB ObjectId as a string.' }),
    channel_id: z.number().int(),
    employee_id: z.number().int(),
    author_name: z.string(),
    author_designation: z.string().nullable().optional(),
    content: z.string(),
    is_edited: z.union([z.literal(0), z.literal(1)]),
    is_pinned: z.union([z.literal(0), z.literal(1)]),
    reply_to_id: z.string().nullable(),
    reply_to_content: z.string().nullable().optional(),
    reply_to_author: z.string().nullable().optional(),
    created_at: z.string().datetime(),
    updated_at: z.string().datetime().optional(),
    reactions: z.array(reactionSchema).optional(),
  })
  .openapi('InboxChannelMessage');

export const sendMessageBodySchema = z
  .object({
    content: z.string().trim().min(1).max(4000),
    reply_to_id: z.string().optional().openapi({ description: 'Id of the channel message being replied to.' }),
  })
  .openapi('InboxSendMessageRequest');

export const editMessageBodySchema = z.object({ content: z.string().trim().min(1) }).openapi('InboxEditMessageRequest');

export const reactionBodySchema = z
  .object({ emoji: z.string().max(12) })
  .openapi('InboxReactionRequest', { description: 'Toggles the reaction: adds it if the caller has not reacted with this emoji yet, removes it otherwise.' });

export const dmConversationSchema = z
  .object({
    partner_id: z.number().int(),
    partner_name: z.string(),
    partner_designation: z.string(),
    last_message: z.string().nullable(),
    last_at: z.string().datetime().nullable(),
    unread: z.number().int(),
  })
  .openapi('InboxDmConversation');

export const dmMessageSchema = z
  .object({
    id: z.string(),
    from_employee_id: z.number().int(),
    to_employee_id: z.number().int(),
    content: z.string(),
    is_edited: z.union([z.literal(0), z.literal(1)]),
    is_read: z.union([z.literal(0), z.literal(1)]),
    created_at: z.string().datetime(),
    author_name: z.string(),
  })
  .openapi('InboxDmMessage');

export const sendDmBodySchema = z.object({ content: z.string().trim().min(1).max(4000) }).openapi('InboxSendDmRequest');

export const forwardMessageBodySchema = z
  .object({
    targetId: z.coerce.number().int(),
    targetType: z.enum(['channel', 'dm']),
  })
  .openapi('InboxForwardMessageRequest');

export const voiceTokenResponseSchema = z
  .object({ token: z.string(), url: z.string(), room: z.string() })
  .openapi('InboxVoiceTokenResponse');

export const voiceOccupantSchema = z.object({ employee_id: z.number().int(), name: z.string() }).openapi('InboxVoiceOccupant');

export const voicePresenceEntrySchema = z
  .object({ channel_id: z.number().int(), employee_id: z.number().int(), name: z.string() })
  .openapi('InboxVoicePresenceEntry');

export const updatePresenceBodySchema = z.object({ status: z.enum(PRESENCE_STATUSES) }).openapi('InboxUpdatePresenceRequest');

export const presenceResponseSchema = z
  .object({ employee_id: z.number().int(), status: z.enum(PRESENCE_STATUSES) })
  .openapi('InboxPresenceResponse');

export const uploadDmAudioResponseSchema = z
  .object({
    key: z.string(),
    presignedUrl: z.string().openapi({ description: 'Proxy URL through this API, carrying its own short-lived signed token.' }),
  })
  .openapi('InboxUploadDmAudioResponse');
