-- recent 按最近活动时间保留 256 个账号，accounts 记录每个账号的请求编号和状态。
-- deadlines 按请求编号保存到期时间，校验中、失败、冷却分别计时。
local recent, accounts, deadlines = KEYS[1], KEYS[2], KEYS[3]
local user, id, action = redis.sha1hex(ARGV[1]), ARGV[2], ARGV[3]
local limit, window, cooldown, lease = 5, 300000, 60000, 30000
local time = redis.call('TIME')
local now = time[1] * 1000 + math.floor(time[2] / 1000)

local function load(account)
    return cjson.decode(redis.call('HGET', accounts, account) or '{}')
end

local function remove(account, entries)
    for token in pairs(entries) do redis.call('ZREM', deadlines, token) end
    redis.call('HDEL', accounts, account)
    redis.call('ZREM', recent, account)
end

redis.call('ZREMRANGEBYSCORE', deadlines, '-inf', now)
local entries = load(user)
local total, failures = 0, 0
for token, kind in pairs(entries) do
    local expires = redis.call('ZSCORE', deadlines, token)
    if not expires then
        entries[token] = nil
    elseif kind == 'blocked' then
        if action == 'reserve' then return math.ceil((expires - now) / 1000) end
        return 0
    else
        total = total + 1
        if kind == 'failure' then failures = failures + 1 end
    end
end

-- 只有首次进入冷却的那次失败返回 1，重试和重复通知不再产生限流事件。
local limited = 0
if action == 'reserve' then
    if total >= limit then return 1 end
    entries[id] = 'pending'
    redis.call('ZADD', deadlines, now + lease, id)
else
    -- 迟到或重复的完成通知不能扣掉另一个请求的名额。
    if entries[id] ~= 'pending' then return 0 end
    entries[id] = nil
    redis.call('ZREM', deadlines, id)
    if action == 'success' then
        for token, kind in pairs(entries) do
            if kind == 'failure' then
                entries[token] = nil
                redis.call('ZREM', deadlines, token)
            end
        end
    elseif action == 'failure' then
        if failures + 1 >= limit then
            remove(user, entries)
            limited = 1
            entries = { [id] = 'blocked' }
            redis.call('ZADD', deadlines, now + cooldown, id)
        else
            entries[id] = 'failure'
            redis.call('ZADD', deadlines, now + window, id)
        end
    end
end

if not next(entries) then
    remove(user, entries)
    return 0
end

redis.call('HSET', accounts, user, cjson.encode(entries))
-- 相同时间戳下也按先后次序淘汰，避免按账号摘要排序。
local last = redis.call('ZRANGE', recent, -1, -1, 'WITHSCORES')[2] or 0
redis.call('ZADD', recent, last + 1, user)
if redis.call('ZCARD', recent) > 256 then
    local oldest = redis.call('ZRANGE', recent, 0, 0)[1]
    remove(oldest, load(oldest))
end
for _, key in ipairs(KEYS) do redis.call('PEXPIRE', key, window) end
return limited
