import { SHARED_SITE_URL } from '../config/tenancy';
import { currentTenant, isOriginalCompany } from '../config/tenantDb';
import { getContext } from '../pkg/requestContext';
import * as companySettingsRepo from '../repositories/companySettings.repository';
import type { CompanySettingsSaveInput } from '../dtos/companySettings.dto';

export async function get() {
  return companySettingsRepo.find();
}

/** Whose site this is. Shown before login, so nothing private belongs here. */
export async function getPublic() {
  const ctx = getContext();
  // One address for all companies and nobody logged in yet: it is no one company's site.
  if (ctx?.tenantAssumed) return { name: null, is_gitgi: false, shared: true };
  const row = await companySettingsRepo.find();
  return {
    name: row?.name || ctx?.tenant?.name || null,
    is_gitgi: isOriginalCompany(),
    // For links that have to say which company they are for.
    ...(SHARED_SITE_URL ? { slug: currentTenant().slug } : {}),
  };
}

export async function save(data: CompanySettingsSaveInput, actorId: number | null) {
  await companySettingsRepo.upsert(data, actorId);
}
