import {randomBytes,randomInt} from 'node:crypto';
import {readFileSync} from 'node:fs';
import snsProfile from '../lib/sns-profile.json' with {type:'json'};
import {fresh,insist,transition,view,reserve} from '../lib/game.js';
import {create,update} from '../lib/store.js';

const behavior = readFileSync(new URL('../lib/behavior_ko.txt',import.meta.url),'utf8');

async function reply(r) {
  const context = {별명:r.aliases.bot, 주제:r.topic, 첫발화:!r.messages.some(m=>m.author===r.aliases.bot),
    채팅:r.messages.slice(-16).map(({author,text})=>({author,text}))};
  const previous = r.messages.at(-1);
  if (previous && previous.author !== r.aliases.bot) {
    context.답장길이참고 = {중앙값:snsProfile.median, 상위사분위수:snsProfile.upperQuartile};
  }
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
    method:'POST',signal:AbortSignal.timeout(9000),
    headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},
    body:JSON.stringify({
      systemInstruction:{parts:[{text:behavior}]},
      generationConfig:{
        responseMimeType:'application/json',
        responseSchema:{type:'OBJECT',properties:{
          action:{type:'STRING',enum:['reply','skip']},text:{type:'STRING'}
        },required:['action','text']}
      },
      contents:[{parts:[{text:JSON.stringify(context)}]}]
    })
  });
  if(!response.ok) throw Error('Gemini unavailable');
  const parts = (await response.json()).candidates?.[0]?.content?.parts || [];
  const decision = JSON.parse(parts.filter(p=>!p.thought).map(p=>p.text || '').join(''));
  if(decision?.action === 'skip' && decision.text === '') return null;
  if(decision?.action !== 'reply' || typeof decision.text !== 'string') throw Error('Invalid reply');
  const line = decision.text.trim();
  if(!line || Array.from(line).length > 90) throw Error('Invalid message length');
  return line;
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  try {
    insist(req.method === 'POST','POST 요청이 필요해요.',405);
    const {action,code,token,value} = req.body || {};
    insist(['create','join','poll','send','start','vote','again'].includes(action),'잘못된 요청이에요.');
    insist(typeof token === 'string' && /^[a-f0-9]{64}$/.test(token),'참가 정보가 올바르지 않아요.');
    if(action === 'create'){
      const r = fresh(token);
      for(let i=0;i<5;i++){
        const id = randomBytes(3).toString('hex').toUpperCase();
        if(await create('hidden-talk:'+id,r)) return res.json({code:id,...view(r,token)});
      }
      insist(false,'방 생성에 실패했어요.',503);
    }
    insist(typeof code==='string' && /^[A-F0-9]{6}$/.test(code),'방 코드는 여섯 자리예요.');
    if(action === 'start') insist(process.env.GEMINI_API_KEY,'서버에 Gemini API 키를 설정해 주세요.',503);
    const key = 'hidden-talk:'+code;
    let {room,job} = await update(key,r=>{
      const room = transition(r,token,action,value);
      return {room,job:action === 'poll' && reserve(room,Date.now())};
    });
    if(job){
      let line;
      try {line = await reply(room);} catch {}
      ;({room} = await update(key,r=>{
        transition(r,token,'poll');
        if(r.phase==='talk' && r.job===job){
          if(line && r.messages.length<300) r.messages.push({author:r.aliases.bot,text:line,time:Date.now()});
          r.serviceError = line === undefined;
          r.due = Date.now() + (r.serviceError ? 30000 : randomInt(14000,26000));
          delete r.job;
        }
        return {room:r};
      }));
    }
    return res.json({code,...view(room,token)});
  }catch(e){return res.status(e.status || 503).json({error:e.status?e.message:'서버 연결에 실패했어요. 잠시 후 다시 시도해 주세요.'});}
}

