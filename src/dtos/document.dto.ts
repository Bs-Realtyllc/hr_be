import '../openapi/zod-extend';
import { z } from 'zod';
import AppError from '../pkg/AppError';

export const documentResponseSchema = z
  .object({
    id: z.number().int().openapi({ example: 12 }),
    type: z.enum(['file', 'folder']).openapi({ example: 'file' }),
    title: z.string().openapi({ example: 'Code of Conduct' }),
    filePath: z.string().nullable().openapi({ description: 'Stored file name; null for folders.', example: 'Code_of_Conduct-1794713986605-124611939.pdf' }),
    uploadedBy: z.number().int().nullable().openapi({ example: 1 }),
    isActive: z.boolean().openapi({ example: true }),
    category: z.string().nullable().openapi({ example: 'HR' }),
    sizeBytes: z.number().int().nullable().openapi({ example: 183204 }),
    isPinned: z.boolean().openapi({ example: false }),
    parentId: z.number().int().nullable().openapi({ description: 'Id of the containing folder, or null at the top level.' }),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    uploaded_by_name: z.string().nullable().optional().openapi({ description: 'Name of the uploader (only in the list response).', example: 'Sita Sharma' }),
  })
  .openapi('Document', { description: 'A row on the /documents page: either a PDF file or a folder. Items form a tree through parentId (null = top level).' });

export const uploadBodySchema = z.object({
  type: z.enum(['file', 'folder']),
  title: z.string().openapi({ example: 'Code of Conduct' }),
  category: z.string().optional().openapi({ example: 'HR' }),
  parentId: z.coerce.number().int().optional().openapi({ description: 'Containing folder id; empty = top level' }),
  file: z.string().optional().openapi({ type: 'string', format: 'binary', description: 'PDF, required when type=file' } as any),
}).openapi('DocumentUploadRequest');

export const renameBodySchema = z
  .object({ name: z.string().max(200).openapi({ example: 'Leave Policy 2027' }) })
  .openapi('DocumentRenameRequest');

export const pinBodySchema = z.object({ pinned: z.boolean().openapi({ example: true }) }).openapi('DocumentPinRequest');

export const moveBodySchema = z
  .object({
    newParentId: z.number().int().nullable().openapi({ description: 'Destination folder id; null moves the item to the top level.', example: 5 }),
  })
  .openapi('DocumentMoveRequest');

export interface DocumentUploadInput {
  type: string;
  title: string;
  category: string;
  parentId: number;
}

export function toUploadInput(body: unknown, hasFile: boolean): DocumentUploadInput {
  const b = body as Record<string, any>;
  let parentId;
  if (!b?.type || !b?.title) {
    throw new AppError('type and title are required', 400);
  }
  // console.log(b.type,!(b.type === 'file'), !(b.type === 'folder'))
  if(!(b.type === 'file') && !(b.type === 'folder')){
    throw new AppError('Invalid type', 400)
  }
  if (!hasFile && b.type === 'file') {
    throw new AppError('No file uploaded', 400);
  }
  if(b.parentId === '' || !b.parentId){
    parentId = null
  }else{
    parentId = b.parentId;
  }
  return { type: b.type, title: b.title, category: b.category, parentId};
}

export interface AcknowledgementReviewInput {
  status: 'approved' | 'rejected';
  rejection_reason: string | null;
}

export function toReviewInput(body: unknown): AcknowledgementReviewInput {
  const b = body as Record<string, any>;
  if (!['approved', 'rejected'].includes(b?.status)) {
    throw new AppError("status must be 'approved' or 'rejected'", 400);
  }
  if (b.status === 'rejected' && !b?.rejection_reason?.trim()) {
    throw new AppError('rejection_reason is required when rejecting', 400);
  }
  return { status: b.status, rejection_reason: b.status === 'rejected' ? b.rejection_reason : null };
}

export interface DocumentRenameInput {
  name: string;
}

export function toRenameInput(body: unknown): DocumentRenameInput {
  const b = body as Record<string, any>;
  const name = typeof b?.name === 'string' ? b.name.trim() : '';
  if (!name) {
    throw new AppError('name is required', 400);
  }
  if (name.length > 200) {
    throw new AppError('name must be at most 200 characters', 400);
  }
  return { name };
}
