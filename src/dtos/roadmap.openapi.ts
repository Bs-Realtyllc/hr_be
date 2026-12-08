import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { roadmapItemSchema } from './roadmap.dto';

createApiDoc({
  method: 'get',
  path: '/api/roadmap',
  tags: ['Roadmap'],
  summary: 'Public product roadmap',
  description: 'Public endpoint — no authentication required — consumed by the GITGI website. Only projects with roadmap_key set are included.',
  response: z.array(roadmapItemSchema),
  auth: false,
});
