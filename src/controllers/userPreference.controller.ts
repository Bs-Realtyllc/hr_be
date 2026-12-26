import { Response } from 'express';
import * as userPreferenceService from '../services/userPreference.service';
import { preferenceBodySchema, preferenceKeyParam } from '../dtos/userPreference.dto';
import { bindAndValidate } from '../pkg/validation';
import asyncHandler from '../middleware/asyncHandler';

// GET /api/preferences/:key — the signed-in user's own value.
export const get = asyncHandler(async (req: any, res: Response) => {
  const { key } = bindAndValidate(preferenceKeyParam, req.params, 'Unknown preference key', 404);
  res.json(await userPreferenceService.get(req.user.id, key));
});

// PUT /api/preferences/:key { value }
export const set = asyncHandler(async (req: any, res: Response) => {
  const { key } = bindAndValidate(preferenceKeyParam, req.params, 'Unknown preference key', 404);
  const { value } = bindAndValidate(preferenceBodySchema, req.body);
  res.json(await userPreferenceService.set(req.user.id, key, value));
});
