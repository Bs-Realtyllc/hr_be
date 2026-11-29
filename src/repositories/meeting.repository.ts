import { eq, and, sql, asc, inArray } from 'drizzle-orm';
import { db } from '../config/database';
import { meetings, employees } from '../../drizzle/schema';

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

export async function findUpcomingScheduled(from?: Date, to?: Date, userId?: number, userEmail?: string, isAdmin?: boolean) {
  const conditions = [eq(meetings.status, 'scheduled')];
  if (from && to) {
    // Overlap: meeting starts before `to` AND ends after `from`
    conditions.push(sql`${meetings.startDatetime} < ${toUtcMysql(to.toISOString())}`);
    conditions.push(sql`${meetings.endDatetime} > ${toUtcMysql(from.toISOString())}`);
  } else {
    // Default: show meetings from the last 7 days onward
    conditions.push(sql`${meetings.startDatetime} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)`);
  }
  if (!isAdmin && userId) {
    conditions.push(sql`(${meetings.createdBy} = ${userId} OR JSON_CONTAINS(${meetings.attendees}, JSON_QUOTE(${userEmail ?? ''})))`);
  }
  return db
    .select({
      ...meetingsColumns,
      creator_name: employees.name,
    })
    .from(meetings)
    .leftJoin(employees, eq(meetings.createdBy, employees.id))
    .where(and(...conditions))
    .orderBy(asc(meetings.startDatetime));
}

export async function findByIdFull(id: number | string) {
  const rows = await db
    .select({ ...meetingsColumns, creator_name: employees.name })
    .from(meetings)
    .leftJoin(employees, eq(meetings.createdBy, employees.id))
    .where(eq(meetings.id, Number(id)))
    .limit(1);
  return rows[0] || null;
}

/** Converts any datetime string (ISO with/without Z, MySQL format) to "YYYY-MM-DD HH:mm:ss" in UTC.
 *  This prevents Node.js local-timezone conversion from changing the stored instant. */
function toUtcMysql(dt: string): string {
  return new Date(dt).toISOString().slice(0, 19).replace('T', ' ');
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
    createdBy: data.created_by,
    createdAt: new Date(),
    recurrenceType: data.recurrence_type ?? null,
    recurrenceEndDate: data.recurrence_end_date ? toUtcMysql(data.recurrence_end_date) : null,
    parentMeetingId: data.parent_meeting_id ?? null,
  } as any);
  return insertedId(result);
}

export async function findById(id: number | string) {
  const rows = await db.select(meetingsColumns).from(meetings).where(eq(meetings.id, Number(id))).limit(1);
  return rows[0] || null;
}

export async function updateFields(id: number, data: any, actorId: number) {
  await db.update(meetings).set({
    title: data.title,
    description: data.description,
    startDatetime: toUtcMysql(data.start_datetime),
    endDatetime: toUtcMysql(data.end_datetime),
    attendees: data.attendees || [],
    updatedBy: actorId,
    recurrenceType: data.recurrence_type ?? null,
    recurrenceEndDate: data.recurrence_end_date ? toUtcMysql(data.recurrence_end_date) : null,
  } as any).where(eq(meetings.id, id));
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
      },
    });
}
