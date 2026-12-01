import { NextFunction, Request, Response, Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { generateOpenApiDocument } from './document';
import './modules';

export const docsRouter: Router = Router();

// Never cache, so a spec change can't be masked by a stale copy.
docsRouter.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Generated once so /openapi.json and the baked-in Swagger UI copy always match.
const openApiDocument = generateOpenApiDocument();

docsRouter.get('/openapi.json', (_req: Request, res: Response) => {
  res.status(200).json(openApiDocument);
});

docsRouter.use('/', swaggerUi.serve, swaggerUi.setup(openApiDocument));
