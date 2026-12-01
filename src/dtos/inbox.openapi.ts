import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  categorySchema,
  categoryBodySchema,
  channelSchema,
  createChannelBodySchema,
  updateChannelBodySchema,
  setMemberRoleBodySchema,
  channelMessageSchema,
  sendMessageBodySchema,
  editMessageBodySchema,
  reactionBodySchema,
  dmConversationSchema,
  dmMessageSchema,
  sendDmBodySchema,
  forwardMessageBodySchema,
  voiceTokenResponseSchema,
  voiceOccupantSchema,
  voicePresenceEntrySchema,
  updatePresenceBodySchema,
  presenceResponseSchema,
  uploadDmAudioResponseSchema,
} from './inbox.dto';

createApiDoc({
  method: 'get',
  path: '/api/inbox/audio/{key}',
  tags: ['Inbox'],
  summary: 'Stream a voice message audio file',
  description:
    'Proxies the file from MinIO. Not protected by the Bearer header — native <audio> elements can\'t send one — access is granted by the `token` query parameter from the message\'s audio URL.',
  params: z.object({ key: z.string() }),
  query: z.object({ token: z.string() }),
  response: z.string(),
  responseContentType: 'audio/mpeg',
  successDescription: 'Audio stream',
  auth: false,
  errors: { 400: 'Invalid audio key', 404: 'Audio not found' },
});

