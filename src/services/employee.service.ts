import crypto from "crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import * as employeeRepo from "../repositories/employee.repository";
import * as leaveBalanceRepo from "../repositories/leaveBalance.repository";
import * as departmentRepo from "../repositories/department.repository";
import * as designationRepo from "../repositories/designation.repository";
import * as payrollAdjustmentRepo from "../repositories/payrollAdjustment.repository";
import * as notificationPreferenceService from "./notificationPreference.service";
import { frontendUrl, welcomeSite } from "../config/urls";
import { sendPlatformMail } from "../pkg/mailer";
import type { PaginationParams } from "../lib/pagination";
import type {
  EmployeeCreateInput,
  EmployeeUpdateInput,
} from "../dtos/employee.dto";
import { assertTypeMatchesRole, type BulkEmployeeRow } from "../dtos/employee.dto";
import AppError from "../pkg/AppError";
import {
  buildApprovalEmailSubject,
  buildApprovalEmailHtml,
  buildRejectionEmailSubject,
  buildRejectionEmailHtml,
} from "./onboardingEmailTemplate";

//send email after successful entry
export async function sendApproveMail(name: string, to: string, role: string) {
  const site = welcomeSite();
  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT) || 587,
    secure: process.env.MAIL_SECURE === "true",
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to,
    subject: "HR Platform — Onboarding successful",
    html: `
      <p>Hi ${name},</p>
      <p>You have been added to ${site.name} for the role ${role}!</p>
      <p>Please log in via <a href="${site.loginUrl}" style="color:#4f46e5;font-weight:bold">${site.loginUrl}</a> and click <strong>"Forgot password"</strong> to get the reset link sent to your registered email address.</p>
      <p>If you have any questions, feel free to contact the HR department.</p>
      <p style="color:#888;font-size:12px">HR Platform</p>
    `,
  });
}
//send email after successful entry in bulk
export async function sendApproveMailBulk(emails: string[]) {
  const site = welcomeSite();
  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT) || 587,
    secure: process.env.MAIL_SECURE === "true",
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    bcc: emails,
    subject: "HR Platform — Onboarding successful",
    html: `
      <p>Hi,</p>

      <p>
        You have been successfully added to ${site.name}.
      </p>

      <p>
        Please log in via
        <a
          href="${site.loginUrl}"
          style="color:#4f46e5;font-weight:bold"
        >
          ${site.loginUrl}
        </a>
        and click <strong>"Forgot password"</strong>
        to get the reset link sent to your registered email address.
      </p>

      <p>
        If you have any questions, feel free to contact the HR department.
      </p>

      <p style="color:#888;font-size:12px">
        HR Platform
      </p>
    `,
  });
}

export async function list(
  status: employeeRepo.EmployeeListStatus,
  actorRole: string | null,
  pagination?: PaginationParams,
) {
  if (status !== "active" && actorRole !== "admin" && actorRole !== "lead") {
    throw new AppError("Only an admin or lead can see inactive employees", 403);
  }
  if (pagination) return employeeRepo.findAllByStatusPaginated(status, pagination);
  return employeeRepo.findAllByStatus(status);
}

export async function listAllNames() {
  return employeeRepo.findAllActiveNames();
}

export async function listStaffNames() {
  return employeeRepo.findActiveStaffNames();
}

export async function listTeamAccess(pagination?: PaginationParams) {
  if (pagination) return employeeRepo.findForTeamAccessPaginated(pagination);
  return employeeRepo.findForTeamAccess();
}

export async function listOnboarding(pagination?: PaginationParams) {
  if (pagination) return employeeRepo.findAllOnboardingPaginated(pagination);
  return employeeRepo.findAllOnboarding();
}

export async function get(id: string) {
  return employeeRepo.findById(id);
}

/**
 * Only an admin can make someone an admin. Leads may add employees, but an
 * admin account added by a lead would let them sign in as an admin through
 * "Forgot password" on an email they control.
 */
export function assertCanAddWithRole(role: string | null | undefined, actorRole: string | null): void {
  if (role === "admin" && actorRole !== "admin") {
    throw new AppError("Only an admin can add an employee with the admin role", 403);
  }
}

