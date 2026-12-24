import fs from 'fs';
import path from 'path';
import { MULTI_TENANT } from '../config/tenancy';
import { currentTenant } from '../config/tenantDb';
import { requestContext } from './requestContext';

/**
 * Where a company's uploaded files are kept: uploads/ for the original company,
 * uploads-tenants/<folder>/ for the others. They are siblings, so that serving uploads/
 * can never expose another company's files.
 */
export function uploadPath(...parts: string[]): string {
  const folder = MULTI_TENANT ? currentTenant().storageFolder : '';
  const root = folder ? path.join('uploads-tenants', folder) : 'uploads';
  return path.join(process.cwd(), root, ...parts);
}

type FolderFor = (file: Express.Multer.File) => string;

/** multer's diskStorage destination: a folder inside uploadPath(), created when missing. */
export function uploadDestination(folder: string | FolderFor) {
  return (req: any, file: Express.Multer.File, cb: (err: Error | null, dir: string) => void) => {
    try {
      const resolve = () => uploadPath(typeof folder === 'string' ? folder : folder(file));
      // multer can lose the request's context while it reads the file.
      const ctx = req.res?.locals.ctx;
      const dir = ctx ? requestContext.run(ctx, resolve) : resolve();
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    } catch (err: any) {
      cb(err, '');
    }
  };
}
