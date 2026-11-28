import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { randomUUID } from 'crypto';

function getLivekitConfig() {
  const apiKey    = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const serverUrl = process.env.LIVEKIT_URL;

  if (!apiKey || !apiSecret || !serverUrl) {
    throw Object.assign(
      new Error('LiveKit not configured on this server. Set LIVEKIT_API_KEY, LIVEKIT_API_SECRET, and LIVEKIT_URL.'),
      { status: 503 },
    );
  }
  return { apiKey, apiSecret, serverUrl };
}

export function generateRoomName(): string {
  return `mtg-${randomUUID()}`;
}

/**
 * Creates a LiveKit room for a meeting. Called by the scheduler when
 * start_datetime is reached, not at scheduling time.
 */
export async function createRoom(roomName: string, endDatetime: string): Promise<void> {
  const { apiKey, apiSecret, serverUrl } = getLivekitConfig();
  const svc = new RoomServiceClient(serverUrl, apiKey, apiSecret);

  await svc.createRoom({
    name: roomName,
    // Keep the room alive for 5 minutes even if everyone leaves early,
    // so last-to-join attendees still get in.
    emptyTimeout: 5 * 60,
    maxParticipants: 50,
    metadata: JSON.stringify({ endDatetime }),
  });
}

/**
 * Issues a time-scoped JWT for a participant to join a meeting room.
 * TTL is set to the remaining meeting duration plus a 5-minute buffer.
 */
export async function generateJoinToken(params: {
  roomName: string;
  userId: number;
  userName: string;
  endDatetime: string;
}): Promise<string> {
  const { apiKey, apiSecret } = getLivekitConfig();

  const endMs     = new Date(params.endDatetime).getTime();
  const ttlSeconds = Math.max(60, Math.ceil((endMs - Date.now()) / 1000) + 300);

  const at = new AccessToken(apiKey, apiSecret, {
    identity: String(params.userId),
    name:     params.userName,
    ttl:      `${ttlSeconds}s`,
  });

  at.addGrant({
    roomJoin:     true,
    room:         params.roomName,
    canPublish:   true,
    canSubscribe: true,
  });

  return at.toJwt();
}

/**
 * Deletes the LiveKit room, kicking all participants.
 * Safe to call even if the room has already been closed.
 */
export async function closeRoom(roomName: string): Promise<void> {
  const { apiKey, apiSecret, serverUrl } = getLivekitConfig();
  const svc = new RoomServiceClient(serverUrl, apiKey, apiSecret);

  try {
    await svc.deleteRoom(roomName);
  } catch (err: any) {
    // Treat "room not found" as a no-op — may already be closed
    const msg: string = err?.message ?? '';
    if (msg.toLowerCase().includes('not found') || err?.code === 404) return;
    throw err;
  }
}

export function getServerUrl(): string {
  return getLivekitConfig().serverUrl;
}