export async function create(
  data: EmployeeCreateInput,
  actorId: number | null,
  actorRole: string | null = null,
) {
  assertCanAddWithRole(data.role, actorRole);
  const result = await employeeRepo.create(data, actorId);

  // console.log(result)
  const year = new Date().getFullYear();
  await leaveBalanceRepo.seed(result.id, year);

  if (data.status === "terminated") return result; // added as inactive: can't log in, so no welcome mail

  if (process.env.MAIL_HOST) {
    try {
      await sendApproveMail(result.name, result.email, result.role);
    } catch (mailErr: any) {
      console.error("[auth] Failed to send reset email:", mailErr.message);
    }
  } else {
    console.info(
      `[auth] MAIL_HOST not set — Failed to send notification mail to ${result.email}`,
    );
  }

  return result;
}

const EMPLOYEE_UPDATE_NOTIFY_FIELDS = ["designation", "department"] as const;

export async function update(
  id: string,
  updates: EmployeeUpdateInput,
  actorId: number | null,
  actorRole: string | null = null,
) {
  if (!Object.keys(updates).length) {
    throw new AppError("Nothing to update", 400);
  }

  if ("role" in updates) {
    // Blocked regardless of caller — self-service role changes are how an
    // admin accidentally locks themselves out, since the UI-only disable on
    // this button can always be bypassed by calling the API directly.
    if (actorId != null && String(actorId) === String(id)) {
      throw new AppError("You cannot change your own role", 400);
    }
    // This route is also open to 'lead' for designation/department edits —
    // granting or revoking admin access needs the stricter admin-only bar.
    if (actorRole !== "admin") {
      throw new AppError("Only an admin can change an employee's role", 403);
    }
  }

  if (("internship_days" in updates || "internship_status" in updates) && actorRole !== "admin") {
    throw new AppError("Only an admin can change internship details", 403);
  }

  const before = await employeeRepo.findById(id);

  if ("status" in updates) {
    if (actorRole !== "admin") {
      throw new AppError("Only an admin can change an employee's status", 403);
    }
    if (actorId != null && String(actorId) === String(id)) {
      throw new AppError("You cannot change your own status", 400);
    }
    // Approving is what creates the applicant's password, so status can't skip it.
    if (before?.status === "onboarding") {
      throw new AppError("This employee is still onboarding — approve or reject them instead", 400);
    }
  }

  if (updates.employee_type) {
    assertTypeMatchesRole(updates.employee_type, updates.role ?? before?.role ?? null);
    // Being an intern is stored as the role, not as a type.
    if (updates.employee_type === "intern") delete updates.employee_type;
  }

  await employeeRepo.update(id, updates, actorId);

  if (before) {
    const changedFields = EMPLOYEE_UPDATE_NOTIFY_FIELDS.filter(
      (field) => field in updates && (updates as any)[field] !== (before as any)[field],
    );
    if (changedFields.length) {
      notifyEmployeeUpdatedIfNeeded(before, changedFields, updates);
    }
  }
}

const EMPLOYEE_UPDATE_FIELD_LABELS: Record<string, string> = {
  designation: "Designation",
  department: "Department",
};

// designation/department are free-text and admin-settable — escape before
// interpolating into email HTML so a value can't inject markup.
function escapeHtml(value: unknown): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function notifyEmployeeUpdatedIfNeeded(
  employee: { id: number; name: string; email: string },
  changedFields: readonly string[],
  updates: EmployeeUpdateInput,
) {
  if (!process.env.MAIL_HOST) return;
  try {
    const enabled = await notificationPreferenceService.isEnabled(employee.id, "employee_updates");
    if (!enabled) return;
    const changeLines = changedFields
      .map((field) => `<li><strong>${EMPLOYEE_UPDATE_FIELD_LABELS[field] ?? field}</strong> is now <strong>${escapeHtml((updates as any)[field])}</strong></li>`)
      .join("");
    await sendPlatformMail(
      employee.email,
      "HR Platform — Your Designation or Department Changed",
      `<p>Hi ${employee.name},</p>
       <p>An admin updated the following on your employee record:</p>
       <ul>${changeLines}</ul>
       <p>If you have questions about this change, contact HR.</p>
       <p style="color:#888;font-size:12px">HR Platform</p>`,
    );
  } catch (err: any) {
    console.error(`[employee] Failed to send employee-updated email for ${employee.id}:`, err.message);
  }
}

export async function remove(id: string, actorId: number | null) {
  await employeeRepo.deactivate(id, actorId);
}

const TEMP_PASSWORD_CHARS =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

function generateTempPassword(length = 10): string {
  let result = "";
  for (let i = 0; i < length; i++) {
    result += TEMP_PASSWORD_CHARS[crypto.randomInt(TEMP_PASSWORD_CHARS.length)];
  }
  return result;
}

