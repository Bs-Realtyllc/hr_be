import { eq, and, sql, asc } from 'drizzle-orm';
import { db } from '../config/database';
import { calendarEvents, employees } from '../../drizzle/schema';
import * as livekitSvc from '../services/meetingLivekit.service';

const cols = {
  id: calendarEvents.id,
  title: calendarEvents.title,
  description: calendarEvents.description,
  start_datetime: calendarEvents.startDatetime,
  end_datetime: calendarEvents.endDatetime,
  event_type: calendarEvents.eventType,
  location: calendarEvents.location,
  meet_link: calendarEvents.meetLink,
  livekit_room_name: calendarEvents.livekitRoomName,
  attendees: calendarEvents.attendees,
  time_zone: calendarEvents.timeZone,
  created_by: calendarEvents.createdBy,
  updated_by: calendarEvents.updatedBy,
  created_at: calendarEvents.createdAt,
  updated_at: calendarEvents.updatedAt,
};

function toUtcMysql(dt: string): string {
  return new Date(dt).toISOString().slice(0, 19).replace('T', ' ');
}

function insertedId(result: any): number {
  return result[0].insertId as number;
}

export async function list(from?: Date, to?: Date) {
  const conditions: any[] = [];
  if (from && to) {
    conditions.push(sql`${calendarEvents.startDatetime} < ${toUtcMysql(to.toISOString())}`);
    conditions.push(sql`${calendarEvents.endDatetime} > ${toUtcMysql(from.toISOString())}`);
  } else {
    conditions.push(sql`${calendarEvents.startDatetime} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)`);
  }
  return db
    .select({ ...cols, creator_name: employees.name })
    .from(calendarEvents)
    .leftJoin(employees, eq(calendarEvents.createdBy, employees.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(calendarEvents.startDatetime));
}

export async function findById(id: number) {
  const rows = await db
    .select({ ...cols, creator_name: employees.name })
    .from(calendarEvents)
    .leftJoin(employees, eq(calendarEvents.createdBy, employees.id))
    .where(eq(calendarEvents.id, id))
    .limit(1);
  return rows[0] || null;
}

export async function create(data: any, actorId: number) {
  const livekitRoomName = data.event_type === 'online' ? livekitSvc.generateRoomName() : null;
  const result = await db.insert(calendarEvents).values({
    title: data.title,
    description: data.description,
    startDatetime: toUtcMysql(data.start_datetime),
    endDatetime: toUtcMysql(data.end_datetime),
    eventType: data.event_type,
    location: data.location,
    meetLink: data.meet_link,
    livekitRoomName,
    attendees: data.attendees || [],
    timeZone: data.time_zone,
    createdBy: actorId,
    createdAt: new Date(),
  } as any);
  return findById(insertedId(result));
}

export async function update(id: number, data: any, actorId: number) {
  await db.update(calendarEvents).set({
    title: data.title,
    description: data.description,
    startDatetime: toUtcMysql(data.start_datetime),
    endDatetime: toUtcMysql(data.end_datetime),
    eventType: data.event_type,
    location: data.location,
    meetLink: data.meet_link,
    attendees: data.attendees || [],
    timeZone: data.time_zone,
    updatedBy: actorId,
  }).where(eq(calendarEvents.id, id));
  return findById(id);
}

export async function remove(id: number) {
  await db.delete(calendarEvents).where(eq(calendarEvents.id, id));
}

export async function updateLivekitStatus(id: number, roomName: string) {
  await db.update(calendarEvents).set({ livekitRoomName: roomName }).where(eq(calendarEvents.id, id));
}
