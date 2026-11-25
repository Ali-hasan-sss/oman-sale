import { Queue } from 'bullmq';

import { createRedisConnection } from './redis';

export const emailQueue = new Queue('emails', { connection: createRedisConnection() });
export const notificationQueue = new Queue('notifications', { connection: createRedisConnection() });
export const imageProcessingQueue = new Queue('image-processing', { connection: createRedisConnection() });
export const storeSubscriptionsQueue = new Queue('store-subscriptions', { connection: createRedisConnection() });
