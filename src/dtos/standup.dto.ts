import "../openapi/zod-extend";
import { z } from "zod";
import { bindAndValidate, optionalNullable } from "../pkg/validation";

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date in YYYY-MM-DD format");

export const createBodySchema = z
  .object({
    employee_id: z.coerce.number().int().positive().openapi({ description: 'Coerced to a number server-side.', example: 7 }),
    workedOn: z.string().trim().min(1, "Please specify what you've worked on").openapi({ example: 'Onboarding form validation' }),
    completed: z.string().trim().min(1, "Please specify the tasks you've completed").openapi({ example: 'Draft lookup endpoint' }),
    inProgress: z.string().trim().min(1, "Please specify the tasks remained to work on").openapi({ example: 'Swagger docs for onboarding' }),
    nextUp: z.string().trim().min(1, "Please specify what you'll work on").openapi({ example: 'Leave module docs' }),
    blockers: z
      .string()
      .trim()
      .min(1, "Please specify blockers (none -- if no blockers)")
      .openapi({ description: 'Use "none" if there are no blockers.', example: 'none' }),
    links: z
      .string()
      .trim()
      .min(1, "Please specify any links or refrances (none -- if no refrences)")
      .openapi({ description: 'Use "none" if there are no links or references.', example: 'none' }),
    standup_date: optionalNullable(dateString).openapi({ description: 'Optional.' }),
  })
  .openapi('StandupCreateRequest');

export const standupResponseSchema = z
  .object({
    id: z.number().int(),
    employee_id: z.number().int(),
    employee_name: z.string(),
    designation: z.string().nullable(),
    profile_picture: z.string().nullable(),
    workedOn: z.string(),
    completed: z.string(),
    inProgress: z.string(),
    nextUp: z.string(),
    links: z.string(),
    blockers: z.string(),
    standup_date: z.string(),
    created_at: z.string().datetime(),
  })
  .openapi('Standup');

export interface StandupCreateInput {
  employee_id: number;
  workedOn: string | null;
  inProgress: string|null;
  completed: string|null;
  nextUp: string|null;
  links: string|null;
  blockers: string | null;
  // yesterday: string;
  // today: string;
  // blockers?: string | null;
  standup_date?: string | null;
}

export interface StandupResponse {
  id: number;
  employee_id: number;
  employee_name: string;
  designation: string | null;
  profile_picture: string | null;
  workedOn: string | null;
  inProgress: string|null;
  completed: string|null;
  nextUp: string|null;
  links: string|null;
  blockers: string | null;
  standup_date: string;
  created_at: Date;
}

export function toCreateInput(body: unknown): StandupCreateInput {
  return bindAndValidate(createBodySchema, body);
}

export function toResponse(
  standup: Record<string, any> | null,
): StandupResponse | null {
  if (!standup) return null;
  return {
    id: standup.id,
    employee_id: standup.employee_id,
    employee_name: standup.employee_name,
    designation: standup.designation,
    profile_picture: standup.profile_picture,
    workedOn: standup.workedOn,
    completed: standup.completed,
    inProgress: standup.inProgress,
    nextUp: standup.nextUp,
    links: standup.links,
    blockers: standup.blockers,
    standup_date: standup.standup_date,
    created_at: standup.created_at,
  };
}

export function toResponseList(
  standups: Record<string, any>[],
): StandupResponse[] {
  return standups.map((s) => toResponse(s) as StandupResponse);
}
