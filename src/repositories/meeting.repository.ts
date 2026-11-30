import { eq, and, gt, lt, sql, asc, inArray, type SQL } from 'drizzle-orm';
import { db } from '../config/database';
import { meetings, employees } from '../../drizzle/schema';
import type { MeetingCreateInput, MeetingRange } from '../dtos/meeting.dto';

const meetingsColumns = {
  id: meetings.id,
  title: meetings.title,
  description: meetings.description,
  start_datetime: meetings.startDatetime,
  end_datetime: meetings.endDatetime,
  attendees: meetings.attendees,
  google_event_id: meetings.googleEventId,
  meet_link: meetings.meetLink,
  livekit_room_name: meetings.livekitRoomName,
  livekit_room_status: meetings.livekitRoomStatus,
  time_zone: meetings.timeZone,
  status: meetings.status,
  created_by: meetings.createdBy,
  updated_by: meetings.updatedBy,
  created_at: meetings.createdAt,
  updated_at: meetings.updatedAt,
  recurrence_type: meetings.recurrenceType,
  recurrence_end_date: meetings.recurrenceEndDate,
  parent_meeting_id: meetings.parentMeetingId,
};

function insertedId(result: any): number {
  return result[0].insertId as number;
}

/** Converts any datetime string (ISO with/without Z, MySQL format) to "YYYY-MM-DD HH:mm:ss" in UTC.
 *  This prevents Node.js local-timezone conversion from changing the stored instant. */
function toUtcMysql(dt: string): string {
  return new Date(dt).toISOString().slice(0, 19).replace('T', ' ');
}

/** When defined, restricts results to meetings the viewer created or was invited to. */
type Viewer = { id: number; email: string } | undefined;

function viewerCondition(viewer: Viewer): SQL | undefined {
  if (!viewer) return undefined;
  return sql`(${meetings.createdBy} = ${viewer.id} OR JSON_CONTAINS(${meetings.attendees}, JSON_QUOTE(${viewer.email})))`;
}

/** Scheduled meetings from 7 days ago onward. Optionally scoped to a viewer. */
export async function findUpcomingScheduled(viewer?: Viewer) {
  const conditions: SQL[] = [
    eq(meetings.status, 'scheduled'),
    sql`${meetings.startDatetime} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)`,
  ];
  const vc = viewerCondition(viewer);
  if (vc) conditions.push(vc);

  return db
    .select({ ...meetingsColumns, creator_name: employees.name })
    .from(meetings)
    .leftJoin(employees, eq(meetings.createdBy, employees.id))
    .where(and(...conditions))
    .orderBy(asc(meetings.startDatetime));
}

/**
 * Scheduled meetings that overlap [from, to), earliest first — the same rule
 * as calendar events. Either end may be left open. Optionally scoped to a viewer.
 */
export async function findScheduledInRange({ from, to }: MeetingRange, viewer?: Viewer) {
  const conditions: SQL[] = [eq(meetings.status, 'scheduled')];
  if (from) conditions.push(gt(meetings.endDatetime, from));
  if (to) conditions.push(lt(meetings.startDatetime, to));
  const vc = viewerCondition(viewer);
  if (vc) conditions.push(vc);

  return db
    .select({ ...meetingsColumns, creator_name: employees.name })
    .from(meetings)
    .leftJoin(employees, eq(meetings.createdBy, employees.id))
    .where(and(...conditions))
    .orderBy(asc(meetings.startDatetime), asc(meetings.id));
}

export async function create(data: any) {
  const result = await db.insert(meetings).values({
    title: data.title,
    description: data.description,
    startDatetime: toUtcMysql(data.start_datetime),
    endDatetime: toUtcMysql(data.end_datetime),
    attendees: data.attendees || [],
    googleEventId: data.google_event_id,
    meetLink: data.meet_link,
    livekitRoomName: data.livekit_room_name,
    livekitRoomStatus: 'pending',
    timeZone: data.time_zone ?? null,
    createdBy: data.created_by,
    createdAt: new Date(),
    recurrenceType: data.recurrence_type ?? null,
    recurrenceEndDate: data.recurrence_end_date ? toUtcMysql(data.recurrence_end_date) : null,
    parentMeetingId: data.parent_meeting_id ?? null,
  } as any);
  return insertedId(result);
}

