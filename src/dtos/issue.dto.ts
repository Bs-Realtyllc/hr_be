import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

const STATUSES = ['backlog', 'todo', 'in_progress', 'done', 'cancelled'] as const;
const PRIORITIES = ['urgent', 'high', 'medium', 'low', 'none'] as const;
const TYPES = ['epic', 'story', 'task', 'bug', 'subtask'] as const;
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in YYYY-MM-DD format');

const issueFields = {
  title: z.string().trim().min(1).max(200),
  description: z.string(),
  status: z.enum(STATUSES),
  priority: z.enum(PRIORITIES),
  type: z.enum(TYPES),
  parent_issue_id: z.coerce.number().int().positive(),
  assignee_id: z.coerce.number().int().positive(),
  module_id: z.coerce.number().int().positive(),
  due_date: dateString,
  start_date: dateString,
  label_ids: z.array(z.coerce.number().int().positive()),
  sort_order: z.coerce.number().int(),
};

export const createBodySchema = z
  .object({
    title: issueFields.title,
    description: optionalNullable(issueFields.description),
    status: optionalNullable(issueFields.status),
    priority: optionalNullable(issueFields.priority),
    type: optionalNullable(issueFields.type).openapi({
      description:
        'Epics never have a parent_issue_id; subtasks always require one pointing at a story/task/bug; story/task/bug may optionally point at an epic.',
    }),
    parent_issue_id: optionalNullable(issueFields.parent_issue_id),
    assignee_id: optionalNullable(issueFields.assignee_id),
    module_id: optionalNullable(issueFields.module_id),
    due_date: optionalNullable(issueFields.due_date),
    start_date: optionalNullable(issueFields.start_date),
    label_ids: optionalNullable(issueFields.label_ids),
  })
  .openapi('IssueCreateRequest');

export const updateBodySchema = z.object({
  title: optionalNullable(issueFields.title),
  description: optionalNullable(issueFields.description),
  status: optionalNullable(issueFields.status),
  priority: optionalNullable(issueFields.priority),
  type: optionalNullable(issueFields.type),
  parent_issue_id: optionalNullable(issueFields.parent_issue_id),
  assignee_id: optionalNullable(issueFields.assignee_id),
  module_id: optionalNullable(issueFields.module_id),
  due_date: optionalNullable(issueFields.due_date),
  start_date: optionalNullable(issueFields.start_date),
  label_ids: optionalNullable(issueFields.label_ids),
  sort_order: optionalNullable(issueFields.sort_order),
}).openapi('IssueUpdateRequest');
const UPDATE_FIELD_NAMES = Object.keys(updateBodySchema.shape) as (keyof IssueUpdateInput & string)[];

export interface IssueCreateInput {
  title: string;
  description?: string | null;
  status?: (typeof STATUSES)[number] | null;
  priority?: (typeof PRIORITIES)[number] | null;
  type?: (typeof TYPES)[number] | null;
  parent_issue_id?: number | null;
  assignee_id?: number | null;
  module_id?: number | null;
  due_date?: string | null;
  start_date?: string | null;
  label_ids?: number[] | null;
}

export interface IssueUpdateInput {
  title?: string;
  description?: string | null;
  status?: (typeof STATUSES)[number];
  priority?: (typeof PRIORITIES)[number];
  type?: (typeof TYPES)[number];
  parent_issue_id?: number | null;
  assignee_id?: number | null;
  module_id?: number | null;
  due_date?: string | null;
  start_date?: string | null;
  label_ids?: number[] | null;
  sort_order?: number;
}

export function toCreateInput(body: unknown): IssueCreateInput {
  return bindAndValidate(createBodySchema, body);
}

export function toUpdateInput(body: unknown): IssueUpdateInput {
  const parsed = bindAndValidate(updateBodySchema, body);
  const b = body as Record<string, any>;
  const updates: IssueUpdateInput = {};
  UPDATE_FIELD_NAMES.forEach((f) => {
    if (b[f] === undefined) return;
    (updates as any)[f] = (parsed as any)[f];
  });
  return updates;
}

export interface IssueResponse {
  id: number;
  project_id: number;
  // Only present on GET /issues/mine (cross-project) — undefined on every
  // project-scoped list, which already implies the project from the URL.
  project_name?: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  type: string;
  parent_issue_id: number | null;
  sequence_number: number;
  issue_key: string;
  assignee_id: number | null;
  assignee_name: string | null;
  module_id: number | null;
  due_date: string | null;
  start_date: string | null;
  completed_at: Date | null;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
  labels: { id: number; name: string; color: string }[];
  sub_issues_count: number;
  attachment_count: number;
  link_count: number;
}

export function toResponse(row: Record<string, any>): IssueResponse {
  return {
    id: row.id,
    project_id: row.project_id,
    project_name: row.project_name,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    type: row.type,
    parent_issue_id: row.parent_issue_id,
    sequence_number: row.sequence_number,
    issue_key: row.issue_key,
    assignee_id: row.assignee_id,
    assignee_name: row.assignee_name,
    module_id: row.module_id,
    due_date: row.due_date,
    start_date: row.start_date,
    completed_at: row.completed_at,
    sort_order: row.sort_order,
    created_at: row.created_at,
    updated_at: row.updated_at,
    labels: row.labels ?? [],
    sub_issues_count: row.sub_issues_count ?? 0,
    attachment_count: row.attachment_count ?? 0,
    link_count: row.link_count ?? 0,
  };
}

