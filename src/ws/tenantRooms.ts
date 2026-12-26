import type { Server } from 'socket.io';
import { MULTI_TENANT } from '../config/tenancy';
import { currentTenant } from '../config/tenantDb';

// Rooms are named after employee and channel ids, which repeat between companies.
const EVERYONE = 'everyone';

/** The current company's own version of a room. */
export const roomName = (room: string) => (MULTI_TENANT ? `${currentTenant().slug}/${room}` : room);

/** The rooms every socket joins as soon as it connects. */
export const initialRooms = () => (MULTI_TENANT ? [roomName(EVERYONE)] : []);

export type TenantIo = Pick<Server, 'to' | 'in' | 'emit'>;

/** The parts of the Socket.IO server the app uses, limited to the current company. */
export function tenantIo(io: Server): TenantIo {
  if (!MULTI_TENANT) return io;
  return {
    to: (room: string) => io.to(roomName(room)),
    in: (room: string) => io.in(roomName(room)),
    emit: (event: string, ...args: any[]) => io.to(roomName(EVERYONE)).emit(event, ...args),
  } as TenantIo;
}
