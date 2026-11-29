import * as repo from '../repositories/calendarEvent.repository';
import * as livekitSvc from './meetingLivekit.service';
import AppError from '../pkg/AppError';

interface AuthUser { id: number; name: string; email: string; role: string; }

export async function list(from?: Date, to?: Date) {
  return repo.list(from, to);
}

export async function create(data: any, actorId: number) {
  return repo.create(data, actorId);
}

export async function update(id: number, data: any, user: AuthUser) {
  const event = await repo.findById(id);
  if (!event) throw new AppError('Event not found', 404);
  if (event.created_by !== user.id && user.role !== 'admin') throw new AppError('Not authorized', 403);
  return repo.update(id, data, user.id);
}

export async function remove(id: number, user: AuthUser) {
  const event = await repo.findById(id);
  if (!event) throw new AppError('Event not found', 404);
  if (event.created_by !== user.id && user.role !== 'admin') throw new AppError('Not authorized', 403);
  await repo.remove(id);
}

export async function getJoinToken(eventId: number, user: AuthUser) {
  const event = await repo.findById(eventId);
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
  });

  return { token, url: livekitSvc.getServerUrl(), room: event.livekit_room_name };
}
