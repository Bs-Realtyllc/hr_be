import * as userPreferenceRepo from '../repositories/userPreference.repository';
import { PREFERENCE_SCHEMAS, type PreferenceKey } from '../dtos/userPreference.dto';
import { bindAndValidate } from '../pkg/validation';

export async function get(employeeId: number, key: PreferenceKey) {
  return { key, value: await userPreferenceRepo.find(employeeId, key) };
}

export async function set(employeeId: number, key: PreferenceKey, rawValue: unknown) {
  const value = bindAndValidate(PREFERENCE_SCHEMAS[key], rawValue, `Invalid value for preference '${key}'`);
  await userPreferenceRepo.upsert(employeeId, key, value);
  return { key, value };
}