export async function findById(id: number | string) {
  const rows = await db
    .select({ ...meetingsColumns, creator_name: employees.name })
    .from(meetings)
    .leftJoin(employees, eq(meetings.createdBy, employees.id))
    .where(eq(meetings.id, Number(id)))
    .limit(1);
  return rows[0] || null;
}

/** Replaces the editable fields. The Google event id and Meet link stay as they are. */
export async function update(id: number | string, data: MeetingCreateInput, actorId: number) {
  await db
    .update(meetings)
    .set({
      title: data.title,
      description: data.description,
      startDatetime: data.start_datetime,
      endDatetime: data.end_datetime,
      attendees: data.attendees,
      timeZone: data.time_zone,
      recurrenceType: (data as any).recurrence_type ?? null,
      recurrenceEndDate: (data as any).recurrence_end_date ? toUtcMysql((data as any).recurrence_end_date) : null,
      updatedBy: actorId,
    } as any)
    .where(eq(meetings.id, Number(id)));
}

export async function cancel(id: number | string, actorId: number | null = null) {
  await db.update(meetings).set({ status: 'cancelled', updatedBy: actorId }).where(eq(meetings.id, Number(id)));
}

export async function updateLivekitStatus(id: number, status: 'pending' | 'active' | 'closed') {
  await db.update(meetings).set({ livekitRoomStatus: status }).where(eq(meetings.id, id));
}

/** Meetings whose start window has arrived but whose LiveKit room hasn't been created yet. */
export async function findPendingToActivate() {
  return db
    .select(meetingsColumns)
    .from(meetings)
    .where(
      and(
        eq(meetings.status, 'scheduled'),
        eq(meetings.livekitRoomStatus, 'pending'),
        // Allow joining up to 1 minute before the official start time.
        // UTC_TIMESTAMP() avoids a mismatch when MySQL's session timezone
        // differs from the UTC datetimes stored by the application.
        sql`${meetings.startDatetime} <= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 MINUTE)`,
      ),
    );
}

/** Active rooms whose end time has passed — ready to be torn down. */
export async function findActiveToClose() {
  return db
    .select(meetingsColumns)
    .from(meetings)
    .where(
      and(
        eq(meetings.livekitRoomStatus, 'active'),
        sql`${meetings.endDatetime} <= UTC_TIMESTAMP()`,
      ),
    );
}

/** Resolve employee IDs for a list of attendee e-mail addresses. */
export async function findEmployeeIdsByEmails(emails: string[]) {
  if (!emails.length) return [];
  return db
    .select({ id: employees.id, email: employees.email, name: employees.name })
    .from(employees)
    .where(inArray(employees.email, emails));
}

export async function upsertFromGoogleEvent({
  title,
  description,
  start_datetime,
  end_datetime,
  attendees,
  google_event_id,
  meet_link,
  time_zone,
}: any) {
  const attendeesArray = typeof attendees === 'string' ? JSON.parse(attendees) : attendees;
  await db
    .insert(meetings)
    .values({
      title,
      description,
      startDatetime: toUtcMysql(start_datetime),
      endDatetime: toUtcMysql(end_datetime),
      attendees: attendeesArray,
      googleEventId: google_event_id,
      meetLink: meet_link,
      timeZone: time_zone ?? null,
      createdAt: new Date(),
    } as any)
    .onDuplicateKeyUpdate({
      set: {
        title: sql`VALUES(title)`,
        description: sql`VALUES(description)`,
        startDatetime: sql`VALUES(start_datetime)`,
        endDatetime: sql`VALUES(end_datetime)`,
        attendees: sql`VALUES(attendees)`,
        meetLink: sql`VALUES(meet_link)`,
        // Keep the stored zone when Google doesn't send one
        timeZone: sql`COALESCE(VALUES(time_zone), ${meetings.timeZone})`,
      },
    });
}
