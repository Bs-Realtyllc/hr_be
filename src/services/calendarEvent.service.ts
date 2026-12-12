import * as calendarEventRepo from '../repositories/calendarEvent.repository';
import * as livekitSvc from './meetingLivekit.service';
import AppError from '../pkg/AppError';
import type { CalendarEventInput, CalendarEventRange } from '../dtos/calendarEvent.dto';

interface AuthUser { id: number; name: string; email: string; role: string; }

// Who may write is decided in the routes (admin only, like holidays), so the
// service only checks that the event exists.

export async function list(range: CalendarEventRange) {
  return calendarEventRepo.findInRange(range);
}

export async function getById(id: string) {
  const event = await calendarEventRepo.findById(id);
  if (!event) throw new AppError('Event not found', 404);
  return event;
}

/** Returns the saved row (with creator_name), the same shape as the list. */
export async function create(data: CalendarEventInput, actorId: number) {
  const id = await calendarEventRepo.create(data, actorId);
  return getById(String(id));
}

export async function update(id: string, data: CalendarEventInput, actorId: number) {
  await getById(id);
  await calendarEventRepo.update(id, data, actorId);
  return getById(id);
}

export async function remove(id: string) {
  await getById(id);
  await calendarEventRepo.remove(id);
}

export async function getJoinToken(eventId: number, user: AuthUser) {
  const event = await calendarEventRepo.findById(eventId);
  if (!event) throw new AppError('Event not found', 404);
  if ((event as any).event_type !== 'online') throw new AppError('This event is not an online event', 400);

  const attendees: string[] = Array.isArray(event.attendees) ? event.attendees as string[] : [];
  const isCreator = event.created_by === user.id;
  const isAttendee = attendees.includes(user.email);
  if (!isCreator && !isAttendee && user.role !== 'admin') {
    throw new AppError('You are not invited to this event', 403);
  }

  if (!event.livekit_room_name) throw new AppError('Event room not configured', 500);

  await livekitSvc.createRoom(event.livekit_room_name, (event as any).end_datetime);

  const token = await livekitSvc.generateJoinToken({
    roomName: event.livekit_room_name,
    userId: user.id,
    userName: user.name,
    endDatetime: (event as any).end_datetime,
    role: user.role,
  });

  return { token, url: livekitSvc.getServerUrl(), room: event.livekit_room_name };
}
