import { randomInt, randomUUID } from 'node:crypto';

const names = ['달밤', '라임', '자두', '보리', '유자', '후추', '살구', '모카', '두부', '구름', '소다', '호두'];
const topics = ['편의점에서 딱 한 가지만 고른다면?', '갑자기 하루가 비면 뭐 하고 싶어?', '최근에 웃음이 터진 순간은?', '비 오는 날 가장 먹고 싶은 메뉴는?'];
export function insist(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function fresh(token) {
  return { phase:'lobby', host:token, people:{[token]:true}, aliases:{}, messages:[], votes:{}, due:0, deadline:0 };
}
export function transition(room, token, action, value, now = Date.now()) {
  const r = room;
  if (action === 'join' && !Object.hasOwn(r.people,token)) {
    insist(r.phase === 'lobby' && Object.keys(r.people).length < 8,'참가 가능한 대기실이 아니에요.');
    r.people[token] = true;
  }
  insist(Object.hasOwn(r.people,token),'이 방의 참가 세션이 만료됐어요.',403);
  if (r.phase === 'talk' && now >= r.deadline) {
    r.phase = 'vote'; r.deadline += 45000;
  }
  if (r.phase === 'vote' && now >= r.deadline) r.phase = 'result';
  if (action === 'start') {
    insist(token === r.host && r.phase === 'lobby' && Object.keys(r.people).length >= 2,'두 명 이상 모이면 방장이 시작할 수 있어요.');
    const pool = [...names];
    for (const id of [...Object.keys(r.people),'bot']) r.aliases[id] = pool.splice(randomInt(pool.length),1)[0];
    r.topic = topics[randomInt(topics.length)];
    r.phase = 'talk'; r.deadline = now + 180000; r.due = now + randomInt(5000,12000);
  } else if (action === 'send') {
    insist(r.phase === 'talk','대화 시간이 끝났어요.');
    insist(typeof value === 'string' && value.trim() && value.length <= 200,'1~200자로 입력해 주세요.');
    const author = r.aliases[token];
    insist(!r.messages.some(m => m.author === author && now-m.time < 1500),'잠시 후 다시 보내 주세요.',429);
    insist(r.messages.length < 300,'채팅이 가득 찼어요.');
    r.messages.push({author,text:value.trim(),time:now});
  } else if (action === 'vote') {
    insist(r.phase === 'vote' && !r.votes[token] && Object.values(r.aliases).includes(value) && value !== r.aliases[token],'이 참가자에게 투표할 수 없어요.');
    r.votes[token] = value;
    if (Object.keys(r.votes).length === Object.keys(r.people).length) r.phase = 'result';
  } else if (action === 'again') {
    insist(token === r.host && r.phase === 'result','방장이 결과 화면에서 다시 시작할 수 있어요.');
    return {...fresh(token),people:r.people};
  }
  return r;
}
export function view(r,token) {
  const candidates = Object.values(r.aliases).sort();
  const data = {phase:r.phase,host:r.host===token,count:Object.keys(r.people).length,me:r.aliases[token],candidates,topic:r.topic,messages:r.messages,deadline:r.deadline,voted:!!r.votes[token],voteCount:Object.keys(r.votes).length, serviceError:r.serviceError};
  if(r.phase === 'result') {
    data.bot = r.aliases.bot;
    data.tally = Object.fromEntries(candidates.map(n=>[n,Object.values(r.votes).filter(v=>v===n).length]));
    const winners = candidates.filter(n=>data.tally[n]===Math.max(...Object.values(data.tally)));
    data.caught = winners.length === 1 && winners[0] === data.bot;
  }
  return data;
}
export function reserve(r, now) {
  if(r.phase !== 'talk' || r.due > now || r.messages.length >= 300) return;
  r.job = randomUUID(); r.due = now + 25000;
  return r.job;
}

