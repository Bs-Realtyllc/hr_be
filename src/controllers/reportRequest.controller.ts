import { Response } from 'express';
import * as reportRequestService from '../services/reportRequest.service';
import {
  createReportRequestSchema, reportRequestIdParam, updateReportRequestSchema,
} from '../dtos/reportRequest.dto';
import { bindAndValidate } from '../pkg/validation';
import asyncHandler from '../middleware/asyncHandler';

// GET /api/report-requests
export const list = asyncHandler(async (req: any, res: Response) => {
  res.json(await reportRequestService.list(req.user));
});

// POST /api/report-requests { title, description }
export const create = asyncHandler(async (req: any, res: Response) => {
  const input = bindAndValidate(createReportRequestSchema, req.body);
  res.status(201).json(await reportRequestService.create(req.user, input));
});

// PATCH /api/report-requests/:id { status }
export const updateStatus = asyncHandler(async (req: any, res: Response) => {
  const { id } = bindAndValidate(reportRequestIdParam, req.params);
  const { status } = bindAndValidate(updateReportRequestSchema, req.body);
  res.json(await reportRequestService.updateStatus(req.user, id, status));
});
