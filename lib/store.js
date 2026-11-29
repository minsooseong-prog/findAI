import {insist} from './game.js';
const memory = new Map();
const cas = "if redis.call('GET',KEYS[1]) == ARGV[1] then redis.call('SET',KEYS[1],ARGV[2],'EX',7200); return 1 end return 0";
async function redis(parts) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  insist(url && token,'서버의 Redis 환경 변수를 설정해 주세요.',503);
  const res = await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(parts),signal:AbortSignal.timeout(4000)});
  if(!res.ok) throw Error('Redis unavailable');
  const body = await res.json();
  if(body.error) throw Error('Redis error');
  return body.result;
}
function local(){return !process.env.VERCEL && process.env.LOCAL_MEMORY === '1'}
export async function create(key,room) {
  const raw = JSON.stringify(room);
  if(local()) { if(memory.has(key)) return false; memory.set(key,raw); return true; }
  return await redis(['SET',key,raw,'EX',7200,'NX']);
}
export async function update(key,fn) {
  for(let i=0;i<8;i++){
    const old = local()?memory.get(key):await redis(['GET',key]);
    insist(old,'방을 찾을 수 없어요. 코드를 확인해 주세요.',404);
    const room = JSON.parse(old);
    const result = fn(room);
    const next = JSON.stringify(result.room);
    if(old === next) return result;
    if(local()){memory.set(key,next);return result;}
    if(await redis(['EVAL',cas,1,key,old,next])) return result;
  }
  insist(false,'방이 잠시 바빠요. 다시 시도해 주세요.',409);
}

