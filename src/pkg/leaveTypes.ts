// Which balance leave types apply to an employee.

/** Leave types that have a yearly balance (one leave_policies row each). */
export const BALANCE_LEAVE_TYPES = ['sick', 'bereavement', 'maternity', 'paternity'] as const;
export type BalanceLeaveType = (typeof BALANCE_LEAVE_TYPES)[number];

type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say' | null | undefined;

/**
 * Maternity doesn't apply to men and paternity doesn't apply to women; with
 * any other or no recorded gender both stay. Used to blank out the column
 * on the leave balance report, not to change anyone's allotment.
 */
export function leaveTypeApplies(type: string, gender: Gender): boolean {
  if (type === 'maternity') return gender !== 'male';
  if (type === 'paternity') return gender !== 'female';
  return true;
}
