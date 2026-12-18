import { randomUUID } from 'crypto';
import * as meetingRepo from '../repositories/meeting.repository';
import * as livekitSvc  from './meetingLivekit.service';
import AppError from '../pkg/AppError';
import { sendPlatformMail } from '../pkg/mailer';
import { fromDbUtc } from '../pkg/instant';
import type { MeetingCreateInput, MeetingRange } from '../dtos/meeting.dto';
const gc = require('../services/googleCalendar');

interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
}

/** With a range: scheduled meetings in it. Without: from 7 days ago on (the old calendar page).
 *  Admins see all meetings; everyone else only sees meetings they created or were invited to. */
export async function list(range: MeetingRange, user: AuthUser) {
  const viewer = user.role === 'admin' ? undefined : { id: user.id, email: user.email };
  if (!range.from && !range.to) return meetingRepo.findUpcomingScheduled(viewer);
  return meetingRepo.findScheduledInRange(range, viewer);
}

function googleError(err: any) {
  const detail = err?.response?.data?.error?.message || err.message;
  console.error('[meetings] Google Calendar error:', detail);
  return new AppError(`Google Calendar: ${detail}`, 502);
}

/** A scheduled meeting that `user` may change: its creator or an admin. */
async function findEditable(id: string, user: AuthUser) {
  const meeting: any = await meetingRepo.findById(id);
  if (!meeting || meeting.status !== 'scheduled') throw new AppError('Meeting not found', 404);
  if (meeting.created_by !== user.id && user.role !== 'admin') {
    throw new AppError('Not authorized', 403);
  }
  return meeting;
}

export async function create(data: MeetingCreateInput, actorId: number) {
  let googleEventId: string | null = null;

  // Google Calendar is optional — create the calendar invite if connected,
  // but don't block the meeting if it isn't. Meet link generation is removed;
  // attendees join via the HR platform instead.
  try {
    const result = await gc.createMeetingEvent({
      title: data.title,
      description: data.description,
      startDateTime: fromDbUtc(data.start_datetime),
      endDateTime: fromDbUtc(data.end_datetime),
      attendees: data.attendees,
      timeZone: data.time_zone,
    });
    googleEventId = result.googleEventId;
  } catch (err: any) {
    if (err?.code === 'GOOGLE_NOT_CONNECTED') {
      console.warn('[meetings] Google Calendar not connected — skipping calendar invite');
    } else {
      throw googleError(err);
    }
  }

  const livekitRoomName = livekitSvc.generateRoomName();

  const id = await meetingRepo.create({
    ...data,
    google_event_id:    googleEventId,
    meet_link:          null,
    livekit_room_name:  livekitRoomName,
    created_by:         actorId,
  });

  // Re-fetch the full row (includes creator_name join) so the frontend
  // gets a complete MeetingEvent object back from POST, not a partial one.
  const fullMeeting = await meetingRepo.findById(id);

  // Send meeting invite email to all attendees (best-effort, non-blocking)
  sendMeetingInviteEmails(fullMeeting, data.attendees).catch((err: Error) =>
    console.error('[meetings] Invite email failed:', err.message),
  );

  return fullMeeting;
}

