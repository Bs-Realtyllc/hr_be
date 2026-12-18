import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  profileUpdateBodySchema,
  profileResponseSchema,
  uploadResponseSchema,
  employeeDocumentSchema,
} from './profile.dto';

createApiDoc({
  method: 'get',
  path: '/api/profile',
  tags: ['Profile'],
  summary: "Get the logged-in employee's profile",
  response: profileResponseSchema,
  successDescription: 'Profile',
  auth: true,
  errors: { 404: 'Not found' },
});

createApiDoc({
  method: 'put',
  path: '/api/profile',
  tags: ['Profile'],
  summary: 'Update editable profile fields',
  description: 'Setting dob also upserts a "birthday" culture event for the employee.',
  body: profileUpdateBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  errors: { 400: 'Nothing to update' },
});

createApiDoc({
  method: 'post',
  path: '/api/profile/photo',
  tags: ['Profile'],
  summary: 'Upload/replace profile photo',
  description: 'Multipart upload. Accepts .jpg/.jpeg/.png/.webp up to 5 MB. Deletes the previous photo file.',
  multipartBody: z.object({ photo: z.string().openapi({ type: 'string', format: 'binary' } as any) }),
  response: uploadResponseSchema,
  successDescription: 'Uploaded',
  auth: true,
  errors: { 400: 'No file uploaded' },
});

createApiDoc({
  method: 'get',
  path: '/api/profile/employee-docs',
  tags: ['Profile'],
  summary: "List the logged-in employee's uploaded documents",
  description:
    'Returns every row of the caller\'s employee_documents. Each `url` is a signed link that expires after 15 minutes, so <img>/<a> elements can preview the file without an Authorization header. Request the list again to get fresh links. The base of the link is API_BASE_URL if set, otherwise the request\'s own host.',
  response: z.object({ status: z.string().openapi({ example: 'success' }), files: z.array(employeeDocumentSchema) }),
  successDescription: 'Documents with preview links',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/profile/employee-docs/{id}/file',
  tags: ['Profile'],
  summary: 'Open one employee document (signed link)',
  description:
    'Streams the file inline. Not protected by the Bearer header: access is granted by the `token` query parameter taken from the `url` returned by GET /api/profile/employee-docs. The token is valid for 15 minutes and only for this document id.',
  params: z.object({ id: z.number().int().openapi({ description: 'employee_documents id' }) }),
  query: z.object({ token: z.string().openapi({ description: "Signed token from the document's url" }) }),
  response: z.string(),
  responseContentType: 'application/octet-stream',
  successDescription: 'The file (content type depends on the file)',
  auth: false,
  errors: {
    401: 'Token missing, invalid or expired',
    403: 'Token was issued for a different document',
    404: 'Document not found',
  },
});

function profileDocsPath(path: string, summary: string, fields: string[], fileTypes: string) {
  createApiDoc({
    method: 'patch',
    path,
    tags: ['Profile'],
    summary,
    description: `Multipart upload for the logged-in employee. ${fileTypes}, max 5 MB each. Every field is optional, but send at least one file. Saved in employee_documents with the field name minus "_" as the name (educationCertificate_0 → educationCertificate0). If that name already exists for the employee, only the filename is replaced. Old files are kept in /uploads.`,
    multipartBody: z.object(
      Object.fromEntries(fields.map((f) => [f, z.string().optional().openapi({ type: 'string', format: 'binary' } as any)]))
    ),
    response: z.object({
      documents: z.array(
        z.object({
          name: z.string().openapi({ example: 'idFront' }),
          filename: z.string().openapi({ example: 'idFront-1794713986605-124611939.jpeg' }),
        })
      ),
    }),
    successDescription: 'Saved',
    auth: true,
    errors: { 400: 'No file uploaded, wrong file type, file too large, or unexpected field' },
  });
}

profileDocsPath('/api/profile/docs/id', 'Upload ID (citizenship or NID) — front and/or back', ['idFront', 'idBack'], 'JPG, JPEG, PNG or WEBP');
profileDocsPath('/api/profile/docs/pan', 'Upload PAN card — front and/or back', ['panFront', 'panBack'], 'JPG, JPEG, PNG or WEBP');
profileDocsPath(
  '/api/profile/docs/educational',
  'Upload educational documents (up to 4)',
  ['educationCertificate_0', 'educationCertificate_1', 'educationCertificate_2', 'educationCertificate_3'],
  'JPG, JPEG, PNG, WEBP or PDF'
);
profileDocsPath(
  '/api/profile/docs/employment',
  'Upload previous experience letters (up to 4)',
  ['experienceLetter_0', 'experienceLetter_1', 'experienceLetter_2', 'experienceLetter_3'],
  'JPG, JPEG, PNG, WEBP or PDF'
);
profileDocsPath('/api/profile/docs/contract', 'Upload employment / internship contract', ['contract'], 'JPG, JPEG, PNG, WEBP or PDF');
profileDocsPath(
  '/api/profile/docs/other',
  'Upload other documents (up to 4)',
  ['otherDocument_0', 'otherDocument_1', 'otherDocument_2', 'otherDocument_3'],
  'JPG, JPEG, PNG, WEBP or PDF'
);
