import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { documentResponseSchema, uploadBodySchema, renameBodySchema, pinBodySchema, moveBodySchema } from './document.dto';

const idParam = z.object({ id: z.number().int().openapi({ description: 'Document id' }) });

createApiDoc({
  method: 'get',
  path: '/api/documents',
  tags: ['Documents'],
  summary: 'List the files and folders inside one folder',
  description: 'Returns active items directly inside `parentId`, or the top level when it is omitted or empty. Pinned items come first. Any logged-in role can read.',
  query: z.object({ parentId: z.number().int().min(1).optional().openapi({ description: 'Folder id to list. Omit for the top level.' }) }),
  response: z.array(documentResponseSchema),
  successDescription: 'Items in the folder',
  auth: true,
  errors: { 400: 'parentId is not a positive integer' },
});

createApiDoc({
  method: 'post',
  path: '/api/documents',
  tags: ['Documents'],
  summary: 'Add a file or create a folder (admin)',
  description:
    'Multipart upload. **Send the `type` field before the `file` field**, otherwise the upload is rejected. For `type=file` a PDF (max 10 MB) is required. For `type=folder` any attached file is ignored. Set `parentId` to put the item inside a folder; leave it empty for the top level.',
  multipartBody: uploadBodySchema,
  response: z.object({ id: z.number().int() }),
  successDescription: 'Created',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'type/title missing, invalid type, no file for type=file, non-PDF file, file too large, or `type` sent after `file`' },
});

createApiDoc({
  method: 'delete',
  path: '/api/documents/{id}',
  tags: ['Documents'],
  summary: 'Delete a file or folder (admin)',
  description: 'Deleting a folder also deletes everything inside it (cascade). The stored PDF of a deleted file is removed from disk; PDFs of files inside a deleted folder are not.',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Deleted',
  auth: true,
  roles: ['admin'],
  errors: { 404: 'Document not found' },
});

createApiDoc({
  method: 'patch',
  path: '/api/documents/{id}/rename',
  tags: ['Documents'],
  summary: 'Rename a file or folder (admin)',
  description: 'Changes the title. Must be 1-200 characters after trimming.',
  params: idParam,
  body: renameBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Renamed',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'name missing, empty or longer than 200 characters', 404: 'Document not found' },
});

createApiDoc({
  method: 'put',
  path: '/api/documents/{id}/pin',
  tags: ['Documents'],
  summary: 'Pin or unpin a file or folder (admin)',
  description: 'Pinned items are listed first within their folder.',
  params: idParam,
  body: pinBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  roles: ['admin'],
  errors: { 404: 'Document not found' },
});

createApiDoc({
  method: 'get',
  path: '/api/documents/{id}/file',
  tags: ['Documents'],
  summary: 'Open a PDF inline',
  description: 'Streams the stored PDF. Only items with type=file can be opened. Any logged-in role can read.',
  params: idParam,
  response: z.string(),
  responseContentType: 'application/pdf',
  successDescription: 'The PDF file',
  auth: true,
  errors: { 400: 'Invalid id, or the item is a folder', 404: 'Document not found, or the file is missing on disk' },
});

createApiDoc({
  method: 'patch',
  path: '/api/documents/{id}/move',
  tags: ['Documents'],
  summary: 'Move a file or folder',
  description: 'Moves the document into the specified folder. Set `newParentId` to `null` to move it to the top level. Any authenticated user can use this endpoint.',
  params: idParam,
  body: moveBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Moved',
  auth: true,
});