function buildMeetingInviteHtml(meeting: any, calendarUrl: string): string {
  const start = new Date(meeting.start_datetime + (meeting.start_datetime.endsWith('Z') ? '' : 'Z'));
  const end   = new Date(meeting.end_datetime   + (meeting.end_datetime.endsWith('Z')   ? '' : 'Z'));
  const fmt = (d: Date) =>
    d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
                                  hour: '2-digit', minute: '2-digit', timeZoneName: 'short', timeZone: 'UTC' });
  const organizer = meeting.creator_name || 'HR Platform';

  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1a1a2e">
      <div style="background:#2563eb;padding:24px 32px;border-radius:8px 8px 0 0">
        <h1 style="margin:0;color:#fff;font-size:20px">📅 Meeting Invitation</h1>
      </div>
      <div style="background:#f8fafc;padding:24px 32px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 8px 8px">
        <h2 style="margin:0 0 16px;font-size:18px;color:#0f172a">${meeting.title}</h2>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px">
          <tr>
            <td style="padding:6px 0;color:#64748b;width:90px">Organizer</td>
            <td style="padding:6px 0;font-weight:600">${organizer}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#64748b">Start</td>
            <td style="padding:6px 0">${fmt(start)}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#64748b">End</td>
            <td style="padding:6px 0">${fmt(end)}</td>
          </tr>
          ${meeting.description ? `
          <tr>
            <td style="padding:6px 0;color:#64748b;vertical-align:top">Agenda</td>
            <td style="padding:6px 0">${meeting.description}</td>
          </tr>` : ''}
        </table>
        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:16px;text-align:center">
          <p style="margin:0 0 12px;color:#1e40af;font-size:14px">
            The meeting room opens automatically at the scheduled time.<br/>
            Click below to open the HR Platform calendar.
          </p>
          <a href="${calendarUrl}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:10px 24px;border-radius:6px;font-weight:600;font-size:14px">
            Open Calendar &amp; Join
          </a>
        </div>
        <p style="margin:16px 0 0;font-size:12px;color:#94a3b8;text-align:center">
          HR Platform — this is an automated message, please do not reply.
        </p>
      </div>
    </div>`;
}

async function sendMeetingInviteEmails(meeting: any, attendees: string[]) {
  if (!attendees?.length) return;
  const calendarUrl = `${process.env.FRONTEND_URL || 'http://localhost:6001'}/calendar`;
  const html    = buildMeetingInviteHtml(meeting, calendarUrl);
  const subject = `Meeting Invitation: ${meeting.title}`;
  const results = await Promise.allSettled(
    attendees.map(email => sendPlatformMail(email, subject, html)),
  );
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      console.log(`[meetings] Invite email sent → ${attendees[i]}`);
    } else {
      console.error(`[meetings] Invite email FAILED → ${attendees[i]}:`, (result.reason as Error)?.message);
    }
  });
}

/** Edits the meeting and its Google Calendar event (Google first, so a failure changes nothing). */
export async function update(id: string, data: MeetingCreateInput, user: AuthUser) {
  const meeting = await findEditable(id, user);

  if (meeting.google_event_id) {
    try {
      await gc.updateMeetingEvent(meeting.google_event_id, {
        title: data.title,
        description: data.description,
        startDateTime: fromDbUtc(data.start_datetime),
        endDateTime: fromDbUtc(data.end_datetime),
        attendees: data.attendees,
        timeZone: data.time_zone,
      });
    } catch (err: any) {
      throw googleError(err);
    }
  }

  await meetingRepo.update(id, data, user.id);
  return meetingRepo.findById(id);
}

/** Cancels the meeting and deletes its Google Calendar event (Google first, so a failure changes nothing). */
export async function remove(id: string, user: AuthUser) {
  const meeting = await findEditable(id, user);

  if (meeting.google_event_id) {
    try {
      await gc.deleteMeetingEvent(meeting.google_event_id);
    } catch (err: any) {
      throw googleError(err);
    }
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
 * Anyone invited (or any admin) can join at any time — before, during, or
 * after the scheduled window, matching Google Meet behaviour.
 * The room is created on-demand if it has not been activated yet.
 */
export async function getJoinToken(meetingId: string, user: AuthUser) {
  const meeting: any = await meetingRepo.findById(meetingId);
  if (!meeting) throw new AppError('Meeting not found', 404);
  if (meeting.status === 'cancelled') throw new AppError('Meeting has been cancelled', 410);

  if (!meeting.livekit_room_name) {
    throw new AppError('Meeting room is not configured', 500);
  }

  // Create the LiveKit room on-demand if it isn't active yet.
  // createRoom is idempotent — safe to call even if the room already exists.
  if (meeting.livekit_room_status !== 'active') {
    await livekitSvc.createRoom(meeting.livekit_room_name, meeting.end_datetime);
    await meetingRepo.updateLivekitStatus(Number(meetingId), 'active');
  }

  const attendees: string[] = Array.isArray(meeting.attendees) ? meeting.attendees : [];
  const isOrganiser = meeting.created_by === user.id;
  const isAttendee  = attendees.includes(user.email);

  // Non-attendees (who aren't the organiser or an admin) go to the lobby.
  // They join the room with restricted permissions so the organiser can see
  // them waiting and choose to admit them.
  if (!isOrganiser && !isAttendee && user.role !== 'admin') {
    const token = await livekitSvc.generateLobbyToken({
      roomName:  meeting.livekit_room_name,
      identity:  String(user.id),
      userName:  user.name,
      userEmail: user.email,
    });
    return {
      token,
      url:     livekitSvc.getServerUrl(),
      room:    meeting.livekit_room_name,
      inLobby: true,
    };
  }

  const token = await livekitSvc.generateJoinToken({
    roomName:    meeting.livekit_room_name,
    userId:      user.id,
    userName:    user.name,
    endDatetime: meeting.end_datetime,
    role:        user.role,
  });

  return {
    token,
    url:     livekitSvc.getServerUrl(),
    room:    meeting.livekit_room_name,
    inLobby: false,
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
  // Idempotent: if the room is already closed (double-click, reconnect race,
  // or prior cancel) treat as success — the goal is already achieved.
  if (meeting.livekit_room_status === 'closed') {
    return;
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

/** Returns the list of participants waiting in the lobby. Only the organiser or an admin may call this. */
export async function getLobbyParticipants(meetingId: string, user: AuthUser) {
  const meeting: any = await meetingRepo.findById(meetingId);
  if (!meeting) throw new AppError('Meeting not found', 404);
  if (meeting.created_by !== user.id && user.role !== 'admin') {
    throw new AppError('Not authorized', 403);
  }
  if (!meeting.livekit_room_name) return [];
  return livekitSvc.getLobbyParticipants(meeting.livekit_room_name);
}

/** Admits a lobby participant — upgrades their permissions to full access. Only the organiser or an admin may call this. */
export async function admitLobbyParticipant(meetingId: string, identity: string, user: AuthUser) {
  const meeting: any = await meetingRepo.findById(meetingId);
  if (!meeting) throw new AppError('Meeting not found', 404);
  if (meeting.created_by !== user.id && user.role !== 'admin') {
    throw new AppError('Not authorized', 403);
  }
  if (!meeting.livekit_room_name) throw new AppError('Meeting room is not configured', 500);
  await livekitSvc.admitParticipant(meeting.livekit_room_name, identity);
}

/** Non-sensitive meeting info returned to unauthenticated guests before they join. */
export async function getPublicInfo(meetingId: string) {
  const meeting: any = await meetingRepo.findById(meetingId);
  if (!meeting || meeting.status === 'cancelled') throw new AppError('Meeting not found', 404);
  return {
    id:             meeting.id,
    title:          meeting.title,
    start_datetime: meeting.start_datetime,
    end_datetime:   meeting.end_datetime,
    creator_name:   meeting.creator_name ?? null,
    status:         meeting.status,
  };
}

/**
 * Lets an unauthenticated guest join the meeting lobby with a chosen display name.
 * A unique guest identity is generated so the organiser sees their name, not an ID.
 */
export async function guestJoin(meetingId: string, displayName: string) {
  const meeting: any = await meetingRepo.findById(meetingId);
  if (!meeting || meeting.status === 'cancelled') throw new AppError('Meeting not found', 404);

  if (!meeting.livekit_room_name) throw new AppError('Meeting room is not configured', 500);

  if (meeting.livekit_room_status !== 'active') {
    await livekitSvc.createRoom(meeting.livekit_room_name, meeting.end_datetime);
    await meetingRepo.updateLivekitStatus(Number(meetingId), 'active');
  }

  const token = await livekitSvc.generateLobbyToken({
    roomName: meeting.livekit_room_name,
    identity: `guest-${randomUUID()}`,
    userName: displayName.trim(),
  });

  return {
    token,
    url:     livekitSvc.getServerUrl(),
    room:    meeting.livekit_room_name,
    inLobby: true,
  };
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
