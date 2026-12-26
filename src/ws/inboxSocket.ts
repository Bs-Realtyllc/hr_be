import type { Server as HttpServer } from 'http';
import { Server as SocketServer, Socket } from 'socket.io';
import * as repo from '../repositories/inbox.repository';
import * as inboxService from '../services/inbox.service';
import { hydrateAudioUrl, getDmMessageById } from '../repositories/inbox.mongo.repository';
import { MULTI_TENANT, SHARED_SITE_URL } from '../config/tenancy';
import { corsOptions, TENANT_HEADER } from '../middleware/tenant';
import { verifyLoginToken } from '../middleware/auth';
import { companyInToken } from '../pkg/authToken';
import { runAsTenant } from '../pkg/requestContext';
import { initialRooms, roomName, tenantIo, type TenantIo } from './tenantRooms';
import * as tenantService from '../services/tenant.service';

interface AuthPayload { id: number; name: string; role: string; }

interface ChatState {
  /* Typing state: channelId → Set<userName> */
  typingState: Map<string, Set<string>>;
  typingTimers: Map<string, ReturnType<typeof setTimeout>>;
  /*
   * Multi-socket presence tracking.
   * A single user can have multiple open tabs / Capacitor instances.
   * We only mark them offline when their LAST socket disconnects.
   */
  onlineSockets: Map<number, Set<string>>;
}

/* One per company (a single one when MULTI_TENANT is off): channel and employee ids repeat */
const chatStates = new Map<number | undefined, ChatState>();

function chatStateFor(tenantId: number | undefined): ChatState {
  let state = chatStates.get(tenantId);
  if (!state) {
    state = { typingState: new Map(), typingTimers: new Map(), onlineSockets: new Map() };
    chatStates.set(tenantId, state);
  }
  return state;
}

/* Heartbeat timeout per socket (90 s without ping → away) */
const heartbeatTimers = new Map<string, ReturnType<typeof setTimeout>>();

const HEARTBEAT_TIMEOUT_MS = 90_000;

function getTypingKey(channelId: string, userId: number) {
  return `${channelId}:${userId}`;
}

function resetHeartbeat(socketId: string, userId: number, io: TenantIo) {
  if (heartbeatTimers.has(socketId)) clearTimeout(heartbeatTimers.get(socketId)!);
  heartbeatTimers.set(socketId, setTimeout(async () => {
    /* No ping in 90 s — downgrade to away */
    await repo.upsertPresence(userId, 'away').catch(() => {});
    io.emit('presence:update', { employee_id: userId, status: 'away' });
  }, HEARTBEAT_TIMEOUT_MS));
}

const loginToken = ({ handshake }: Socket) => handshake.auth?.token ?? handshake.headers?.authorization?.split(' ')[1];

