import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  createBodySchema,
  updateBodySchema,
  issueResponseSchema,
  commentBodySchema,
  issueCommentResponseSchema,
  issueActivityResponseSchema,
  labelBodySchema,
  linkBodySchema,
  issueLinkResponseSchema,
  issueAttachmentResponseSchema,
} from './issue.dto';

const projectIdParam = z.object({ id: z.number().int().openapi({ description: 'Project id' }) });
const issueIdParams = z.object({
  id: z.number().int().openapi({ description: 'Project id' }),
  iid: z.number().int().openapi({ description: 'Issue id' }),
});

createApiDoc({
  method: 'get',
  path: '/api/issues/mine',
  tags: ['Issues'],
  summary: 'My work across every project',
  description:
    "Every open (not done/cancelled) issue assigned to the caller, across every project they're on — unlike every other issue endpoint, not scoped to one project. Each issue carries project_name since the caller's own board context doesn't apply here.",
  response: z.array(issueResponseSchema),
  successDescription: "Array of the caller's open issues across all projects",
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/issues',
  tags: ['Issues'],
  summary: 'List issues in a project',
  params: projectIdParam,
  response: z.array(issueResponseSchema),
  successDescription:
    'Array of issues, each with its resolved labels. Capped at 500 rows as a safety limit, not pagination — use GET .../issues/count to detect when a project has more than that.',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/projects/{id}/issues',
  tags: ['Issues'],
  summary: 'Create an issue',
  description:
    "Caller must be a project member, or admin/lead. Hierarchy rules are enforced server-side: epics cannot have a parent_issue_id; subtasks require one pointing at a story/task/bug; story/task/bug may optionally point at an epic. assignee_id must be an existing, non-terminated employee. start_date cannot be after due_date when both are set. Creating an issue already set to status 'done' requires an assignee_id. Assigning the issue sends the assignee an issue_assigned notification (subject to their notification preference), skipped if they're also the creator.",
  params: projectIdParam,
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: {
    400: "Validation failure, an invalid hierarchy, an unknown/terminated assignee, start_date after due_date, or status 'done' with no assignee",
    403: 'Not a project member and not admin/lead',
  },
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/issues/count',
  tags: ['Issues'],
  summary: 'Total issue count for a project',
  description: 'Lets the frontend tell whether GET .../issues (capped at 500 rows) is actually showing everything.',
  params: projectIdParam,
  response: z.object({ total: z.number().int() }),
  successDescription: 'Total number of issues in the project',
  auth: true,
});

createApiDoc({
  method: 'put',
  path: '/api/projects/{id}/issues/{iid}',
  tags: ['Issues'],
  summary: 'Update an issue',
  description:
    "All fields optional — only supplied fields are changed. Every changed field is recorded to the activity log. completed_at is never settable here; it's derived automatically from a status change into/out of done. assignee_id (if sent) must be an existing, non-terminated employee, and start_date cannot end up after due_date given the resolved combination of this update and the issue's current values. Transitioning status into 'done' requires the issue to already have (or be given in the same request) an assignee, and requires every sub-issue to already be done or cancelled — every other status transition is unrestricted. Changing the assignee or the status notifies the (new) assignee (issue_assigned / issue_status_changed preferences), skipped when the assignee is also the one making the change.",
  params: issueIdParams,
  body: updateBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  errors: {
    400: "Validation failure, an invalid hierarchy, an unknown/terminated assignee, start_date after due_date, or an invalid 'done' transition (no assignee, or open sub-issues remain)",
    404: 'Issue not found',
  },
});

createApiDoc({
  method: 'delete',
  path: '/api/projects/{id}/issues/{iid}',
  tags: ['Issues'],
  summary: 'Delete an issue',
  description: 'Cascades to its comments, activity log, label links, and attachments.',
  params: issueIdParams,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Deleted',
  auth: true,
  errors: { 404: 'Issue not found' },
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/issues/{iid}/comments',
  tags: ['Issues'],
  summary: 'List comments on an issue',
  params: issueIdParams,
  response: z.array(issueCommentResponseSchema),
  successDescription: 'Array of comments, oldest first',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/projects/{id}/issues/{iid}/comments',
  tags: ['Issues'],
  summary: 'Add a comment',
  description:
    "mentioned_employee_ids (optional) sends each listed employee an issue_mentioned notification, subject to their own preference — every id must be an existing employee or the whole request is rejected. The issue's current assignee also gets an issue_commented notification if they didn't write the comment themselves.",
  params: issueIdParams,
  body: commentBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: { 400: "Comment body is required, or one or more mentioned_employee_ids don't exist" },
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/issues/{iid}/activity',
  tags: ['Issues'],
  summary: 'Get the change/activity log for an issue',
  description: 'Newest first. Every create, field update, comment, link, and label change is recorded.',
  params: issueIdParams,
  response: z.array(issueActivityResponseSchema),
  successDescription: 'Array of activity entries',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/issues/{iid}/links',
  tags: ['Issues'],
  summary: "List an issue's links (both directions)",
  description:
    "Includes links where this issue is the source and links where it's the target — the label is resolved for whichever side this issue is on, e.g. 'blocks' vs 'is blocked by'.",
  params: issueIdParams,
  response: z.array(issueLinkResponseSchema),
  successDescription: 'Array of links',
  auth: true,
  errors: { 404: 'Issue not found' },
});