async function sendApprovalEmail(
  name: string,
  to: string,
  tempPassword: string,
) {
  const loginUrl = `${frontendUrl() || "http://localhost:6001"}/login`;

  if (!process.env.MAIL_HOST) {
    console.info(
      `[employee] MAIL_HOST not set — temp password for ${to}: ${tempPassword}`,
    );
    return;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT) || 587,
    secure: process.env.MAIL_SECURE === "true",
    auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to,
    subject: buildApprovalEmailSubject(),
    html: buildApprovalEmailHtml(name, to, tempPassword, loginUrl),
  });
}

async function sendRejectionEmail(name: string, to: string) {
  if (!process.env.MAIL_HOST) {
    console.info(
      `[employee] MAIL_HOST not set — skipping rejection email to ${to}`,
    );
    return;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT) || 587,
    secure: process.env.MAIL_SECURE === "true",
    auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to,
    subject: buildRejectionEmailSubject(),
    html: buildRejectionEmailHtml(name),
  });
}

export async function approve(id: string, actorId: number | null) {
  const employee = await employeeRepo.findById(id);
  if (!employee) throw new AppError("Not found", 404);
  if (employee.status !== "onboarding") {
    throw new AppError("Only pending applicants can be approved", 400);
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  await employeeRepo.approve(id, passwordHash, actorId);

  try {
    await sendApprovalEmail(employee.name, employee.email, tempPassword);
  } catch (err: any) {
    console.error(
      `[employee] Failed to send approval email for ${id}:`,
      err.message,
    );
  }
}

export async function reject(id: string, notify: boolean) {
  const employee = await employeeRepo.findById(id);
  if (!employee) throw new AppError("Not found", 404);
  if (employee.status !== "onboarding") {
    throw new AppError("Only pending applicants can be rejected", 400);
  }

  if (notify) {
    try {
      await sendRejectionEmail(employee.name, employee.email);
    } catch (err: any) {
      console.error(
        `[employee] Failed to send rejection email for ${id}:`,
        err.message,
      );
    }
  }

  await employeeRepo.reject(id);
}

export async function payrollSummary(id: string) {
  const emp = await employeeRepo.findPayrollBaseById(id);
  if (!emp) {
    const err: any = new Error("Not found");
    err.status = 404;
    throw err;
  }

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let workingDays = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const day = new Date(year, month, d).getDay();
    if (day !== 0 && day !== 6) workingDays++;
  }

  const monthStart = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const monthEnd = `${year}-${String(month + 1).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;

  const leaveRanges = await employeeRepo.findApprovedLeaveRangesForEmployee(
    id,
    monthStart,
    monthEnd,
  );

  let leaveDays = 0;
  for (const lr of leaveRanges as any[]) {
    const s = new Date(
      Math.max(
        new Date(lr.start_date).getTime(),
        new Date(monthStart).getTime(),
      ),
    );
    const e = new Date(
      Math.min(new Date(lr.end_date).getTime(), new Date(monthEnd).getTime()),
    );
    for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== 0 && d.getDay() !== 6) leaveDays += lr.half_day ? 0.5 : 1;
    }
  }

  const presentDays = workingDays - leaveDays;
  const dailyRate = emp.salary ? Number(emp.salary) / workingDays : 0;
  const expectedPay = dailyRate * presentDays;

  const adjustments = await payrollAdjustmentRepo.findForEmployeePeriod(
    id,
    year,
    month + 1,
  );
  const overtimePay = adjustments
    .filter((a: any) => a.type === "overtime_pay")
    .reduce((s: number, a: any) => s + Number(a.amount), 0);
  const leaveDeduction = adjustments
    .filter((a: any) => a.type === "leave_deduction")
    .reduce((s: number, a: any) => s + Number(a.amount), 0);
  const leaveBonus = adjustments
    .filter((a: any) => a.type === "leave_bonus")
    .reduce((s: number, a: any) => s + Number(a.amount), 0);

  return {
    ...emp,
    working_days_this_month: workingDays,
    leave_days_this_month: leaveDays,
    present_days: presentDays,
    daily_rate: Math.round(dailyRate),
    expected_pay: Math.round(expectedPay),
    overtime_pay: Math.round(overtimePay),
    leave_deduction: Math.round(leaveDeduction),
    leave_bonus: Math.round(leaveBonus),
    net_pay: Math.round(
      expectedPay + overtimePay + leaveDeduction + leaveBonus,
    ),
    adjustments: adjustments.map((a: any) => ({
      title: a.title,
      type: a.type,
      amount: Number(a.amount),
    })),
  };
}

const lower = (text: string) => text.trim().toLowerCase();

/**
 * Checks a validated bulk file against the database, the way the single form
 * does with its dropdowns: department and job title must exist, the manager
 * must be a current employee, and every email must be new. All problems come
 * back at once, by spreadsheet row (row 1 is the header).
 */
async function resolveBulkRows(rows: BulkEmployeeRow[]): Promise<employeeRepo.NewBulkEmployee[]> {
  const [departments, designations, existingEmails, managers] = await Promise.all([
    departmentRepo.findAllActive(),
    designationRepo.findAllActive(),
    employeeRepo.findExistingEmails(rows.map((row) => row.email)),
    employeeRepo.findActiveIdsByEmails(
      [...new Set(rows.map((row) => row.manager_email).filter((email): email is string => !!email))],
    ),
  ]);
  const departmentIds = new Map(departments.map((d) => [lower(d.name), d.id]));
  const designationIds = new Map(designations.map((d) => [lower(d.name), d.id]));
  const managerIds = new Map(managers.map((m) => [lower(m.email), m.id]));
  const taken = new Set(existingEmails.map(lower));
  const firstRowOf = new Map<string, number>();

  const problems: string[] = [];
  const resolved = rows.map((row, i) => {
    const sheetRow = i + 2;
    const rowProblems: string[] = [];

    const seenOn = firstRowOf.get(row.email);
    if (seenOn) rowProblems.push(`${row.email} is already used on row ${seenOn}`);
    else firstRowOf.set(row.email, sheetRow);
    if (taken.has(row.email)) rowProblems.push(`${row.email} already has an account`);

    const departmentId = departmentIds.get(lower(row.department));
    if (!departmentId) rowProblems.push(`department "${row.department}" does not exist`);
    const designationId = designationIds.get(lower(row.designation));
    if (!designationId) rowProblems.push(`job title "${row.designation}" does not exist`);

    const managerId = row.manager_email ? managerIds.get(row.manager_email) : null;
    if (row.manager_email && !managerId) {
      rowProblems.push(`manager ${row.manager_email} is not a current employee`);
    }

    if (rowProblems.length) problems.push(`Row ${sheetRow}: ${rowProblems.join("; ")}`);
    return {
      name: row.name,
      email: row.email,
      startDate: row.start_date,
      departmentId: departmentId ?? 0,
      designationId: designationId ?? 0,
      managerId: managerId ?? null,
      role: row.employee_type === "intern" ? ("intern" as const) : ("employee" as const),
      employeeType: row.employee_type === "part-time" ? ("part-time" as const) : ("full-time" as const),
      status: row.status === "inactive" ? ("terminated" as const) : row.status,
    };
  });

  if (problems.length) {
    const list = (names: { name: string }[]) => names.map((n) => n.name).join(", ");
    const hints = [
      problems.some((p) => p.includes("department \"")) && `Departments: ${list(departments)}.`,
      problems.some((p) => p.includes("job title \"")) && `Job titles: ${list(designations)}.`,
    ].filter(Boolean);
    throw new AppError(["Validation failed:", ...problems, ...hints].join("\n"), 400);
  }
  return resolved;
}

export async function createBulk(rows: BulkEmployeeRow[], actorId: number | null) {
  const newEmployees = await resolveBulkRows(rows);
  const result = await employeeRepo.createBulk(newEmployees, actorId);
  // People added as inactive can't log in, so they get no welcome mail.
  const inactive = new Set(rows.filter((row) => row.status === "inactive").map((row) => row.email));
  const emails = result.map((r) => r.email).filter((email) => !inactive.has(lower(email)));

  // console.log(result)
  const year = new Date().getFullYear();
  for (let r of result) {
    await leaveBalanceRepo.seed(r.id, year);
  }

  if (!emails.length) return result;

  if (process.env.MAIL_HOST) {
    try {
      await sendApproveMailBulk(emails);
    } catch (mailErr: any) {
      console.error("[auth] Failed to send reset email:", mailErr.message);
    }
  } else {
    emails.map((email) => {
      console.info(
        `[auth] MAIL_HOST not set — Failed to send notification mail to ${email}`,
      );
    });
  }

  return result;
}
