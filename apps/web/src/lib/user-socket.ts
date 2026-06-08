import { io, type Socket } from 'socket.io-client';
import { API_BASE } from './api';

/**
 * Singleton socket on the /user namespace. Used by NotificationProvider to
 * receive `notification:new` events. Exposed via `getUserSocket()` so other
 * subsystems (e.g. friend pages refreshing on accept) can subscribe without
 * each opening a fresh connection.
 */

let socket: Socket | null = null;

export function getUserSocket(): Socket {
  if (!socket) {
    socket = io(`${API_BASE}/user`, {
      withCredentials: true,
      autoConnect: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
    });
  }
  return socket;
}

export function disconnectUserSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
