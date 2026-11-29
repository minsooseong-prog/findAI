const $ = id=>document.getElementById(id);
const token = sessionStorage.token ||= Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
let state, pending = 0, version = 0, drawn = '';
$('code').value = new URLSearchParams(location.search).get('room') || '';
async function act(action,value) {
  if(action==='poll' && pending) return;
  const seq = ++version;
  pending++;
  try{
    const code = sessionStorage.room || $('code').value.trim().toUpperCase();
    const res = await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,action,value,token})});
    const data = await res.json();
    if(seq!==version) return;
    if(!res.ok){
      if([403,404].includes(res.status) && sessionStorage.room){delete sessionStorage.room;state=null;$('home').hidden=false;$('room').hidden=true;}
      throw Error(data.error);
    }
    sessionStorage.room=data.code;state=data;$('status').textContent='';
    if(action==='send') $('message').value='';
    render();
  }catch(e){if(seq===version) $('status').textContent=e.message;}
  finally{pending--;}
}
function render(){
  const s=state, lobby=s.phase==='lobby', talk=s.phase==='talk', vote=s.phase==='vote', result=s.phase==='result';
  $('home').hidden=true;$('room').hidden=false;
  $('copy').textContent=s.code+' ⧉';$('copy').title='초대 링크 복사';
  $('heading').textContent=lobby?'친구를 기다리고 있어요':result?(s.caught?'AI 검거 성공!':'AI가 살아남았어요'):s.topic;
  $('info').textContent=lobby?'현재 '+s.count+'명 · 코드나 초대 링크를 공유하세요.':result?'AI의 별명은 '+s.bot+'예요. 단독 최다 득표로 AI를 지목하면 승리해요.':vote?(s.voted?'투표 완료':'AI 같은 별명을 골라 주세요')+' · '+s.voteCount+'/'+s.count+'명 투표':'내 별명은 '+s.me+' · 채팅 참가자 '+s.candidates.length+'명';
  $('logs').hidden=lobby;
  const signature=JSON.stringify(s.messages);
  if(drawn!==signature){
    const logs=$('logs'),near=logs.scrollHeight-logs.scrollTop-logs.clientHeight<70;
    logs.replaceChildren(...s.messages.map(m=>{
      const p=document.createElement('p'),n=document.createElement('small'),b=document.createElement('span');
      p.className='msg'+(m.author===s.me?' mine':'');n.textContent=m.author;b.textContent=m.text;p.append(n,b);return p;
    }));
    if(near || s.messages.at(-1)?.author===s.me) logs.scrollTop=logs.scrollHeight;
    drawn=signature;
  }
  const choices=$('choices');
  const key=JSON.stringify([s.phase,s.voted,s.candidates,s.tally]);
  if(choices.dataset.key!==key){
    choices.dataset.key=key;choices.replaceChildren();
    if(vote || result) for(const name of s.candidates){
      const b=document.createElement(result?'span':'button');
      b.textContent=result?name+' '+s.tally[name]+'표':name;b.disabled=s.voted || name===s.me;
      if(vote)b.onclick=()=>act('vote',name);choices.append(b);
    }
  }
  $('compose').hidden=!talk;$('primary').hidden=!(s.host&&(lobby||result)) ;
  $('primary').disabled=lobby && s.count<2;$('primary').textContent=lobby?'게임 시작':'다시 모이기';
  $('service').textContent=talk && s.serviceError?'Gemini 연결이 지연되고 있어요. 자동으로 다시 시도해요.':'';
  clock();
}
function clock(){
  if(!state)return;
  const labels={lobby:'대기실',talk:'대화',vote:'투표',result:'결과'};
  const sec=Math.max(0,Math.ceil((state.deadline-Date.now())/1000));
  $('phase').textContent=labels[state.phase]+(['vote','talk'].includes(state.phase)?' · '+Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'):'');
}
$('create').onclick=()=>act('create');
$('join').onsubmit=e=>{e.preventDefault();act('join')};
$('compose').onsubmit=e=>{e.preventDefault();act('send',$('message').value)};
$('primary').onclick=()=>act(state.phase==='lobby'?'start':'again');
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+'/?room='+state.code);$('status').textContent='초대 링크를 복사했어요.'}catch{$('status').textContent='초대 코드 '+state.code+'를 공유하세요.'}};
if(sessionStorage.room)act('poll');
setInterval(()=>{if(sessionStorage.room)act('poll')},1800);
setInterval(clock,500);

