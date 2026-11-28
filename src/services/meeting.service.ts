import * as meetingRepo from '../repositories/meeting.repository';
import * as livekitSvc  from './meetingLivekit.service';
import AppError from '../pkg/AppError';
import type { MeetingCreateInput } from '../dtos/meeting.dto';
const gc = require('../services/googleCalendar');

interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
}

export async function list() {
  return meetingRepo.findUpcomingScheduled();
}

export async function create(data: MeetingCreateInput, actorId: number) {
  let googleEventId: string | null = null;

  // Google Calendar is optional — create the calendar invite if connected,
  // but don't block the meeting if it isn't. Meet link generation is removed;
  // attendees join via the HR platform instead.
  try {
    const result = await gc.createMeetingEvent({
      title:         data.title,
      description:   data.description,
      startDateTime: data.start_datetime,
      endDateTime:   data.end_datetime,
      attendees:     data.attendees,
    });
    googleEventId = result.googleEventId;
  } catch (err: any) {
    if (err?.code === 'GOOGLE_NOT_CONNECTED') {
      console.warn('[meetings] Google Calendar not connected — skipping calendar invite');
    } else {
      const detail = err?.response?.data?.error?.message || err.message;
      console.error('[meetings] Google Calendar error:', detail);
      throw new AppError(`Google Calendar: ${detail}`, 502);
    }
  }

  const livekitRoomName = livekitSvc.generateRoomName();

  const id = await meetingRepo.create({
    ...data,
    google_event_id:    googleEventId,
    meet_link:          null, // Google Meet removed; platform provides the room
    livekit_room_name:  livekitRoomName,
    created_by:         actorId,
  });

  return {
    id,
    title:            data.title,
    start_datetime:   data.start_datetime,
    end_datetime:     data.end_datetime,
    livekit_room_name: livekitRoomName,
    googleEventId,
  };
}

export async function remove(id: string, user: AuthUser) {
  const meeting: any = await meetingRepo.findById(id);
  if (!meeting) throw new AppError('Meeting not found', 404);
  if (meeting.created_by !== user.id && user.role !== 'admin') {
    throw new AppError('Not authorized', 403);
  }

  // Close the LiveKit room if it is currently active
  if (meeting.livekit_room_status === 'active' && meeting.livekit_room_name) {
    await livekitSvc.closeRoom(meeting.livekit_room_name).catch((e: Error) =>
      console.error('[meetings] LiveKit close on cancel failed:', e.message),
    );
  }

  await meetingRepo.cancel(id, user.id);
  if (meeting.livekit_room_status !== 'closed') {
    await meetingRepo.updateLivekitStatus(Number(id), 'closed');
  }
}

/**
 * Returns a LiveKit join token for the requesting user.
 * Validates: attendee eligibility, meeting status, and timing window.
 */
export async function getJoinToken(meetingId: string, user: AuthUser) {
  const meeting: any = await meetingRepo.findById(meetingId);
  if (!meeting) throw new AppError('Meeting not found', 404);
  if (meeting.status === 'cancelled') throw new AppError('Meeting has been cancelled', 410);

  // Allow joining up to 5 minutes before the scheduled start
  const fiveMinEarly = new Date(meeting.start_datetime).getTime() - 5 * 60 * 1000;
  if (Date.now() < fiveMinEarly) {
    throw new AppError('Meeting has not started yet', 403);
  }
  if (meeting.livekit_room_status === 'closed') {
    throw new AppError('Meeting has ended', 410);
  }

  // Check attendee access — organiser is always allowed
  const attendees: string[] = Array.isArray(meeting.attendees) ? meeting.attendees : [];
  const isOrganiser = meeting.created_by === user.id;
  const isAttendee  = attendees.includes(user.email);
  if (!isOrganiser && !isAttendee && user.role !== 'admin') {
    throw new AppError('You are not invited to this meeting', 403);
  }

  if (!meeting.livekit_room_name) {
    throw new AppError('Meeting room is not configured', 500);
  }

  // If the room is still pending but we're within the join window,
  // the scheduler will activate it within the next tick (≤ 1 min).
  if (meeting.livekit_room_status === 'pending') {
    throw new AppError('Meeting room is not ready yet — please try again in a moment', 503);
  }

  const token = await livekitSvc.generateJoinToken({
    roomName:    meeting.livekit_room_name,
    userId:      user.id,
    userName:    user.name,
    endDatetime: meeting.end_datetime,
  });

  return {
    token,
    url:  livekitSvc.getServerUrl(),
    room: meeting.livekit_room_name,
  };
}

/**
 * Force-ends a meeting early. Only the organiser or an admin may call this.
 */
export async function endMeeting(meetingId: string, user: AuthUser, io?: any) {
  const meeting: any = await meetingRepo.findById(meetingId);
  if (!meeting) throw new AppError('Meeting not found', 404);
  if (meeting.created_by !== user.id && user.role !== 'admin') {
    throw new AppError('Not authorized', 403);
  }
  if (meeting.livekit_room_status === 'closed') {
    throw new AppError('Meeting is already closed', 409);
  }

  if (meeting.livekit_room_name && meeting.livekit_room_status === 'active') {
    await livekitSvc.closeRoom(meeting.livekit_room_name);
  }

  await meetingRepo.updateLivekitStatus(Number(meetingId), 'closed');

  if (io) {
    const emails: string[] = Array.isArray(meeting.attendees) ? meeting.attendees : [];
    if (emails.length) {
      const rows = await meetingRepo.findEmployeeIdsByEmails(emails);
      for (const { id } of rows) {
        io.to(`user:${id}`).emit('meeting:ended', { meetingId: meeting.id, title: meeting.title });
      }
    }
    if (meeting.created_by) {
      io.to(`user:${meeting.created_by}`).emit('meeting:ended', { meetingId: meeting.id, title: meeting.title });
    }
  }
}

export async function getMeetingStatus(meetingId: string, userId: number) {
  const meeting: any = await meetingRepo.findById(meetingId);
  if (!meeting) throw new AppError('Meeting not found', 404);

  return {
    id:                  meeting.id,
    title:               meeting.title,
    status:              meeting.status,
    livekit_room_status: meeting.livekit_room_status,
    start_datetime:      meeting.start_datetime,
    end_datetime:        meeting.end_datetime,
  };
}
