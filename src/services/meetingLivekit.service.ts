import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { randomUUID } from 'crypto';

function getLivekitConfig() {
  const apiKey    = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const serverUrl = process.env.LIVEKIT_URL;
  // LIVEKIT_HOST is the internal HTTP URL used for server-to-server API calls
  // (RoomServiceClient). Falls back to LIVEKIT_URL when not set.
  const hostUrl   = process.env.LIVEKIT_HOST ?? serverUrl;

  if (!apiKey || !apiSecret || !serverUrl || !hostUrl) {
    throw Object.assign(
      new Error('LiveKit not configured on this server. Set LIVEKIT_API_KEY, LIVEKIT_API_SECRET, and LIVEKIT_URL.'),
      { status: 503 },
    );
  }
  return { apiKey, apiSecret, serverUrl, hostUrl };
}

export function generateRoomName(): string {
  return `mtg-${randomUUID()}`;
}

/**
 * Creates a LiveKit room for a meeting. Called by the scheduler when
 * start_datetime is reached, not at scheduling time.
 */
export async function createRoom(roomName: string, endDatetime: string): Promise<void> {
  const { apiKey, apiSecret, hostUrl } = getLivekitConfig();
  const svc = new RoomServiceClient(hostUrl, apiKey, apiSecret);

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
 * Issues a JWT for a participant to join a meeting room.
 * Fixed 8-hour TTL so tokens remain valid regardless of when the user joins
 * relative to the scheduled meeting window.
 */
export async function generateJoinToken(params: {
  roomName: string;
  userId: number;
  userName: string;
  endDatetime: string;
  /** HR-wide role (admin/lead/employee) — carried in the token so every
   *  client can see who's a moderator (VoiceRoom.tsx's MODERATOR_ROLES). */
  role: string;
}): Promise<string> {
  const { apiKey, apiSecret } = getLivekitConfig();

  const ttlSeconds = 8 * 60 * 60; // 8 hours — join any time

  const at = new AccessToken(apiKey, apiSecret, {
    identity: String(params.userId),
    name:     params.userName,
    ttl:      `${ttlSeconds}s`,
    metadata: JSON.stringify({ role: params.role }),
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
 * Issues a lobby JWT — the participant can join the room but cannot publish
 * or subscribe to any tracks until the organizer admits them.
 * `identity` can be String(userId) for platform users or 'guest-{uuid}' for guests.
 */
export async function generateLobbyToken(params: {
  roomName:  string;
  identity:  string;
  userName:  string;
  userEmail?: string;
}): Promise<string> {
  const { apiKey, apiSecret } = getLivekitConfig();
  const ttlSeconds = 8 * 60 * 60;

  const at = new AccessToken(apiKey, apiSecret, {
    identity: params.identity,
    name:     params.userName,
    ttl:      `${ttlSeconds}s`,
    metadata: JSON.stringify({ inLobby: true, email: params.userEmail ?? '' }),
  });

  at.addGrant({
    roomJoin:     true,
    room:         params.roomName,
    canPublish:   false,
    canSubscribe: false,
  });

  return at.toJwt();
}

/**
 * Returns participants currently waiting in the lobby (inLobby: true metadata).
 */
export async function getLobbyParticipants(roomName: string): Promise<Array<{
  identity: string;
  name:     string;
  email:    string;
}>> {
  const { apiKey, apiSecret, hostUrl } = getLivekitConfig();
  const svc = new RoomServiceClient(hostUrl, apiKey, apiSecret);

  try {
    const participants = await svc.listParticipants(roomName);
    return participants
      .filter((p) => {
        try { return (JSON.parse(p.metadata ?? '{}') as any).inLobby === true; }
        catch { return false; }
      })
      .map((p) => {
        let email = '';
        try { email = (JSON.parse(p.metadata ?? '{}') as any).email ?? ''; } catch {}
        return { identity: p.identity, name: p.name || p.identity, email };
      });
  } catch (err: any) {
    const msg: string = err?.message ?? '';
    if (msg.toLowerCase().includes('not found') || err?.code === 404) return [];
    throw err;
  }
}

/**
 * Grants a lobby participant full publish/subscribe permissions (admits them).
 */
export async function admitParticipant(roomName: string, identity: string): Promise<void> {
  const { apiKey, apiSecret, hostUrl } = getLivekitConfig();
  const svc = new RoomServiceClient(hostUrl, apiKey, apiSecret);

  await svc.updateParticipant(roomName, identity, {
    metadata:   JSON.stringify({ inLobby: false }),
    permission: {
      canPublish:     true,
      canSubscribe:   true,
      canPublishData: true,
    },
  });
}

/**
 * Deletes the LiveKit room, kicking all participants.
 * Safe to call even if the room has already been closed.
 */
export async function closeRoom(roomName: string): Promise<void> {
  const { apiKey, apiSecret, hostUrl } = getLivekitConfig();
  const svc = new RoomServiceClient(hostUrl, apiKey, apiSecret);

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
