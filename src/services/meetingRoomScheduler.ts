import * as meetingRepo from '../repositories/meeting.repository';
import * as livekitSvc  from './meetingLivekit.service';

let _io: any = null;

/** Call once after Socket.IO is initialised so the scheduler can emit events. */
export function setIo(io: any) {
  _io = io;
}

async function notifyAttendees(meeting: any, event: string, payload: object) {
  if (!_io) return;

  const emails: string[] = Array.isArray(meeting.attendees) ? meeting.attendees : [];
  if (emails.length) {
    const rows = await meetingRepo.findEmployeeIdsByEmails(emails);
    for (const { id } of rows) {
      _io.to(`user:${id}`).emit(event, payload);
    }
  }

  // Always notify the creator even if they're not in the attendees list
  if (meeting.created_by) {
    _io.to(`user:${meeting.created_by}`).emit(event, payload);
  }
}

async function activatePendingMeetings() {
  const pending = await meetingRepo.findPendingToActivate();

  for (const meeting of pending) {
    if (!meeting.livekit_room_name) continue;

    try {
      await livekitSvc.createRoom(meeting.livekit_room_name, meeting.end_datetime);
      await meetingRepo.updateLivekitStatus(meeting.id, 'active');
      await notifyAttendees(meeting, 'meeting:starting', {
        meetingId: meeting.id,
        title:     meeting.title,
        startsAt:  meeting.start_datetime,
      });
      console.log(`[meetings] Room activated: ${meeting.livekit_room_name} (meetingId=${meeting.id})`);
    } catch (err: any) {
      console.error(`[meetings] Failed to activate meeting ${meeting.id}:`, err.message);
    }
  }
}

async function closeExpiredMeetings() {
  const active = await meetingRepo.findActiveToClose();

  for (const meeting of active) {
    if (!meeting.livekit_room_name) continue;

    try {
      await livekitSvc.closeRoom(meeting.livekit_room_name);
      await meetingRepo.updateLivekitStatus(meeting.id, 'closed');
      await notifyAttendees(meeting, 'meeting:ended', {
        meetingId: meeting.id,
        title:     meeting.title,
      });
      console.log(`[meetings] Room closed: ${meeting.livekit_room_name} (meetingId=${meeting.id})`);
    } catch (err: any) {
      console.error(`[meetings] Failed to close meeting ${meeting.id}:`, err.message);
    }
  }
}

let _intervalId: ReturnType<typeof setInterval> | null = null;

export function start() {
  if (_intervalId) return;

  const tick = () => {
    activatePendingMeetings().catch((e: Error) =>
      console.error('[meetings] Scheduler activate error:', e.message),
    );
    closeExpiredMeetings().catch((e: Error) =>
      console.error('[meetings] Scheduler close error:', e.message),
    );
  };

  tick(); // run immediately on startup
  _intervalId = setInterval(tick, 60 * 1000);

  console.log('✔ Meeting room scheduler  →  60 s interval');
}
