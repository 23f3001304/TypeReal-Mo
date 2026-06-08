import type { Server as HttpServer } from 'node:http';
import { Server, type Namespace } from 'socket.io';
import { webOrigin } from '../env.js';
import { lucia } from '../lib/auth.js';
import { parseCookies } from './matches/auth.js';

/**
 * Personal user namespace. Each authed connection joins a room named
 * `user:<userId>`, which lets server code push notifications and event
 * payloads to that user across all of their open tabs.
 */

let userNsp: Namespace | null = null;
let sharedIo: Server | null = null;

export function setupUserRealtime(server: HttpServer, io?: Server) {
  // The match namespace already owns the Socket.io server. If it's been
  // created and passed in, reuse it; otherwise spin up a fresh one bound
  // to the same HTTP server.
  const ioServer = io ?? new Server(server, {
    cors: { origin: webOrigin, credentials: true },
  });
  sharedIo = ioServer;

  const nsp = ioServer.of('/user');

  nsp.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie ?? '');
      const sessionId = cookies[lucia.sessionCookieName];
      if (!sessionId) return next(new Error('Sign in required'));

      const { user, session } = await lucia.validateSession(sessionId);
      if (!session || !user) return next(new Error('Sign in required'));

      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('Sign in required'));
    }
  });

  nsp.on('connection', (socket) => {
    const userId = socket.data.user.id as string;
    socket.join(userRoom(userId));

    socket.on('disconnect', () => {
      // Socket.io cleans the room membership automatically.
    });
  });

  userNsp = nsp;
  return nsp;
}

export function userRoom(userId: string) {
  return `user:${userId}`;
}

/**
 * Push an event to every socket the user has open on the /user namespace.
 * No-op when the namespace hasn't been set up yet (e.g. during a test boot).
 */
export function emitToUser(userId: string, event: string, payload: unknown) {
  if (!userNsp) return;
  userNsp.to(userRoom(userId)).emit(event, payload);
}

export function getUserIo() {
  return sharedIo;
}
