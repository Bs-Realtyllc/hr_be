import { isOriginalCompany } from '../config/tenantDb';
import { getContext } from '../pkg/requestContext';
import * as companySettingsRepo from '../repositories/companySettings.repository';
import type { CompanySettingsSaveInput } from '../dtos/companySettings.dto';

export async function get() {
  return companySettingsRepo.find();
}

/** Whose site this is. Shown before login, so nothing private belongs here. */
export async function getPublic() {
  const row = await companySettingsRepo.find();
  return { name: row?.name || getContext()?.tenant?.name || null, is_gitgi: isOriginalCompany() };
}

export async function save(data: CompanySettingsSaveInput, actorId: number | null) {
  await companySettingsRepo.upsert(data, actorId);
}
