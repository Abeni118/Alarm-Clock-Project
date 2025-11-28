// Wrap in DOMContentLoaded to ensure elements exist
document.addEventListener('DOMContentLoaded', ()=>{
  // Utilities
  const $ = sel=>document.querySelector(sel);
  const $all = sel=>Array.from(document.querySelectorAll(sel));

  // Time display
  const timeEl = $('#time'), dateEl = $('#date'), tzEl = $('#tz'), offsetEl = $('#offset');
  function pad(n, d=2){return String(n).padStart(d,'0')}
  function updateClock(){
    const now = new Date();
    timeEl.textContent = pad(now.getHours())+':'+pad(now.getMinutes())+':'+pad(now.getSeconds());
    dateEl.textContent = now.toLocaleDateString(undefined,{weekday:'long',year:'numeric',month:'long',day:'numeric'});
    tzEl.textContent = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
    offsetEl.textContent = 'UTC' + ( -now.getTimezoneOffset()/60 >= 0 ? '+'+(-now.getTimezoneOffset()/60) : (-now.getTimezoneOffset()/60) );
  }
  setInterval(updateClock, 250); updateClock();

  // World clock
  const worldCity = $('#world-city'), worldTime = $('#world-time');
  function updateWorld(){
    try{
      const tz = worldCity.value;
      const now = new Date();
      worldTime.textContent = now.toLocaleTimeString('en-US',{timeZone:tz});
    }catch(e){worldTime.textContent='—'}
  }
  worldCity.addEventListener('change', updateWorld);
  setInterval(updateWorld,1000); updateWorld();

  // Alarm storage and logic
  let alarms = JSON.parse(localStorage.getItem('alarms_v1')||'[]');
  const alarmsList = $('#alarms-list'), alarmsCompact = $('#alarms-compact');
  const snoozeInput = $('#snooze-min');

  function saveAlarms(){ localStorage.setItem('alarms_v1', JSON.stringify(alarms)); renderAlarms(); }

  function renderAlarms(){
    alarmsList.innerHTML=''; alarmsCompact.innerHTML='';
    alarms.forEach((a,idx)=>{
      const div = document.createElement('div'); div.className='alarm-item';
      const meta = document.createElement('div'); meta.className='alarm-meta';
      meta.innerHTML = `<div><div class="alarm-time">${a.time}</div><div class="alarm-label">${a.label||''} ${a.repeat!=='once'?' • '+a.repeat:''}</div></div>`;
      const actions = document.createElement('div');
      const sw = document.createElement('div'); sw.className = 'switch '+(a.enabled?'on':''); sw.tabIndex=0; sw.setAttribute('role','switch');
      const knob = document.createElement('div'); knob.className='knob'; sw.appendChild(knob);
      sw.addEventListener('click',()=>{a.enabled=!a.enabled;saveAlarms();});
      const del = document.createElement('button'); del.className='ghost'; del.textContent='Delete'; del.addEventListener('click',()=>{alarms.splice(idx,1); saveAlarms();});
      actions.appendChild(sw); actions.appendChild(del);
      div.appendChild(meta); div.appendChild(actions);
      alarmsList.appendChild(div);

      // compact view
      const c = div.cloneNode(true); alarmsCompact.appendChild(c);
    });
  }
  renderAlarms();

  // add alarm UI
  $('#add-alarm').addEventListener('click', ()=>{
    const t = $('#alarm-time').value; if(!t) return alert('Pick a time');
    const label = $('#alarm-label').value; const repeat = $('#alarm-repeat').value;
    alarms.push({time:t,label,labelLower:label.toLowerCase(),enabled:true,repeat:repeat}); saveAlarms(); $('#alarm-label').value='';
  });

  // alarm checker
  let alarmAudioBuffer = null; let audioCtx=null; let volControl = $('#vol');
  async function initAudio(){ if(audioCtx) return; audioCtx = new (window.AudioContext||window.webkitAudioContext)(); }

  function playTone(){
    if(!audioCtx) initAudio();
    const o = audioCtx.createOscillator(); const g = audioCtx.createGain(); o.type='sine'; o.frequency.value=880; g.gain.value=volControl.value;
    o.connect(g); g.connect(audioCtx.destination); o.start();
    o.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime+1.2);
    setTimeout(()=>{o.stop()},4000);
  }

  // allow uploaded sound
  $('#sound-file').addEventListener('change', async(e)=>{
    const f = e.target.files[0]; if(!f) return; await initAudio(); const arr = await f.arrayBuffer(); audioCtx.decodeAudioData(arr, buf=>{alarmAudioBuffer=buf});
  });

  async function playAlarmSound(){ await initAudio(); if(alarmAudioBuffer){ const s = audioCtx.createBufferSource(); s.buffer = alarmAudioBuffer; const g = audioCtx.createGain(); g.gain.value = volControl.value; s.connect(g); g.connect(audioCtx.destination); s.loop=false; s.start(); } else { playTone(); } }

  function checkAlarms(){
    const now = new Date(); const cur = pad(now.getHours())+':'+pad(now.getMinutes());
    alarms.forEach((a,idx)=>{
      if(!a.enabled) return;
      if(a.time===cur){
        // trigger
        if(a.lastTriggered===cur) return; a.lastTriggered=cur;
        playAlarmSound();
        showAlarmModal(a, idx);
        if(a.repeat==='once'){ a.enabled=false; saveAlarms(); }
      }
    });
  }
  setInterval(checkAlarms, 1000);

  function showAlarmModal(a, idx){
    const div = document.createElement('div');
    div.style.position='fixed';div.style.inset='0';div.style.display='flex';div.style.alignItems='center';div.style.justifyContent='center';div.style.background='rgba(2,6,23,0.6)';div.style.zIndex=9999;
    const card = document.createElement('div'); card.style.padding='22px';card.style.borderRadius='12px';card.style.background='linear-gradient(180deg,#071025,#08112a)';card.style.minWidth='320px';
    card.innerHTML = `<h2 style="margin:0 0 8px 0">⏰ ${a.label||'Alarm'}</h2><div style="margin-bottom:12px">Time: ${a.time}</div>`;
    const snoozeBtn = document.createElement('button'); snoozeBtn.textContent='Snooze'; snoozeBtn.addEventListener('click', ()=>{const m = Number(snoozeInput.value||5); const dt = new Date(); dt.setMinutes(dt.getMinutes()+m); const hh = pad(dt.getHours())+':'+pad(dt.getMinutes()); alarms.push({time:hh,label: a.label+' (snooze)',enabled:true,repeat:'once'}); saveAlarms(); document.body.removeChild(div);});
    const stopBtn = document.createElement('button'); stopBtn.className='ghost'; stopBtn.textContent='Stop'; stopBtn.addEventListener('click', ()=>{document.body.removeChild(div)});
    card.appendChild(snoozeBtn); card.appendChild(stopBtn); div.appendChild(card); document.body.appendChild(div);
    if(navigator.vibrate) navigator.vibrate([200,100,200]);
  }

  // Tabs
  $all('.tab').forEach(t=>t.addEventListener('click', ()=>{ $all('.tab').forEach(x=>x.classList.remove('active')); t.classList.add('active'); const key = t.dataset.tab; $all('[data-panel]').forEach(p=>p.style.display = p.dataset.panel===key ? '' : 'none'); }));

  // Quick timer
  let quickTimerId=null; let quickEnd=null; $('#quick-start').addEventListener('click', ()=>{
    const m = Number($('#quick-min').value||5); if(m<=0) return; quickEnd = Date.now()+m*60000; if(quickTimerId) clearInterval(quickTimerId);
    quickTimerId = setInterval(()=>{
      const left = Math.max(0, quickEnd-Date.now()); if(left<=0){ clearInterval(quickTimerId); $('#quick-remaining').textContent='Finished'; playAlarmSound(); } else { const mm=Math.floor(left/60000); const ss=Math.floor((left%60000)/1000); $('#quick-remaining').textContent=mm+'m '+ss+'s'; } },300);
  });

  // Stopwatch
  let swStart=0, swElapsed=0, swTimer=null; const swTime = $('#sw-time'), lapsEl = $('#laps');
  function updateSw(){ const t = Date.now() - swStart + swElapsed; const ms = t%1000; const s = Math.floor(t/1000)%60; const m = Math.floor(t/60000)%60; const h = Math.floor(t/3600000); swTime.textContent = pad(h)+':'+pad(m)+':'+pad(s)+'.'+String(ms).padStart(3,'0'); }
  $('#sw-start').addEventListener('click', ()=>{
    if(!swTimer){ swStart = Date.now(); swTimer = setInterval(updateSw, 37); $('#sw-start').textContent='Pause'; } else { clearInterval(swTimer); swTimer=null; swElapsed += Date.now()-swStart; $('#sw-start').textContent='Start'; }
  });
  $('#sw-reset').addEventListener('click', ()=>{ clearInterval(swTimer); swTimer=null; swStart=0; swElapsed=0; swTime.textContent='00:00:00.000'; $('#sw-start').textContent='Start'; lapsEl.innerHTML=''; });
  $('#sw-lap').addEventListener('click', ()=>{
    const t = swTimer ? (Date.now()-swStart+swElapsed) : swElapsed; const ms = t%1000; const s = Math.floor(t/1000)%60; const m = Math.floor(t/60000)%60; const h = Math.floor(t/3600000); const txt = pad(h)+':'+pad(m)+':'+pad(s)+'.'+String(ms).padStart(3,'0'); const l = document.createElement('div'); l.className='lap'; l.innerHTML = `<div>Lap</div><div>${txt}</div>`; lapsEl.prepend(l);
  });

  // Timer
  let timerId=null, timerEnd=null; $('#timer-start').addEventListener('click', ()=>{
    const m = Number($('#timer-min').value||0); if(m<=0) return alert('Enter minutes'); timerEnd = Date.now()+m*60000; if(timerId) clearInterval(timerId);
    timerId = setInterval(()=>{const left = Math.max(0, timerEnd-Date.now()); if(left<=0){ clearInterval(timerId); $('#timer-remaining').textContent='Finished'; playAlarmSound(); } else { const mm=Math.floor(left/60000); const ss=Math.floor((left%60000)/1000); $('#timer-remaining').textContent=mm+'m '+ss+'s'; } },300);
  });
  $('#timer-stop').addEventListener('click', ()=>{ if(timerId) clearInterval(timerId); timerId=null; $('#timer-remaining').textContent='Stopped'; });
  $('#timer-reset').addEventListener('click', ()=>{ if(timerId) clearInterval(timerId); timerId=null; $('#timer-remaining').textContent='Not running'; });

  // Theme
  $('#theme-toggle').addEventListener('click', ()=>{ document.body.classList.toggle('light'); if(document.body.classList.contains('light')){ document.body.style.background='linear-gradient(120deg,#f8fafc,#eef2ff)'; document.documentElement.style.setProperty('--accent','#0ea5a4'); document.documentElement.style.setProperty('--muted','#475569'); } else { document.body.style.background='radial-gradient(1200px 500px at 10% 10%, rgba(110,231,183,0.08), transparent), linear-gradient(120deg,#071026 0%, #061025 50%, #051225 100%)'; document.documentElement.style.setProperty('--accent','#6ee7b7'); document.documentElement.style.setProperty('--muted','#94a3b8'); } });

  // preserve settings
  if(localStorage.getItem('settings_v1')){
    try{ const s=JSON.parse(localStorage.getItem('settings_v1')); $('#snooze-min').value = s.snooze||5; $('#vol').value = s.vol||0.8; $('#max-alarms').value = s.max||5; }catch(e){}
  }
  window.addEventListener('beforeunload', ()=>{ localStorage.setItem('settings_v1', JSON.stringify({snooze:$('#snooze-min').value, vol:$('#vol').value, max:$('#max-alarms').value})); });

  // Accessibility: keyboard toggle for switches
  document.addEventListener('keydown', (e)=>{ if(e.key==='s'){ document.querySelectorAll('.switch')[0]?.click(); } });

  // initial check for missed alarms at load
  setTimeout(()=>{ checkAlarms(); },2000);
});
