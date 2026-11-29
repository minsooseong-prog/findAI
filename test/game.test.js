import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/game.js';
import {fresh,transition,view} from '../lib/game.js';

test('two players complete a round through the API, including a simulated Gemini response', async t=>{
  process.env.LOCAL_MEMORY='1';
  process.env.GEMINI_API_KEY='test-only';
  let now=100000, calls=0;
  t.mock.method(Date,'now',()=>now);
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.match(url,/generateContent$/);
    assert.match(options.body,/떡볶이/);
    const body = JSON.parse(options.body);
    const ctx = JSON.parse(body.contents[0].parts[0].text);
    assert.equal(ctx.첫발화,calls === 0);
    assert.match(body.systemInstruction.parts[0].text,/해요체 존댓말/);
    assert.match(body.systemInstruction.parts[0].text,/실시간 대화 유형 분석/);
    calls++;
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(calls===1 ? {action:'reply',text:'저는 어묵도 같이 먹어요'} : {action:'skip',text:''})}]}}]});
  });
  const a='a'.repeat(64), b='b'.repeat(64);
  let code;
  async function call(token,action,value){
    const res={setHeader(){},status(s){this.code=s;return this},json(data){return {...data,status:this.code||200}}};
    return handler({method:'POST',body:{token,action,value,code}},res);
  }
  code=(await call(a,'create')).code;
  assert.match(code,/^[0-9A-F]{6}$/);
  assert.equal((await call(b,'join')).count,2);
  assert.equal((await call(b,'start')).status,400);
  const start=await call(a,'start');
  assert.equal(start.phase,'talk');
  const peer=await call(b,'poll');
  const bot=start.candidates.find(n=>n!==start.me && n!==peer.me);
  assert.ok(bot);
  assert.ok(!Object.hasOwn(start,'bot'));
  assert.equal((await call('c'.repeat(64),'poll')).status,403);
  await call(a,'send','나는 떡볶이');
  now+=12000;
  const reads=await Promise.all([call(a,'poll'),call(b,'poll')]);
  assert.equal(calls,1);
  assert.ok(reads.some(s=>s.messages.some(m=>m.author===bot && m.text==='저는 어묵도 같이 먹어요')));
  now+=26000;
  const skipped=await call(a,'poll');
  assert.equal(calls,2);
  assert.equal(skipped.messages.length,2);
  assert.equal(skipped.serviceError,false);
  now=start.deadline;
  assert.equal((await call(a,'poll')).phase,'vote');
  await call(a,'vote',bot);
  assert.equal((await call(a,'vote',bot)).status,400);
  const result=await call(b,'vote',bot);
  assert.equal(result.bot,bot);
  assert.equal(result.tally[bot],2);
  assert.equal(result.caught,true);
  assert.equal((await call(a,'again')).phase,'lobby');
});
test('the vote deadline reveals the result when a player disconnects',()=>{
  const r=fresh('alice');
  transition(r,'bob','join');
  transition(r,'alice','start',null,0);
  transition(r,'alice','poll',null,225000);
  assert.equal(r.phase,'result');
  assert.equal(view(r,'alice').caught,false);
});
