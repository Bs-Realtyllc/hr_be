import { Request, Response } from 'express';
import * as employeeService from '../services/employee.service';
import * as employeeDto from '../dtos/employee.dto';
import asyncHandler from '../middleware/asyncHandler';
import AppError from '../pkg/AppError';
import { requestedPagination } from '../lib/pagination';

export const list = asyncHandler(async (req: any, res: Response) => {
  const pagination = requestedPagination(req.query as any);
  const status = employeeDto.toListStatus(req.query);
  const result = await employeeService.list(status, req.user?.role ?? null, pagination);
  if (result && 'meta' in result) {
    res.json({ data: employeeDto.toResponseList((result as any).data), meta: (result as any).meta });
  } else {
    res.json(employeeDto.toResponseList(result as any));
  }
});

export const exportAll = asyncHandler(async (req: Request, res: Response) => {
  const rows = await employeeService.listForExport();
  res.json(rows);
});

export const listOnboarding = asyncHandler(async (req: Request, res: Response) => {
  const pagination = requestedPagination(req.query as any);
  const result = await employeeService.listOnboarding(pagination);
  if (result && 'meta' in result) {
    res.json({ data: employeeDto.toResponseList((result as any).data), meta: (result as any).meta });
  } else {
    res.json(employeeDto.toResponseList(result as any));
  }
});

export const get = asyncHandler(async (req: Request, res: Response) => {
  const employee = await employeeService.get(req.params.id);
  if (!employee) throw new AppError('Not found', 404);
  res.json(employeeDto.toResponse(employee));
});

export const create = asyncHandler(async (req: any, res: Response) => {
  const input = employeeDto.toCreateInput(req.body);
  const id = await employeeService.create(input, req.user?.id ?? null);
  res.status(201).json({ id });
});

export const update = asyncHandler(async (req: any, res: Response) => {
  const input = employeeDto.toUpdateInput(req.body);
  await employeeService.update(req.params.id, input, req.user?.id ?? null, req.user?.role ?? null);
  res.json({ success: true });
});

export const remove = asyncHandler(async (req: any, res: Response) => {
  await employeeService.remove(req.params.id, req.user?.id ?? null);
  res.json({ success: true });
});

export const approve = asyncHandler(async (req: any, res: Response) => {
  await employeeService.approve(req.params.id, req.user?.id ?? null);
  res.json({ success: true });
});

export const reject = asyncHandler(async (req: any, res: Response) => {
  const notify = req.query.send_mail === 'true';
  await employeeService.reject(req.params.id, notify);
  res.json({ success: true });
});

export const payrollSummary = asyncHandler(async (req: Request, res: Response) => {
  const summary = await employeeService.payrollSummary(req.params.id);
  res.json(summary);
});

export const getAllNames = asyncHandler(async(req:any, res:Response) =>{
  const result = await employeeService.listAllNames();
  res.status(200).json(result);
})

export const getStaffNames = asyncHandler(async (req: Request, res: Response) => {
  const result = await employeeService.listStaffNames();
  res.json(result);
});

export const createBulk = asyncHandler(async (req: any, res: Response) => {
  // const input = employeeDto.toCreateInput(req.body);
  const data = await employeeService.createBulk(req.body.employeesToAdd, req.user?.id ?? null);
  // console.log(req.user.id, req.body)
  res.status(201).json({ data });
});