const { getRedis } = require("../config/redis");

const CACHE_TTL = 60 * 5; 
const keys = {
  tasksByAssignee: (orgId, assigneeId) =>
    `tasks:org:${orgId}:assignee:${assigneeId}`,
  tasksByOrg: (orgId) =>
    `tasks:org:${orgId}:all`,
};

const getCache = async (key) => {
  try {
    const redis = getRedis();
    const data  = await redis.get(key);
    return data ? JSON.parse(data) : null;
  } catch {
    return null; 
  }
};

const setCache = async (key, value, ttl = CACHE_TTL) => {
  try {
    const redis = getRedis();
    await redis.setex(key, ttl, JSON.stringify(value));
  } catch {
    
  }
};

const invalidateTaskCache = async (orgId, assigneeId) => {
  try {
    const redis = getRedis();
    const toDelete = [keys.tasksByOrg(orgId)];
    if (assigneeId) toDelete.push(keys.tasksByAssignee(orgId, assigneeId));
    if (toDelete.length) await redis.del(...toDelete);
  } catch {
    
  }
};

module.exports = { keys, getCache, setCache, invalidateTaskCache };
