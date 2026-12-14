/**
 * Aggregates data from every module for a given employee over a date range.
 * Returns a typed EmployeeSnapshot — this is the raw data sent to the AI.
 * Each section also includes a `last30` sub-object for recency-bias detection.
 */
import { db } from '../config/database';
import {
  employees, designations, departments,
  employeeDailyClock, standups, issues,
  meetings, leaveRequests,
  goals, overtimeRequests, performanceReviews,
} from '../../drizzle/schema';
import { eq, and, gte, lte, sql } from 'drizzle-orm';

export interface PeriodMetrics {
  workingDaysInPeriod: number;
  daysPresent: number;
  attendanceRate: number;        // %
  avgHoursPerDay: number;
  standupsSubmitted: number;
  standupRate: number;           // %
  standupBlockerCount: number;
  issuesAssigned: number;
  issuesCompleted: number;
  issuesOverdue: number;
  avgDaysToClose: number | null;
  meetingsAttended: number;
  meetingHours: number;
  leaveDaysTaken: number;
  overtimeHoursApproved: number;
  goalsTotal: number;
  goalsCompleted: number;
  goalCompletionRate: number;    // %
}

export interface EmployeeSnapshot {
  employee: {
    id: number;
    name: string;
    designation: string | null;
    department: string | null;
    role: string;
    joinedAt: string | null;
    tenureDays: number;
  };
  period: { start: string; end: string };
  full: PeriodMetrics;
  last30: PeriodMetrics;         // same metrics for last 30 days only — recency bias check
  qualitative: {
    recentStandups: { date: string; workedOn: string; blockers: string | null }[];
    activeGoals: { title: string; status: string; progress: number }[];
    lastReview: { period: string; overallRating: number | null; strengths: string | null } | null;
  };
  dataConfidence: 'high' | 'medium' | 'low';
}

