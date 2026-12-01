import './zod-extend';
import { z } from 'zod';

// errorHandler.ts always sends { error: message } on failure.
export const ErrorResponseSchema = z.object({ error: z.string() }).openapi('Error');
