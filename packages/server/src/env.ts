export interface Env {
  GAME_ROOM: DurableObjectNamespace;
  LOBBY: DurableObjectNamespace;
  DB: D1Database;
  APP_URL: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  JWT_SECRET: string;
}

/** Identity carried from the authenticated Worker request into a Durable Object
 *  via internal request headers. */
export interface Identity {
  userId: string;
  nickname: string;
  rating: number;
}