/** Starts live chat. The result only ever reaches sockets of the current company. */
export function attachInboxSocket(httpServer: HttpServer): TenantIo {
  const server = new SocketServer(httpServer, {
    cors: corsOptions({
      origin: process.env.FRONTEND_URL || 'http://localhost:6001',
      methods: ['GET', 'POST'],
      credentials: true,
    }),
    path: '/ws/inbox',
  });

  /* ── Company ─────────────────────────────────────────────── */
  server.use(async (socket, next) => {
    if (!MULTI_TENANT) return next();
    try {
      const slug = SHARED_SITE_URL ? companyInToken(loginToken(socket)) : socket.handshake.headers[TENANT_HEADER];
      const tenant = await tenantService.resolve(String(slug ?? ''));
      socket.data.tenant = tenant;
      /* Every event this socket sends is handled in its own company's database */
      socket.use((_event, nextEvent) => runAsTenant(tenant, nextEvent));
      next();
    } catch {
      next(new Error('Company not found'));
    }
  });

  /* ── Auth middleware ─────────────────────────────────────── */
  server.use((socket, next) => {
    const token = loginToken(socket);
    if (!token) return next(new Error('Authentication required'));
    try {
      const payload = runAsTenant(socket.data.tenant, () => verifyLoginToken(token) as AuthPayload);
      (socket as any).user = payload;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  /* ── Connection ──────────────────────────────────────────── */
  const io = tenantIo(server);

  server.on('connection', (socket: Socket) => runAsTenant(socket.data.tenant, () => onConnection(socket)));

  async function onConnection(socket: Socket) {
    const user: AuthPayload = (socket as any).user;
    socket.data.userId = user.id;
    const { typingState, typingTimers, onlineSockets } = chatStateFor(socket.data.tenant?.id);
    socket.join(initialRooms());

    /* Put the socket in a personal room for targeted DM notifications */
    socket.join(roomName(`user:${user.id}`));

    /* Admins/leads also join a shared room so broadcasts meant for "anyone
     * watching the team" (e.g. clock:sync for attendance dashboards) reach
     * them without having to join every individual employee's own room. */
    if (user.role === 'admin' || user.role === 'lead') {
      socket.join(roomName('role:admin-lead'));
    }

    /* Track this socket for multi-tab presence */
    if (!onlineSockets.has(user.id)) onlineSockets.set(user.id, new Set());
    onlineSockets.get(user.id)!.add(socket.id);

    /* Mark user as online & start heartbeat watcher. Not awaited: the handlers below must be
     * in place before the client's first events arrive, or a join-channel is lost. */
    resetHeartbeat(socket.id, user.id, io);
    void repo.upsertPresence(user.id, 'online')
      .catch(() => {})
      .then(() => {
        io.emit('presence:update', { employee_id: user.id, status: 'online' });
        /* Send current presence snapshot to the newly connected client only */
        return repo.getAllPresence();
      })
      .then(snapshot => socket.emit('presence:snapshot', snapshot))
      .catch(() => {});

    /* ── Heartbeat ───────────────────────────────────────────── */
    socket.on('ping', () => {
      socket.emit('pong');
      resetHeartbeat(socket.id, user.id, io);
      /* If user was downgraded to away, bring them back */
      repo.upsertPresence(user.id, 'online').catch(() => {});
    });

    /* ── join-channel ────────────────────────────────────────── */
    socket.on('join-channel', async (channelId: string) => {
      try {
        const ch = await repo.findChannelById(Number(channelId));
        if (!ch) return;
        if (ch.is_private) {
          const role = await repo.getMemberRole(user.id, Number(channelId));
          if (!role) return; // not a member — silently refuse
        }
        socket.join(roomName(`channel:${channelId}`));
      } catch {
        // ignore
      }
    });

    socket.on('leave-channel', (channelId: string) => {
      socket.leave(roomName(`channel:${channelId}`));
    });

    /* ── message:send ────────────────────────────────────────── */
    socket.on('message:send', async (data: { channelId: number; content: string; replyToId?: string }) => {
      try {
        /* Enforce per-member write permissions for private channels */
        const memberRole = await repo.getMemberRole(user.id, data.channelId);
        if (memberRole === 'readonly') {
          socket.emit('error', { code: 403, message: 'You are read-only in this channel' });
          return;
        }
        const msg = await inboxService.sendMessage(user, data.channelId, data.content, data.replyToId);
        io.to(`channel:${data.channelId}`).emit('message:new', msg);
      } catch (err: any) {
        socket.emit('error', { code: err.status ?? 500, message: err.message });
      }
    });

    /* ── message:edit ────────────────────────────────────────── */
    socket.on('message:edit', async (data: { messageId: string; content: string; channelId: number }) => {
      try {
        const result = await inboxService.editMessage(user, data.messageId, data.content);
        io.to(`channel:${data.channelId}`).emit('message:edited', result);
      } catch (err: any) {
        socket.emit('error', { code: err.status ?? 500, message: err.message });
      }
    });

    /* ── message:delete ──────────────────────────────────────── */
    socket.on('message:delete', async (data: { messageId: string; channelId: number }) => {
      try {
        await inboxService.deleteMessage(user, data.messageId);
        io.to(`channel:${data.channelId}`).emit('message:deleted', { id: data.messageId });
      } catch (err: any) {
        socket.emit('error', { code: err.status ?? 500, message: err.message });
      }
    });

    /* ── reaction:toggle ─────────────────────────────────────── */
    socket.on('reaction:toggle', async (data: { messageId: string; emoji: string; channelId: number }) => {
      try {
        const result = await inboxService.toggleReaction(user, data.messageId, data.emoji);
        io.to(`channel:${data.channelId}`).emit('reaction:updated', result);
      } catch (err: any) {
        socket.emit('error', { code: err.status ?? 500, message: err.message });
      }
    });

    /* ── typing ──────────────────────────────────────────────── */
    socket.on('typing:start', (channelId: string) => {
      const key = getTypingKey(channelId, user.id);

      if (!typingState.has(channelId)) typingState.set(channelId, new Set());
      typingState.get(channelId)!.add(user.name);
      io.to(`channel:${channelId}`).emit('typing:update', {
        channelId,
        users: Array.from(typingState.get(channelId)!),
      });

      if (typingTimers.has(key)) clearTimeout(typingTimers.get(key)!);
      typingTimers.set(key, setTimeout(() => {
        typingState.get(channelId)?.delete(user.name);
        io.to(`channel:${channelId}`).emit('typing:update', {
          channelId,
          users: Array.from(typingState.get(channelId) ?? []),
        });
        typingTimers.delete(key);
      }, 5000));
    });

    socket.on('typing:stop', (channelId: string) => {
      const key = getTypingKey(channelId, user.id);
      typingState.get(channelId)?.delete(user.name);
      io.to(`channel:${channelId}`).emit('typing:update', {
        channelId,
        users: Array.from(typingState.get(channelId) ?? []),
      });
      if (typingTimers.has(key)) { clearTimeout(typingTimers.get(key)!); typingTimers.delete(key); }
    });

    /* ── DMs ─────────────────────────────────────────────────── */
    socket.on('dm:send', async (data: { toUserId: number; content: string }) => {
      try {
        const result = await inboxService.sendDm(user, data.toUserId, data.content);
        const hydratedContent = await hydrateAudioUrl(data.content);
        const payload = {
          id: result.id,
          from: user.id,
          from_name: user.name,
          to: data.toUserId,
          content: hydratedContent,
          created_at: new Date().toISOString(),
        };
        io.to(`user:${data.toUserId}`).emit('dm:new', payload);
        /* Notify sender's other open tabs — the sending tab ignores it via myIdRef guard */
        io.to(`user:${user.id}`).emit('dm:new', payload);
        socket.emit('dm:sent', { localTs: data.content, id: result.id });
      } catch (err: any) {
        socket.emit('error', { code: err.status ?? 500, message: err.message });
      }
    });

    /* ── dm:edit ─────────────────────────────────────────────── */
    socket.on('dm:edit', async (data: { messageId: string; content: string }) => {
      try {
        const dm = await getDmMessageById(data.messageId);
        const result = await inboxService.editDm(user, data.messageId, data.content);
        io.to(`user:${user.id}`).emit('dm:edited', result);
        if (dm) {
          const partnerId = dm.from_employee_id === user.id ? dm.to_employee_id : dm.from_employee_id;
          io.to(`user:${partnerId}`).emit('dm:edited', result);
        }
      } catch (err: any) {
        socket.emit('error', { code: err.status ?? 500, message: err.message });
      }
    });

    /* ── dm:delete ───────────────────────────────────────────── */
    socket.on('dm:delete', async (data: { messageId: string }) => {
      try {
        const dm = await getDmMessageById(data.messageId);
        await inboxService.deleteDm(user, data.messageId);
        io.to(`user:${user.id}`).emit('dm:deleted', { id: data.messageId });
        if (dm) {
          const partnerId = dm.from_employee_id === user.id ? dm.to_employee_id : dm.from_employee_id;
          io.to(`user:${partnerId}`).emit('dm:deleted', { id: data.messageId });
        }
      } catch (err: any) {
        socket.emit('error', { code: err.status ?? 500, message: err.message });
      }
    });

    /* ── Voice ───────────────────────────────────────────────── */
    /* Each socket remembers the voice channel it joined, so closing that tab /
       navigating away (socket disconnect) removes the user from the channel
       even when they still have other tabs open. */
    socket.on('voice:join', async (rawChannelId: number) => {
      const channelId = Number(rawChannelId);
      try {
        const previous  = await inboxService.otherVoiceChannels(user.id, channelId);
        const occupants = await inboxService.joinVoice(user, channelId);
        const prevOnSocket = socket.data.voiceChannelId as number | undefined;
        if (prevOnSocket != null && prevOnSocket !== channelId) socket.leave(roomName(`voice:${prevOnSocket}`));
        socket.data.voiceChannelId = channelId;
        socket.join(roomName(`voice:${channelId}`));
        io.emit(`voice:presence:${channelId}`, occupants);
        for (const id of previous) io.emit(`voice:presence:${id}`, await inboxService.voiceOccupants(id));
      } catch (err: any) {
        socket.emit('error', { code: err.status ?? 500, message: err.message });
      }
    });

    socket.on('voice:leave', async (rawChannelId: number) => {
      const channelId = Number(rawChannelId);
      try {
        const occupants = await inboxService.leaveVoice(user, channelId);
        socket.leave(roomName(`voice:${channelId}`));
        if (socket.data.voiceChannelId === channelId) delete socket.data.voiceChannelId;
        io.emit(`voice:presence:${channelId}`, occupants);
      } catch (err: any) {
        socket.emit('error', { code: err.status ?? 500, message: err.message });
      }
    });

    /* ── Presence (manual status change) ────────────────────── */
    socket.on('presence:set', async (status: unknown) => {
      if (!['online', 'away', 'dnd', 'offline'].includes(status as string)) return;
      const s = status as 'online' | 'away' | 'dnd' | 'offline';
      await repo.upsertPresence(user.id, s).catch(() => {});
      io.emit('presence:update', { employee_id: user.id, status: s });
    });

    /* ── Disconnect ──────────────────────────────────────────── */
    socket.on('disconnect', () => runAsTenant(socket.data.tenant, async () => {
      /* Clear heartbeat timer */
      if (heartbeatTimers.has(socket.id)) {
        clearTimeout(heartbeatTimers.get(socket.id)!);
        heartbeatTimers.delete(socket.id);
      }

      /* Leave the voice channel this socket was in, unless another of the
         user's sockets is still in that same channel. */
      const voiceChannelId = socket.data.voiceChannelId as number | undefined;
      if (voiceChannelId != null) {
        try {
          const others = await io.in(`voice:${voiceChannelId}`).fetchSockets();
          const stillThere = others.some(s => s.id !== socket.id && s.data.userId === user.id);
          if (!stillThere) {
            const occupants = await inboxService.leaveVoice(user, voiceChannelId);
            io.emit(`voice:presence:${voiceChannelId}`, occupants);
          }
        } catch { /* best effort */ }
      }

      /* Remove this socket from the user's set */
      const sockets = onlineSockets.get(user.id);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          /* Last tab/device disconnected — mark offline */
          onlineSockets.delete(user.id);
          await repo.upsertPresence(user.id, 'offline').catch(() => {});
          const left = await inboxService.leaveAllVoice(user.id).catch(() => []);
          for (const { channelId, occupants } of left) io.emit(`voice:presence:${channelId}`, occupants);
          io.emit('presence:update', { employee_id: user.id, status: 'offline' });
        }
        /* else: user still has other sockets open — stay online */
      }

      /* Clear typing for all channels */
      typingState.forEach((users, channelId) => {
        if (users.has(user.name)) {
          users.delete(user.name);
          io.to(`channel:${channelId}`).emit('typing:update', { channelId, users: Array.from(users) });
        }
      });
    }));
  }

  return io;
}