createApiDoc({
  method: 'post',
  path: '/api/projects/{id}/issues/{iid}/links',
  tags: ['Issues'],
  summary: 'Link this issue to another',
  description: 'Cross-project links are allowed. An issue cannot be linked to itself, and the same (issue, linked issue, link_type) triple cannot be created twice.',
  params: issueIdParams,
  body: linkBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: { 400: "Self-link, or the linked issue doesn't exist", 409: 'That exact link already exists' },
});

createApiDoc({
  method: 'delete',
  path: '/api/projects/{id}/issues/{iid}/links/{lid}',
  tags: ['Issues'],
  summary: 'Remove a link',
  description: "Can be called from either side of the link (the issue in the URL just has to be one end of it).",
  params: z.object({
    id: z.number().int().openapi({ description: 'Project id' }),
    iid: z.number().int().openapi({ description: 'Issue id' }),
    lid: z.number().int().openapi({ description: 'Link id' }),
  }),
  response: z.object({ success: z.boolean() }),
  successDescription: 'Removed',
  auth: true,
  errors: { 404: 'Link not found on this issue' },
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/issues/{iid}/attachments',
  tags: ['Issues'],
  summary: 'List attachments on an issue',
  params: issueIdParams,
  response: z.array(issueAttachmentResponseSchema),
  successDescription: 'Array of attachments, newest first',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/projects/{id}/issues/{iid}/attachments',
  tags: ['Issues'],
  summary: 'Upload an attachment',
  description: 'Stored in MinIO, not on local disk — only a pointer + metadata is kept in MySQL. Allowed types: images, PDF, text/CSV, Word/Excel, zip. Max 20 MB.',
  params: issueIdParams,
  multipartBody: z.object({ file: z.string().openapi({ type: 'string', format: 'binary' } as any) }),
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: { 400: 'No file sent, file type not allowed, or file too large' },
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/issues/{iid}/attachments/{aid}/download',
  tags: ['Issues'],
  summary: 'Download an attachment',
  description: 'Streams the file straight from MinIO with its original Content-Type and filename.',
  params: z.object({
    id: z.number().int().openapi({ description: 'Project id' }),
    iid: z.number().int().openapi({ description: 'Issue id' }),
    aid: z.number().int().openapi({ description: 'Attachment id' }),
  }),
  response: z.string(),
  responseContentType: 'application/octet-stream',
  successDescription: 'File stream',
  auth: true,
  errors: { 404: 'Attachment not found on this issue' },
});

createApiDoc({
  method: 'delete',
  path: '/api/projects/{id}/issues/{iid}/attachments/{aid}',
  tags: ['Issues'],
  summary: 'Delete an attachment',
  description: 'Removes both the DB row and the underlying MinIO object.',
  params: z.object({
    id: z.number().int().openapi({ description: 'Project id' }),
    iid: z.number().int().openapi({ description: 'Issue id' }),
    aid: z.number().int().openapi({ description: 'Attachment id' }),
  }),
  response: z.object({ success: z.boolean() }),
  successDescription: 'Deleted',
  auth: true,
  errors: { 404: 'Attachment not found on this issue' },
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/labels',
  tags: ['Issues'],
  summary: 'List labels available in a project',
  params: projectIdParam,
  response: z.array(z.object({ id: z.number().int(), name: z.string(), color: z.string().openapi({ example: '#6b7280' }) })),
  successDescription: 'Array of labels',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/projects/{id}/labels',
  tags: ['Issues'],
  summary: 'Create a label (admin)',
  params: projectIdParam,
  body: labelBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: { 400: 'Name is required', 403: 'Forbidden' },
});

createApiDoc({
  method: 'delete',
  path: '/api/projects/{id}/labels/{lid}',
  tags: ['Issues'],
  summary: 'Delete a label (admin)',
  params: z.object({
    id: z.number().int().openapi({ description: 'Project id' }),
    lid: z.number().int().openapi({ description: 'Label id' }),
  }),
  response: z.object({ success: z.boolean() }),
  successDescription: 'Deleted',
  auth: true,
  errors: { 403: 'Forbidden', 404: 'Label not found on this project' },
});
