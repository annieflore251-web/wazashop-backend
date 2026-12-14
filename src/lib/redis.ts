// src/lib/redis.ts

import { createClient } from "redis";

export const redisClient = createClient({
  url: process.env.REDIS_URL || "redis://localhost:6379",
});

redisClient.on("error", (err) => {
  console.error("Redis Client Error:", err);
});

let connected = false;

export async function ensureRedisConnected() {
  if (!connected) {
    await redisClient.connect();
    connected = true;

    console.log("✅ Redis connected");
  }
}