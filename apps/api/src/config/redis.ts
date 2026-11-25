import Redis from 'ioredis';

import { env } from './env';

/**
 * BullMQ requires dedicated Redis connections for Queues/Workers.
 * Sharing one ioredis client across Workers blocks BRPOP and leaves jobs stuck in "waiting".
 */
export function createRedisConnection() {
  return new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null
  });
}

/** Shared non-blocking client for lightweight Redis helpers (not for BullMQ workers). */
export const redis = createRedisConnection();

export const socketPubClient = createRedisConnection();
export const socketSubClient = socketPubClient.duplicate();
