import '../openapi/zod-extend';
import { z } from 'zod';

export const roadmapItemSchema = z
  .object({
    key: z.string().nullable().openapi({ description: 'project.roadmap_key — only projects with this set appear on the public roadmap.' }),
    title: z.string(),
    description: z.string(),
    label: z.string().nullable().openapi({ description: 'roadmap_label, falling back to expected_end_date.' }),
    deadline: z.string().nullable(),
    link: z.string().nullable(),
    progress: z.number().int().openapi({ description: 'Percentage of todos completed, 0-100.' }),
    total_todos: z.number().int(),
    completed_todos: z.number().int(),
  })
  .openapi('RoadmapItem');
