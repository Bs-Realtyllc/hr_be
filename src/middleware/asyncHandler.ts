import { Request, Response, NextFunction, RequestHandler } from 'express';
import { getContext, requestContext } from '../pkg/requestContext';

export default function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<any>): RequestHandler {
  return (req, res, next) => {
    const run = () => Promise.resolve(fn(req, res, next)).catch(next);
    // Reading an uploaded file can lose the request's context; put it back before the controller runs.
    const ctx = res.locals.ctx;
    if (ctx && getContext() !== ctx) requestContext.run(ctx, run);
    else run();
  };
}