// Count working days between two ISO date strings (Mon–Fri, no holiday check).
function workingDays(start: string, end: string): number {
  let count = 0;
  const cur = new Date(start);
  const fin = new Date(end);
  while (cur <= fin) {
    const d = cur.getDay();
    if (d !== 0 && d !== 6) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function last30Start(end: string): string {
  const d = new Date(end);
  d.setDate(d.getDate() - 29);
  return d.toISOString().slice(0, 10);
}

async function collectMetrics(empId: number, start: string, end: string): Promise<PeriodMetrics> {
  const wdays = workingDays(start, end);

  // Attendance
  const clockRows = await db
    .select({
      clockDate: employeeDailyClock.clockDate,
      clockIn: employeeDailyClock.clockIn,
      clockOut: employeeDailyClock.clockOut,
    })
    .from(employeeDailyClock)
    .where(and(
      eq(employeeDailyClock.employeeId, empId),
      gte(employeeDailyClock.clockDate, start),
      lte(employeeDailyClock.clockDate, end),
    ));

  const daysPresent = new Set(clockRows.map(r => r.clockDate)).size;
  const totalMs = clockRows.reduce((sum, r) => {
    if (r.clockIn && r.clockOut) sum += r.clockOut.getTime() - r.clockIn.getTime();
    return sum;
  }, 0);
  const avgHours = daysPresent > 0 ? totalMs / daysPresent / 3_600_000 : 0;

  // Standups
  const standupRows = await db
    .select({ standupDate: standups.standupDate, blockers: standups.blockers })
    .from(standups)
    .where(and(
      eq(standups.employeeId, empId),
      gte(standups.standupDate, start),
      lte(standups.standupDate, end),
    ));
  const blockerCount = standupRows.filter(r => r.blockers && r.blockers.trim().length > 0).length;

  // Issues
  const issueRows = await db
    .select({
      status: issues.status,
      dueDate: issues.dueDate,
      completedAt: issues.completedAt,
      createdAt: issues.createdAt,
    })
    .from(issues)
    .where(and(
      eq(issues.assigneeId, empId),
      gte(issues.createdAt, new Date(start)),
      lte(issues.createdAt, new Date(end + 'T23:59:59')),
    ));

  const completed = issueRows.filter(r => r.status === 'done');
  const overdue = issueRows.filter(r =>
    r.dueDate && new Date(r.dueDate) < new Date(end) && r.status !== 'done' && r.status !== 'cancelled'
  );
  const closeTimes = completed
    .filter(r => r.completedAt && r.createdAt)
    .map(r => (r.completedAt!.getTime() - r.createdAt!.getTime()) / 86_400_000);
  const avgDaysToClose = closeTimes.length > 0
    ? Math.round(closeTimes.reduce((a, b) => a + b, 0) / closeTimes.length * 10) / 10
    : null;

  // Meetings (attendee match by employee email — meetings store attendees as JSON array)
  const [empRow] = await db.select({ email: employees.email }).from(employees).where(eq(employees.id, empId)).limit(1);
  const meetingRows = await db
    .select({ startDatetime: meetings.startDatetime, endDatetime: meetings.endDatetime, attendees: meetings.attendees })
    .from(meetings)
    .where(and(
      gte(meetings.startDatetime, new Date(start).toISOString().slice(0, 19).replace('T', ' ')),
      lte(meetings.startDatetime, new Date(end + 'T23:59:59').toISOString().slice(0, 19).replace('T', ' ')),
      eq(meetings.status, 'scheduled'),
    ));
  const myMeetings = meetingRows.filter(m => {
    const att = m.attendees as string[] | null;
    return att && att.includes(empRow?.email ?? '');
  });
  const meetingHours = myMeetings.reduce((sum, m) => {
    if (m.startDatetime && m.endDatetime)
      sum += (new Date(m.endDatetime).getTime() - new Date(m.startDatetime).getTime()) / 3_600_000;
    return sum;
  }, 0);

  // Leaves
  const leaveRows = await db
    .select({ startDate: leaveRequests.startDate, endDate: leaveRequests.endDate, halfDay: leaveRequests.halfDay })
    .from(leaveRequests)
    .where(and(
      eq(leaveRequests.employeeId, empId),
      eq(leaveRequests.status, 'approved'),
      gte(leaveRequests.startDate, start),
      lte(leaveRequests.startDate, end),
    ));
  const leaveDays = leaveRows.reduce((sum, r) => {
    if (r.halfDay) return sum + 0.5;
    const s = new Date(r.startDate), e = new Date(r.endDate);
    return sum + Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1;
  }, 0);

  // Overtime
  const otRows = await db
    .select({ hours: overtimeRequests.hours, actualHours: overtimeRequests.actualHours })
    .from(overtimeRequests)
    .where(and(
      eq(overtimeRequests.employeeId, empId),
      eq(overtimeRequests.status, 'approved'),
      gte(overtimeRequests.workDate, start),
      lte(overtimeRequests.workDate, end),
    ));
  const otHours = otRows.reduce((sum, r) => sum + Number(r.actualHours ?? r.hours ?? 0), 0);

  // Goals
  const goalRows = await db
    .select({ status: goals.status })
    .from(goals)
    .where(and(
      eq(goals.employeeId, empId),
      gte(goals.startDate, start),
      lte(goals.dueDate, end),
    ));
  const goalsCompleted = goalRows.filter(r => r.status === 'completed').length;

  return {
    workingDaysInPeriod: wdays,
    daysPresent,
    attendanceRate: wdays > 0 ? Math.round(daysPresent / wdays * 1000) / 10 : 0,
    avgHoursPerDay: Math.round(avgHours * 10) / 10,
    standupsSubmitted: standupRows.length,
    standupRate: wdays > 0 ? Math.round(standupRows.length / wdays * 1000) / 10 : 0,
    standupBlockerCount: blockerCount,
    issuesAssigned: issueRows.length,
    issuesCompleted: completed.length,
    issuesOverdue: overdue.length,
    avgDaysToClose,
    meetingsAttended: myMeetings.length,
    meetingHours: Math.round(meetingHours * 10) / 10,
    leaveDaysTaken: leaveDays,
    overtimeHoursApproved: Math.round(otHours * 10) / 10,
    goalsTotal: goalRows.length,
    goalsCompleted,
    goalCompletionRate: goalRows.length > 0 ? Math.round(goalsCompleted / goalRows.length * 1000) / 10 : 0,
  };
}

export async function aggregate(empId: number, start: string, end: string): Promise<EmployeeSnapshot> {
  // Employee info
  const [emp] = await db
    .select({
      id: employees.id,
      name: employees.name,
      email: employees.email,
      role: employees.role,
      joinedAt: employees.startDate,
      designation: designations.title,
      department: departments.name,
    })
    .from(employees)
    .leftJoin(designations, eq(employees.designationId, designations.id))
    .leftJoin(departments, eq(employees.departmentId, departments.id))
    .where(eq(employees.id, empId))
    .limit(1);

  const tenureDays = emp?.joinedAt
    ? Math.floor((new Date(end).getTime() - new Date(emp.joinedAt).getTime()) / 86_400_000)
    : 0;

  const [full, last30] = await Promise.all([
    collectMetrics(empId, start, end),
    collectMetrics(empId, last30Start(end), end),
  ]);

  // Qualitative: last 5 standups
  const recentStandupRows = await db
    .select({ date: standups.standupDate, workedOn: standups.workedOn, blockers: standups.blockers })
    .from(standups)
    .where(and(eq(standups.employeeId, empId), gte(standups.standupDate, start), lte(standups.standupDate, end)))
    .orderBy(sql`${standups.standupDate} DESC`)
    .limit(5);

  // Active goals
  const activeGoalRows = await db
    .select({ title: goals.title, status: goals.status, currentValue: goals.currentValue, targetValue: goals.targetValue })
    .from(goals)
    .where(and(eq(goals.employeeId, empId), lte(goals.startDate, end)))
    .limit(10);

  // Last performance review
  const [lastReview] = await db
    .select({
      period: performanceReviews.reviewPeriod,
      overallRating: performanceReviews.overallRating,
      strengths: performanceReviews.strengths,
    })
    .from(performanceReviews)
    .where(eq(performanceReviews.employeeId, empId))
    .orderBy(sql`${performanceReviews.reviewPeriod} DESC`)
    .limit(1);

  // Data confidence: high = >60 days + all modules have data, low = <30 days or most empty
  const days = workingDays(start, end);
  const hasData = [full.daysPresent, full.standupsSubmitted, full.issuesAssigned].filter(v => v > 0).length;
  const dataConfidence: 'high' | 'medium' | 'low' =
    days >= 60 && hasData >= 3 ? 'high' :
    days >= 30 && hasData >= 2 ? 'medium' : 'low';

  return {
    employee: {
      id: emp.id,
      name: emp.name,
      designation: emp.designation ?? null,
      department: emp.department ?? null,
      role: emp.role,
      joinedAt: emp.joinedAt ?? null,
      tenureDays,
    },
    period: { start, end },
    full,
    last30,
    qualitative: {
      recentStandups: recentStandupRows.map(r => ({
        date: r.date,
        workedOn: r.workedOn ?? '',
        blockers: r.blockers ?? null,
      })),
      activeGoals: activeGoalRows.map(r => ({
        title: r.title,
        status: r.status ?? 'not_started',
        progress: r.targetValue && Number(r.targetValue) > 0
          ? Math.round(Number(r.currentValue ?? 0) / Number(r.targetValue) * 100)
          : 0,
      })),
      lastReview: lastReview
        ? {
            period: lastReview.period,
            overallRating: lastReview.overallRating ? Number(lastReview.overallRating) : null,
            strengths: lastReview.strengths ?? null,
          }
        : null,
    },
    dataConfidence,
  };
}