export function toResponseList(rows: Record<string, any>[]): IssueResponse[] {
  return rows.map(toResponse);
}

const issueLabelSchema = z
  .object({ id: z.number().int(), name: z.string(), color: z.string().openapi({ example: '#6b7280' }) })
  .openapi('IssueLabel');

export const issueResponseSchema = z
  .object({
    id: z.number().int(),
    project_id: z.number().int(),
    project_name: z.string().optional().openapi({ description: 'Only present on GET /issues/mine, which spans multiple projects.' }),
    sequence_number: z.number().int().openapi({ description: 'Per-project counter, assigned atomically at creation.' }),
    issue_key: z.string().optional().openapi({
      example: 'QA-1',
      description: "project.code + '-' + sequence_number. Only present on GET /issues (list), not create/update responses.",
    }),
    title: z.string(),
    description: z.string().nullable(),
    status: z.enum(STATUSES),
    priority: z.enum(PRIORITIES),
    type: z.enum(TYPES),
    parent_issue_id: z.number().int().nullable(),
    assignee_id: z.number().int().nullable(),
    assignee_name: z.string().nullable(),
    module_id: z.number().int().nullable(),
    due_date: z.string().nullable(),
    start_date: z.string().nullable(),
    completed_at: z.string().datetime().nullable().openapi({
      description: 'Read-only. Set automatically when status transitions to done, cleared when reopened — never settable via the request body.',
    }),
    sort_order: z.number().int(),
    created_at: z.string().datetime(),
    updated_at: z.string().datetime(),
    labels: z.array(issueLabelSchema),
    sub_issues_count: z.number().int(),
    attachment_count: z.number().int(),
    link_count: z.number().int(),
  })
  .openapi('Issue');

export const commentBodySchema = z.object({
  body: z.string().trim().min(1),
  mentioned_employee_ids: optionalNullable(z.array(z.coerce.number().int().positive())),
}).openapi('IssueCommentRequest');
export interface CommentInput {
  body: string;
  mentioned_employee_ids?: number[] | null;
}
export function toCommentInput(body: unknown): CommentInput {
  return bindAndValidate(commentBodySchema, body, 'comment body is required');
}

export const issueCommentResponseSchema = z
  .object({
    id: z.number().int(),
    issue_id: z.number().int(),
    body: z.string(),
    created_by: z.number().int().nullable(),
    created_by_name: z.string().nullable(),
    created_at: z.string().datetime(),
  })
  .openapi('IssueComment');

export const issueActivityResponseSchema = z
  .object({
    id: z.number().int(),
    issue_id: z.number().int(),
    actor_id: z.number().int().nullable(),
    actor_name: z.string().nullable(),
    verb: z.string().openapi({ example: 'updated' }),
    field: z.string().nullable(),
    old_value: z.string().nullable(),
    new_value: z.string().nullable(),
    created_at: z.string().datetime(),
  })
  .openapi('IssueActivity');

export const labelBodySchema = z
  .object({
    name: z.string().trim().min(1).max(50),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/, 'color must be a hex value like #6b7280')
      .optional()
      .openapi({ example: '#6b7280', description: 'Hex color, defaults to #6b7280' }),
  })
  .openapi('IssueLabelRequest');
export interface LabelInput {
  name: string;
  color?: string;
}
export function toLabelInput(body: unknown): LabelInput {
  return bindAndValidate(labelBodySchema, body, 'label name is required');
}

const LINK_TYPES = ['blocks', 'relates_to', 'duplicates'] as const;
export const linkBodySchema = z
  .object({
    linked_issue_id: z.coerce.number().int().positive(),
    link_type: z.enum(LINK_TYPES),
  })
  .openapi('IssueLinkRequest');
export interface LinkInput {
  linked_issue_id: number;
  link_type: (typeof LINK_TYPES)[number];
}
export function toLinkInput(body: unknown): LinkInput {
  return bindAndValidate(linkBodySchema, body, 'linked_issue_id and a valid link_type are required');
}

export const issueLinkResponseSchema = z
  .object({
    id: z.number().int(),
    link_type: z.enum(LINK_TYPES),
    label: z.string().openapi({
      description: "Human-readable label resolved for whichever side this issue is on, e.g. 'blocks' vs 'is blocked by'.",
      example: 'is blocked by',
    }),
    other_issue_id: z.number().int(),
    other_issue_title: z.string(),
    other_issue_status: z.string(),
    created_at: z.string().datetime(),
  })
  .openapi('IssueLink');

export interface AttachmentResponse {
  id: number;
  issue_id: number;
  file_name: string;
  mime_type: string;
  file_size: number;
  uploaded_by: number | null;
  uploaded_by_name: string | null;
  created_at: Date;
}

export const issueAttachmentResponseSchema = z
  .object({
    id: z.number().int(),
    issue_id: z.number().int(),
    file_name: z.string(),
    mime_type: z.string(),
    file_size: z.number().int().openapi({ description: 'Bytes' }),
    uploaded_by: z.number().int().nullable(),
    uploaded_by_name: z.string().nullable(),
    created_at: z.string().datetime(),
  })
  .openapi('IssueAttachment');
