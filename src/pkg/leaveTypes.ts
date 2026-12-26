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
