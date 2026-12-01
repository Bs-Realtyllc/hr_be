import '../openapi/zod-extend';
import { z } from 'zod';

export const recordSegmentBodySchema = z
  .object({
    windowStart: z.string().datetime(),
    windowEnd: z.string().datetime(),
    activeSeconds: z.coerce.number(),
    idleSeconds: z.coerce.number(),
    activeMinutes: z.string().optional().openapi({ description: 'JSON-stringified array of booleans, one per minute in the window (true = active).' }),
    keyPresses: z.coerce.number().optional(),
    mouseClicks: z.coerce.number().optional(),
    mouseMoves: z.coerce.number().optional(),
    activeAppName: z.string().optional(),
    capturedAt: z.string().datetime().optional().openapi({ description: 'When the screenshot was captured, if one was.' }),
    idleTriggered: z.enum(['true', 'false']).optional().openapi({ description: "Literal string 'true' marks this segment as ending an idle prompt." }),
    screenshot: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
  })
  .openapi('TrackerRecordSegmentRequest');

export const recordSegmentResponseSchema = z
  .object({
    id: z.string(),
    clockId: z.number().int(),
    screenshotUrl: z.string().nullable().openapi({ description: 'Short-lived signed link, embeddable directly in an <img>.' }),
  })
  .openapi('TrackerRecordSegmentResponse');

export const deleteScreenshotResponseSchema = z
  .object({ deleted: z.boolean(), segmentExcluded: z.boolean() })
  .openapi('TrackerDeleteScreenshotResponse');

const diarySegmentSchema = z.object({
  id: z.string().optional(),
  clockId: z.number().int(),
  employeeId: z.number().int(),
  windowStart: z.string().datetime(),
  windowEnd: z.string().datetime(),
  activeSeconds: z.number(),
  idleSeconds: z.number(),
  activeMinutes: z.array(z.boolean()),
  keyPresses: z.number(),
  mouseClicks: z.number(),
  mouseMoves: z.number(),
  activeAppName: z.string().nullable(),
  capturedAt: z.string().datetime().nullable(),
  minioObjectKey: z.string().nullable(),
  excluded: z.boolean().openapi({ description: 'True when deleted, or discarded as a duplicate-device overlap with an already-synced segment.' }),
  idleTriggered: z.boolean(),
});

const diaryEntrySchema = z.object({
  segment: diarySegmentSchema,
  screenshot: z
    .object({ id: z.string(), capturedAt: z.string().datetime().nullable(), url: z.string() })
    .nullable()
    .openapi({ description: 'null when the segment has no screenshot (capture failed, or it was deleted).' }),
});

export const diaryResponseSchema = z
  .object({
    employeeId: z.number().int(),
    clockId: z.number().int(),
    entries: z.array(diaryEntrySchema),
    verifiedActiveSeconds: z.number().openapi({ description: 'Active seconds summed only across non-excluded, screenshot-backed segments.' }),
    totalActiveSeconds: z.number().openapi({ description: 'Active seconds summed across all non-excluded segments, screenshot or not.' }),
  })
  .openapi('TrackerDiaryResponse');