createApiDoc({
  method: 'get',
  path: '/api/inbox/categories',
  tags: ['Inbox'],
  summary: 'List channel categories',
  response: z.array(categorySchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/categories',
  tags: ['Inbox'],
  summary: 'Create a channel category',
  description: 'Admin only.',
  body: categoryBodySchema,
  response: categorySchema,
  successStatus: 201,
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'patch',
  path: '/api/inbox/categories/{id}',
  tags: ['Inbox'],
  summary: 'Rename or reposition a category',
  description: 'Admin only.',
  params: z.object({ id: z.number().int() }),
  body: categoryBodySchema.partial(),
  response: z.object({ ok: z.boolean() }),
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'delete',
  path: '/api/inbox/categories/{id}',
  tags: ['Inbox'],
  summary: 'Delete a category',
  description: 'Admin only.',
  params: z.object({ id: z.number().int() }),
  response: z.object({ ok: z.boolean() }),
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'get',
  path: '/api/inbox/channels',
  tags: ['Inbox'],
  summary: 'List channels visible to the caller',
  description: 'Non-archived channels, filtered by required_role and private-channel membership.',
  response: z.array(channelSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/channels',
  tags: ['Inbox'],
  summary: 'Create a channel',
  description: 'Admin only. name is slugified (lowercase, non-alphanumerics become hyphens).',
  body: createChannelBodySchema,
  response: channelSchema,
  successStatus: 201,
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'patch',
  path: '/api/inbox/channels/{channelId}',
  tags: ['Inbox'],
  summary: 'Update a channel',
  description: 'Admin only.',
  params: z.object({ channelId: z.number().int() }),
  body: updateChannelBodySchema,
  response: channelSchema,
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'delete',
  path: '/api/inbox/channels/{channelId}',
  tags: ['Inbox'],
  summary: 'Delete a channel',
  description: 'Admin only.',
  params: z.object({ channelId: z.number().int() }),
  response: z.object({ id: z.number().int() }),
  auth: true,
  roles: ['admin'],
  errors: { 404: 'Channel not found' },
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/channels/{channelId}/read',
  tags: ['Inbox'],
  summary: 'Mark a channel as read',
  params: z.object({ channelId: z.number().int() }),
  response: z.object({ ok: z.boolean() }),
  auth: true,
});

createApiDoc({
  method: 'put',
  path: '/api/inbox/channels/{channelId}/members/{employeeId}/role',
  tags: ['Inbox'],
  summary: "Set a member's role in a (private) channel",
  description: 'Admin, or that channel\'s own admin-role member.',
  params: z.object({ channelId: z.number().int(), employeeId: z.number().int() }),
  body: setMemberRoleBodySchema,
  response: z.object({ ok: z.boolean() }),
  auth: true,
  errors: { 403: 'Channel admin only' },
});

createApiDoc({
  method: 'delete',
  path: '/api/inbox/channels/{channelId}/members/{employeeId}',
  tags: ['Inbox'],
  summary: 'Remove a member from a private channel',
  description: 'Admin only.',
  params: z.object({ channelId: z.number().int(), employeeId: z.number().int() }),
  response: z.object({ ok: z.boolean() }),
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'get',
  path: '/api/inbox/channels/{channelId}/messages',
  tags: ['Inbox'],
  summary: 'List messages in a channel',
  params: z.object({ channelId: z.number().int() }),
  query: z.object({
    limit: z.number().int().optional().openapi({ description: 'Capped at 100.', default: 50 }),
    before: z.string().optional().openapi({ description: 'ISO date-time — only messages created before this.' }),
  }),
  response: z.array(channelMessageSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/channels/{channelId}/messages',
  tags: ['Inbox'],
  summary: 'Send a message to a channel',
  description:
    'Rejected for voice channels. Announcement channels can only be posted to by admin/lead. Private channels require membership (checked service-side).',
  params: z.object({ channelId: z.number().int() }),
  body: sendMessageBodySchema,
  response: channelMessageSchema,
  successStatus: 201,
  auth: true,
  errors: {
    400: 'Message empty, too long (max 4000 chars), or channel is a voice channel',
    403: 'Only admins/leads can post in announcement channels',
    404: 'Channel not found',
  },
});

createApiDoc({
  method: 'patch',
  path: '/api/inbox/messages/{messageId}',
  tags: ['Inbox'],
  summary: 'Edit a channel message',
  description: 'Only the author may edit their own message.',
  params: z.object({ messageId: z.string() }),
  body: editMessageBodySchema,
  response: z.object({ id: z.string(), content: z.string(), is_edited: z.literal(1) }),
  auth: true,
  errors: { 400: 'Content cannot be empty', 403: 'You can only edit your own messages', 404: 'Message not found' },
});

createApiDoc({
  method: 'delete',
  path: '/api/inbox/messages/{messageId}',
  tags: ['Inbox'],
  summary: 'Delete a channel message',
  description: 'The author, or an admin, may delete it. Soft delete.',
  params: z.object({ messageId: z.string() }),
  response: z.object({ id: z.string() }),
  auth: true,
  errors: { 403: 'You can only delete your own messages', 404: 'Message not found' },
});

createApiDoc({
  method: 'patch',
  path: '/api/inbox/messages/{messageId}/pin',
  tags: ['Inbox'],
  summary: 'Toggle pin on a channel message',
  description: 'Admin/lead only.',
  params: z.object({ messageId: z.string() }),
  response: z.object({ id: z.string(), is_pinned: z.boolean() }),
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 404: 'Message not found' },
});

createApiDoc({
  method: 'get',
  path: '/api/inbox/channels/{channelId}/pins',
  tags: ['Inbox'],
  summary: 'List pinned messages in a channel',
  params: z.object({ channelId: z.number().int() }),
  response: z.array(channelMessageSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/messages/{messageId}/save',
  tags: ['Inbox'],
  summary: 'Save a message for later',
  params: z.object({ messageId: z.string() }),
  response: z.object({ id: z.string(), saved: z.literal(true) }),
  successStatus: 201,
  auth: true,
  errors: { 404: 'Message not found' },
});

createApiDoc({
  method: 'delete',
  path: '/api/inbox/messages/{messageId}/save',
  tags: ['Inbox'],
  summary: 'Unsave a message',
  params: z.object({ messageId: z.string() }),
  response: z.object({ id: z.string(), saved: z.literal(false) }),
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/inbox/saved',
  tags: ['Inbox'],
  summary: "List the caller's saved messages",
  response: z.array(channelMessageSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/messages/{messageId}/forward',
  tags: ['Inbox'],
  summary: 'Forward a message to another channel or DM',
  description: 'The forwarded copy is prefixed with "↩ ". Works for both channel messages and DMs as the source.',
  params: z.object({ messageId: z.string() }),
  body: forwardMessageBodySchema,
  response: z.object({ id: z.union([z.string(), z.number()]), forwarded: z.literal(true) }),
  successStatus: 201,
  auth: true,
  errors: {
    400: 'Cannot forward to yourself (when targetType is dm)',
    403: 'Only admins/leads can post in announcement channels, or you are read-only / not a member of the target private channel',
    404: 'Message not found, or target channel not found',
  },
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/messages/{messageId}/reactions',
  tags: ['Inbox'],
  summary: 'Toggle an emoji reaction on a channel message',
  params: z.object({ messageId: z.string() }),
  body: reactionBodySchema,
  response: z.object({ message_id: z.string(), reactions: z.array(z.object({ emoji: z.string(), users: z.array(z.number().int()) })) }),
  auth: true,
  errors: { 400: 'Invalid emoji', 404: 'Message not found' },
});

createApiDoc({
  method: 'get',
  path: '/api/inbox/dms',
  tags: ['Inbox'],
  summary: "List the caller's DM conversations",
  response: z.array(dmConversationSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/dms/audio',
  tags: ['Inbox'],
  summary: 'Upload a voice message for a DM',
  description: 'Multipart upload (field name "audio"). Stored in MinIO; returns a proxy URL carrying its own short-lived signed token — send that URL as the DM content.',
  multipartBody: z.object({ audio: z.string().openapi({ type: 'string', format: 'binary' } as any) }),
  response: uploadDmAudioResponseSchema,
  auth: true,
  errors: { 400: 'No audio file uploaded' },
});

createApiDoc({
  method: 'get',
  path: '/api/inbox/audio/{key}/refresh-url',
  tags: ['Inbox'],
  summary: 'Mint a fresh signed URL for an audio key',
  description: 'Call this once the token on a previously returned audio URL has expired.',
  params: z.object({ key: z.string() }),
  response: z.object({ url: z.string() }),
  auth: true,
  errors: { 400: 'Invalid audio key' },
});

createApiDoc({
  method: 'get',
  path: '/api/inbox/dms/{partnerId}/messages',
  tags: ['Inbox'],
  summary: 'List DM messages with one partner',
  description: 'Also marks those messages as read for the caller.',
  params: z.object({ partnerId: z.number().int() }),
  query: z.object({
    limit: z.number().int().optional().openapi({ description: 'Capped at 100.', default: 50 }),
    before: z.string().optional().openapi({ description: 'ISO date-time — only messages created before this.' }),
  }),
  response: z.array(dmMessageSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/dms/{partnerId}/messages',
  tags: ['Inbox'],
  summary: 'Send a DM',
  params: z.object({ partnerId: z.number().int() }),
  body: sendDmBodySchema,
  response: z.object({ id: z.string() }),
  successStatus: 201,
  auth: true,
  errors: { 400: 'Message empty, too long (max 4000 chars), or cannot DM yourself' },
});

createApiDoc({
  method: 'patch',
  path: '/api/inbox/dm-messages/{messageId}',
  tags: ['Inbox'],
  summary: 'Edit a DM',
  description: 'Only the sender may edit their own message.',
  params: z.object({ messageId: z.string() }),
  body: editMessageBodySchema,
  response: z.object({ id: z.string(), content: z.string(), is_edited: z.literal(1) }),
  auth: true,
  errors: { 400: 'Content cannot be empty' },
});

createApiDoc({
  method: 'delete',
  path: '/api/inbox/dm-messages/{messageId}',
  tags: ['Inbox'],
  summary: 'Delete a DM',
  description: 'Only the sender may delete their own message. Soft delete.',
  params: z.object({ messageId: z.string() }),
  response: z.object({ id: z.string() }),
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/inbox/voice',
  tags: ['Inbox'],
  summary: 'Current occupants of every voice channel',
  response: z.array(voicePresenceEntrySchema),
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/inbox/voice/{channelId}/token',
  tags: ['Inbox'],
  summary: 'Get a LiveKit token to join a voice channel',
  params: z.object({ channelId: z.number().int() }),
  response: voiceTokenResponseSchema,
  auth: true,
  errors: { 404: 'Voice channel not found', 503: 'LiveKit not configured on this server' },
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/voice/{channelId}/join',
  tags: ['Inbox'],
  summary: 'Join a voice channel',
  description: 'Drops the caller from any other voice channel they were in first (one voice channel at a time).',
  params: z.object({ channelId: z.number().int() }),
  response: z.array(voiceOccupantSchema),
  successDescription: 'Occupants of the joined channel',
  auth: true,
  errors: { 404: 'Voice channel not found' },
});

createApiDoc({
  method: 'post',
  path: '/api/inbox/voice/{channelId}/leave',
  tags: ['Inbox'],
  summary: 'Leave a voice channel',
  params: z.object({ channelId: z.number().int() }),
  response: z.array(voiceOccupantSchema),
  successDescription: 'Remaining occupants of the channel',
  auth: true,
});

createApiDoc({
  method: 'put',
  path: '/api/inbox/presence',
  tags: ['Inbox'],
  summary: "Set the caller's presence status",
  body: updatePresenceBodySchema,
  response: presenceResponseSchema,
  auth: true,
});
