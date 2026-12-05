// Leave-type rules that don't need the database.

type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say' | null | undefined;
export type AppliesTo = 'all' | 'female' | 'male';

/**
 * Whether a leave type applies to someone, from its applies_to setting:
 * 'female' types (e.g. maternity) aren't for men, 'male' types (e.g. paternity)
 * aren't for women; any other or no recorded gender sees both.
 */
export function leaveTypeApplies(appliesTo: AppliesTo, gender: Gender): boolean {
  if (appliesTo === 'female') return gender !== 'male';
  if (appliesTo === 'male') return gender !== 'female';
  return true;
}

/** "Home Leave" → "home_leave": the stored key of a new leave type. */
export function leaveTypeKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'leave';
}
