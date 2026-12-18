(()=>{
'use strict'
const css=".ac-entry,.ac-pane{--acgold:#ffd477;--acline:#896431;--accream:#f9efd3;--acdim:#c0b9a4;--acfont:var(--font-head,Georgia,serif);font-family:var(--font-body,Georgia,serif);color:var(--accream);box-sizing:border-box}\nbutton.ac-entry{display:flex;align-items:center;justify-content:space-between;width:calc(100% - 24px);margin:11px 12px;padding:8px 14px 8px 6px;min-height:56px;background:linear-gradient(110deg,#513516,#281b14 60%,#342010);border:1px solid #bf9044;box-shadow:inset 0 0 0 3px #21170e;border-radius:9px;cursor:pointer;color:var(--acgold);font:700 16px var(--acfont);letter-spacing:.04em;text-transform:uppercase}\n.ac-entry svg{width:71px;margin-left:-7px}.ac-entry:after{content:\"\";width:9px;height:9px;border:solid currentColor;border-width:2px 2px 0 0;transform:rotate(45deg)}\n.ac-pane{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;background:radial-gradient(ellipse at top,#233655 0,#111b32 38%,#090f20 86%);padding:0 14px 22px;font-size:17px;line-height:1.32;scrollbar-width:thin;container-type:inline-size}\n.ac-pane *{box-sizing:border-box}\n.ac-pane button,.ac-pane select,.ac-pane input{margin:0;min-width:0;border:1px solid #795c36;background:#10192b;border-radius:8px;color:var(--accream);padding:10px;font:inherit;min-height:44px;touch-action:manipulation}\n.ac-pane button{cursor:pointer;font:700 13px var(--acfont);letter-spacing:.035em;color:var(--acgold);background:linear-gradient(#33271b,#1f1912)}\n.ac-pane :disabled{opacity:.52;cursor:default}\n.ac-pane button:focus-visible,.ac-entry:focus-visible{outline:2px solid #ffe098;outline-offset:-3px}\n.ac-pane button:active{filter:brightness(1.24)}\n.ac-pane .ac-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0}\n.ac-pane .ac-link{display:inline-flex;align-items:center;background:none;padding:0 4px;border:0;color:#ebd8a5;font:700 13px var(--acfont)}\n.ac-pane h2,.ac-pane h3,.ac-pane h4,.ac-pane p{margin:0;color:inherit;line-height:1.22;letter-spacing:normal}\n.ac-pane h2{font:700 23px/1.2 var(--acfont);color:var(--acgold);overflow-wrap:anywhere;margin-bottom:4px}\n.ac-pane h3,.ac-pane .ac-label{display:block;font:700 13px/1.32 var(--acfont);letter-spacing:.085em;text-transform:uppercase;color:#ebce90;margin:19px 0 8px}\n.ac-pane .ac-welcome{margin:auto;text-align:center;padding:2px 0 13px}\n.ac-welcome .ac-intro{display:flex;align-items:center;justify-content:center;gap:11px;font:700 14px var(--acfont);color:#f6dda3;letter-spacing:.18em;text-transform:uppercase}\n.ac-intro:before,.ac-intro:after{content:\"\";height:1px;width:16%;background:linear-gradient(90deg,transparent,#d8aa50)}\n.ac-intro:after{transform:scaleX(-1)}\n.ac-welcome .ac-art{display:block;width:100%;height:auto;max-height:26dvh;margin:7px auto}\n.ac-welcome h2{font-size:clamp(24px,8.6cqw,37px);letter-spacing:.025em;text-transform:uppercase;line-height:1.12;color:#ffdb8d;text-shadow:0 2px #925226,0 4px 2px #070815}\n.ac-welcome h2 span{display:block;font-size:.78em;letter-spacing:.15em}\n.ac-welcome p{margin:14px auto;max-width:19em;font-size:clamp(17px,5.25cqw,21px);line-height:1.38;text-wrap:pretty}\n.ac-welcome em{display:block;margin-top:12px;color:#ffe0a1}\n.ac-pane .ac-primary{display:block;width:100%;margin:15px 0 5px;color:#321f14;background:linear-gradient(#ffe399,#e4a442);border:1px solid #ffe1a5;box-shadow:0 3px 0 #74471f;min-height:49px;font-size:15px;text-transform:uppercase}\n.ac-pane .ac-card{padding:13px;border:1px solid #876333;border-radius:10px;background:linear-gradient(130deg,#1b2a43,#101829);margin:9px 0}\n.ac-pane .ac-card>strong{font:700 17px var(--acfont);color:var(--accream);overflow-wrap:anywhere}\n.ac-pane .ac-sub,.ac-pane small{font:400 15px/1.35 var(--font-body);color:var(--acdim);display:block;margin-top:4px;overflow-wrap:anywhere}\n.ac-pane .ac-row{display:flex;align-items:center;gap:8px;justify-content:space-between;overflow-wrap:anywhere}\n.ac-pane .ac-row>*{min-width:0}\n.ac-pane .ac-row button{flex-shrink:0}\n.ac-pane .ac-cell{padding:10px 0;border-bottom:1px solid #d2ac643d}\n.ac-pane .ac-tag{font:700 12px var(--acfont);color:#90dfc2;letter-spacing:.05em;text-transform:uppercase}\n.ac-pane .ac-seg{display:flex;gap:4px;padding:3px;border-radius:10px;border:1px solid #756043;background:#0b1223;margin:8px 0}\n.ac-pane .ac-seg button{flex:1;border:1px solid transparent;background:transparent;color:#c4c1b5;font-size:clamp(11px,3.4cqw,14px);padding:6px 2px}\n.ac-pane .ac-seg button[aria-pressed=true]{background:linear-gradient(#4c371e,#302015);color:var(--acgold);border-color:#c29648}\n.ac-pane input,.ac-pane select{display:block;width:100%;padding:9px 10px;background:#0a1222;border-color:#766248}\n.ac-pane .ac-pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n.ac-pane .ac-error{color:#ffab8c;margin-top:10px}\n.ac-pane table{width:100%;border-collapse:collapse;font-size:15px}\n.ac-pane td,.ac-pane th{padding:8px 4px;border-bottom:1px solid #ddd2a42d;text-align:right;color:inherit}\n.ac-pane th{font:700 12px var(--acfont);color:var(--acgold)}\n.ac-pane td:nth-child(2),.ac-pane th:nth-child(2){text-align:left;overflow-wrap:anywhere;max-width:31cqw}\n.ac-pane button.ac-token{margin:4px 5px 0 0;min-height:38px}\n.ac-pane .ac-check{display:flex;align-items:center;gap:8px;font-size:16px;min-height:40px}\n.ac-pane .ac-check input{width:18px;min-height:18px;accent-color:#d3a451}\n.ac-pane [hidden]{display:none!important}\n@media(max-height:700px){.ac-welcome p{margin:9px auto}.ac-welcome .ac-art{max-height:21dvh}.ac-pane .ac-welcome h2{font-size:26px}.ac-pane .ac-primary{margin-top:9px}}\n.ac-pane .ac-seg[aria-label=tab] button:nth-child(2){flex:1.58}\n.ac-pane .ac-seg[aria-label=tab] button{font-size:clamp(10px,3.15cqw,13px);letter-spacing:0}\n@container (width < 314px){.ac-pane .ac-seg[aria-label=tab]{display:grid;grid-template-columns:1fr 1fr}.ac-pane .ac-seg[aria-label=tab] button{font-size:12px}}\n.ac-pane .ac-seg[aria-label=format] button{font-size:clamp(10px,3.22cqw,14px)}\n.ac-pane .ac-cell:last-child{border:0;padding-bottom:0}\n.ac-pane .ac-tag{letter-spacing:.055em}\n.ac-pane .ac-tag+h2{margin-top:6px}\n.ac-pane .ac-card>strong{display:block;margin-top:6px}\n",art="<svg viewBox=\"0 0 360 204\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\" class=\"ac-art\">\n<defs>\n <linearGradient id=\"cup-brass\"><stop stop-color=\"#703719\"/><stop offset=\".13\" stop-color=\"#d18931\"/><stop offset=\".28\" stop-color=\"#fff2ac\"/><stop offset=\".43\" stop-color=\"#e5aa45\"/><stop offset=\".72\" stop-color=\"#a55920\"/><stop offset=\".93\" stop-color=\"#ffd36f\"/><stop offset=\"1\" stop-color=\"#ffefad\"/></linearGradient>\n <linearGradient id=\"cup-flag\" x2=\"0\" y2=\"1\"><stop stop-color=\"#bd4b38\"/><stop offset=\"1\" stop-color=\"#511c24\"/></linearGradient>\n <linearGradient id=\"cup-blue\" x2=\"0\" y2=\"1\"><stop stop-color=\"#508890\"/><stop offset=\"1\" stop-color=\"#123241\"/></linearGradient>\n <radialGradient id=\"cup-halo\"><stop stop-color=\"#ffda79\" stop-opacity=\".34\"/><stop offset=\"1\" stop-color=\"#ffbc66\" stop-opacity=\"0\"/></radialGradient>\n <path id=\"cup-star\" d=\"M0 -9 2 -2 8 0 2 2 0 9 -2 2 -8 0 -2 -2Z\"/>\n <g id=\"cup-laurel\" fill=\"#c5984b\" stroke=\"#422722\" stroke-width=\".5\">\n <path d=\"M141 182Q60 170 65 83\" fill=\"none\" stroke=\"#e3ac50\" stroke-width=\"2\"/>\n <path d=\"M66 115Q45 104 48 83Q65 96 66 115M65 97Q56 79 72 65Q73 85 65 97M67 118Q67 96 83 87Q84 107 67 118M73 137Q50 132 44 111Q64 116 73 137M75 142Q68 119 84 108Q90 126 75 142M90 157Q67 158 54 139Q77 139 90 157M92 157Q78 142 92 127Q100 142 92 157M112 173Q92 179 75 164Q93 159 112 173M113 172Q96 162 103 145Q118 155 113 172M139 182Q117 195 101 181Q121 175 139 182\"/>\n </g>\n <g id=\"cup-handle\"><path d=\"M136 71Q112 51 105 66C95 96 133 102 150 121\" stroke=\"#643218\" stroke-width=\"12\" fill=\"none\"/><path d=\"M136 70Q112 50 105 65C95 95 133 101 150 120\" stroke=\"url(#cup-brass)\" stroke-width=\"8\" fill=\"none\"/><path d=\"M130 63Q109 50 105 65Q98 88 133 105\" fill=\"none\" stroke=\"#fff0ac\" stroke-width=\"1.7\"/></g>\n</defs>\n<ellipse cx=\"180\" cy=\"100\" rx=\"148\" ry=\"102\" fill=\"url(#cup-halo)\"/>\n<g fill=\"#f8c35a\" opacity=\".068\"><path d=\"M180 129 96 0H131Z M180 129 161 0H178Z M180 129 205 0H238Z M180 129 292 0H330Z M180 129 36 0H4Z\"/></g>\n<g stroke=\"#c19550\" stroke-width=\"1.3\"><path d=\"M81 43 150 22V144L114 125 81 149Z\" fill=\"url(#cup-flag)\"/><path d=\"M279 43 210 22V144L246 125 279 149Z\" fill=\"url(#cup-blue)\"/>\n<path d=\"M86 42V139L114 118 145 134V28M274 42V139L246 118 215 134V28\" fill=\"none\"/>\n<path d=\"M65 46 155 19 M295 46 205 19\" stroke-width=\"4\"/><circle cx=\"66\" cy=\"46\" r=\"4\" fill=\"#f4cd77\"/><circle cx=\"294\" cy=\"46\" r=\"4\" fill=\"#f4cd77\"/></g>\n<use href=\"#cup-laurel\"/><use href=\"#cup-laurel\" transform=\"translate(360) scale(-1 1)\"/>\n<g fill=\"#ffe6a1\"><use href=\"#cup-star\" x=\"180\" y=\"16\"/><use href=\"#cup-star\" transform=\"translate(164 22) scale(.54)\"/><use href=\"#cup-star\" transform=\"translate(196 22) scale(.54)\"/><use href=\"#cup-star\" transform=\"translate(33 68) scale(.6)\"/><use href=\"#cup-star\" transform=\"translate(316 117) scale(.65)\"/><circle cx=\"99\" cy=\"18\" r=\"1.3\"/><circle cx=\"253\" cy=\"15\" r=\"1.2\"/><circle cx=\"312\" cy=\"54\" r=\"1.8\"/><circle cx=\"24\" cy=\"127\" r=\"1\"/></g>\n<ellipse cx=\"180\" cy=\"188\" rx=\"74\" ry=\"7\" fill=\"#05091b\" opacity=\".65\"/>\n<use href=\"#cup-handle\"/><use href=\"#cup-handle\" transform=\"translate(360) scale(-1 1)\"/>\n<g fill=\"url(#cup-brass)\" stroke=\"#623514\" stroke-width=\"1.5\">\n<path d=\"M170 122H190L187 145Q187 153 205 158H155Q173 153 173 145Z\"/>\n<rect x=\"165\" y=\"133\" width=\"30\" height=\"9\" rx=\"4\"/>\n<path d=\"M127 48H233Q233 120 187 131H173Q127 120 127 48Z\"/>\n<path d=\"M125 46Q180 35 235 46V55Q180 64 125 55Z\"/>\n<ellipse cx=\"180\" cy=\"46\" rx=\"55\" ry=\"6\" fill=\"#824321\" stroke=\"#ffdd87\" stroke-width=\"2\"/>\n<path d=\"M151 157H209L213 164H147Z\"/><path d=\"M145 164H215L221 184H139Z\" fill=\"#341e21\"/><rect x=\"152\" y=\"168\" width=\"56\" height=\"12\" rx=\"2\"/><rect x=\"135\" y=\"182\" width=\"90\" height=\"6\" rx=\"2\"/></g>\n<path d=\"M137 65Q140 103 163 116\" fill=\"none\" stroke=\"#fff5be\" stroke-width=\"3\" opacity=\".74\"/>\n<circle cx=\"180\" cy=\"89\" r=\"25\" fill=\"#7f421c\" stroke=\"#ffdf8a\" stroke-width=\"2\"/><circle cx=\"180\" cy=\"89\" r=\"21.5\" fill=\"#281d28\" stroke=\"#d89745\"/>\n<path d=\"M166 95H194V99H166ZM166 92 163 79 172 86 180 76 188 86 197 79 194 92Z\" fill=\"#ffda78\"/><path d=\"M176 174 180 170 184 174 180 178Z\" fill=\"#693827\"/>\n<use href=\"#cup-star\" transform=\"translate(143 49) scale(1.35)\" fill=\"#fffbdf\"/>\n</svg>\n"
const games={chess:'Chess',checkers:'Checkers',connect4:'Connect Four',hangman:'Hangman',words:'Words with Generals'}
const formats={groups:'Group + Final',elimination:'Elimination',roundrobin:'Round Robin'}
const states={open:'Open for entry',running:'Under way',final:'Finals',complete:'Complete',cancelled:'Cancelled'}
const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const btn=(a,title,cl='',off=false)=>'<button type="button" data-cup="'+esc(a)+'" class="'+cl+'" '+(off?'disabled':'')+'>'+esc(title)+'</button>'
const nav=(back='exit',text='Arcade')=>'<div class="ac-top">'+btn(back,'‹  '+text,'ac-link')+(back==='exit'?btn('intro','Welcome','ac-link'):btn('refresh','Refresh','ac-link'))+'</div>'
const row=(l,r='')=>'<div class="ac-row ac-cell"><div>'+l+'</div>'+r+'</div>'
const sub=t=>'<small>'+esc(t)+'</small>'
const title=t=>'<h2>'+esc(t)+'</h2>'
const label=t=>'<h3>'+esc(t)+'</h3>'
const select=(key,l,items,val)=>'<label><span class="ac-label">'+l+'</span><select data-key="'+key+'">'+Object.entries(items).map(([v,t])=>'<option value="'+v+'" '+(String(val)===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'
const seg=(key,items,val)=>'<div class="ac-seg" role="group" aria-label="'+key+'">'+Object.entries(items).map(([k,v])=>btn(key+':'+k,v).replace('<button ','<button aria-pressed="'+(k===val)+'" ')).join('')+'</div>'
const check=(k,t,v)=>'<label class="ac-check"><input type="checkbox" data-key="'+k+'" '+(v?'checked':'')+'>'+t+'</label>'
const current=()=>{try{return window.WBW_SB?.getUser?.()?.id}catch{return null}}
window.WBW_ARCADE_CUPS=(root,picker,entry)=>{
 const me=current(),pane=document.createElement('section')
 pane.className='ac-pane';pane.setAttribute('aria-label','Arcade tournaments');pane.tabIndex=-1
 const style=document.createElement('style');style.textContent=css
 root.append(style,pane);picker.hidden=true
 const seen='wbw_arcade_cups_v1.'+me
 let closed=false,seq=0,search=0,timer,busy=false,tab='players',view='home',item=null,draft,users=new Map(),directory=[],list=[],sel='all'
 const live=()=>!closed&&pane.isConnected&&current()===me
 function close(){
  if(closed)return
  closed=true;seq++;search++;clearTimeout(timer);pane.remove();style.remove();picker.hidden=false
  if(entry.isConnected)entry.focus({preventScroll:true})
 }
 function render(html,keep=false){
   if(!live()){close();return}
   const y=keep?pane.scrollTop:0
   pane.innerHTML=html+'<div role="status" class="ac-error"></div>';pane.scrollTop=y
   if(!keep)pane.focus({preventScroll:true})
 }
 const error=t=>{if(live())pane.querySelector('.ac-error').textContent=t}
 function welcome(){
  view='intro'
  render('<div class="ac-top">'+btn('exit','‹  Arcade','ac-link')+'</div><div class="ac-welcome"><div class="ac-intro">Introducing…</div>'+art+'<h2><span>Arcade</span>Tournaments</h2><p>You guys asked for it and the team here at WBW delivered. You can now play your favorite multiplayer arcade games in a structured tournament style. <em>Battle on soldiers!</em></p>'+btn('home','View tournaments','ac-primary')+'</div>')
 }
 async function rpc(a,id=null,data={}){
  if(!me||!live())throw Error('sign_in')
  return window.WBW_SB.rpc('arcade_tournaments',{p_action:a,p_id:id,p_data:data})
 }
 async function load(a='list',id=null,data={}){
  if(busy)return
  if(!me){render(nav()+title('Tournament Mode')+sub('Sign in to play online.'));return}
  const token=++seq;busy=true;pane.setAttribute('aria-busy','true')
  if(!pane.children.length)render(nav()+title('Tournament Mode')+btn('refresh','Refresh','ac-link'))
  try{
   const r=await rpc(a,id,data)
   if(token!==seq)return
   if(!live()){close();return}
   if(r.events){list=r.events;home()}
   else {item=r;detail(a==='view'&&view==='detail')}
  }catch(e){
   if(!live()||seq!==token)return
   const msg=String(e?.message||'')
   error(/cup_limit/.test(msg)?'Tournament limit reached.':/cup_field/.test(msg)?'Check the players and tournament settings.':/cup_block/.test(msg)?'These players cannot be paired.':/cup_full/.test(msg)?'This event is full.':/cup_state/.test(msg)?'The event has changed. Refresh to see the latest.':'Couldn’t load tournaments. Try again.')
  }finally{if(token===seq){busy=false;pane.removeAttribute('aria-busy')}}
 }
 function home(){
  view='home';item=null
  const section=(heading,rows,empty)=>label(heading)+(rows.length?rows.map(t=>'<div class="ac-card"><div class="ac-row"><span class="ac-tag">'+games[t.kind]+'</span>'+sub(t.mine==='invited'?'Invited':states[t.status])+'</div><strong>'+esc(t.name)+'</strong><div class="ac-row">'+sub(formats[t.format]+' · '+t.count+' of '+t.capacity)+btn('view:'+t.id,t.mine==='invited'?'Respond':'Open')+'</div></div>').join(''):sub(empty))
  const filtered=list.filter(t=>sel==='all'||sel===t.kind)
  render(nav()+title('Tournament Mode')+btn('new','Create tournament','ac-primary')+select('sel','Game',{all:'All games',...games},sel)+section('Your tournaments',filtered.filter(t=>['in','invited'].includes(t.mine)&&t.status!=='complete'),'No tournaments yet.')+section('Open tournaments',filtered.filter(t=>!['in','invited'].includes(t.mine)&&t.entry==='open'&&t.status==='open'),'No open tournaments right now.')+section('Hall of Champions',filtered.filter(t=>t.champion&&t.status==='complete').map(t=>({...t,name:t.champion+' · '+t.name})),'No champions yet.')+btn('refresh','Refresh','ac-link'))
 }
 function create(){
  view='create';users.clear()
  draft={name:'',kind:sel==='all'?'chess':sel,format:'groups',entry:'invite',capacity:8,hours:24,release:'all',rare:true,clock:false,leave:false,free:false}
  form()
 }
 function form(keep=false){
  const d=draft,group=d.format==='groups',elim=d.format==='elimination'
  render('<div class="ac-top">'+btn('home','‹  Tournaments','ac-link')+'</div>'+title('Create tournament')+
   '<label><span class="ac-label">Tournament name</span><input data-key="name" maxlength="60" autocomplete="off" value="'+esc(d.name)+'"></label>'+
   select('kind','Game',games,d.kind)+
   (d.kind==='words'?check('rare','Rare Word Challenge',d.rare)+(d.rare?check('clock','10-second timer',d.clock)+check('leave','Lose game if you leave during a quiz',d.leave):''):d.kind==='checkers'?check('free','Optional jumps',d.free):'')+
   label('Format')+seg('format',formats,d.format)+sub(elim?'Winners advance until one remains.':group?'Play your group. Qualifiers enter the knockout bracket.':'Everyone plays everyone once.')+
   label('Entry')+seg('entry',{invite:'Invite only',open:'Public'},d.entry)+
   (d.entry==='invite'?sub('You start with 4 to 16 players.'):sub('Starts when full.'))+
   '<div class="ac-pair">'+select('hours','Turn clock',{1:'1 hour',12:'12 hours',24:'24 hours',48:'48 hours',72:'72 hours'},d.hours)+(d.entry==='open'?select('capacity','Max players',{4:4,6:6,8:8,12:12,16:16},d.capacity):'')+'</div>'+
   (elim?'':label('Round schedule')+seg('release',{one:'One at a time',all:'All at once'},d.release))+
   '<label><span class="ac-label">Invite players</span><input data-key="find" autocomplete="off" placeholder="Search by username"></label><div data-users></div><div data-found></div>'+btn('create','Create tournament','ac-primary'),keep)
  picked()
 }
 function picked(){pane.querySelector('[data-users]').innerHTML=Array.from(users,([id,v])=>btn('remove:'+id,v+' ×','ac-token')).join('')}
 function find(q){
  clearTimeout(timer);const n=++search,target=pane.querySelector('[data-found]');target.textContent=''
  if(q.length<2)return
  timer=setTimeout(async()=>{
    try{
      const rows=await window.WBW_SB.rpc('search_profiles',{p_query:q,p_limit:8})
      if(n!==search||!live()||!target.isConnected)return
      directory=rows.filter(x=>x.id!==me&&!users.has(x.id))
      target.innerHTML=directory.map(x=>row(esc(x.display_name||x.username),btn('pick:'+x.id,'Invite'))).join('')||sub('No players found.')
    }catch{if(n===search&&target.isConnected)target.textContent='Search unavailable.'}
  },220)
 }
 function detail(keep=false){
  view='detail'
  const t=item,P=t.players,G=t.matches,n=id=>P.find(p=>p.id===id)?.name||'General'
  const waiting=t.status==='open',entered=t.mine==='in',host=t.host===me
  const play=g=>g.status==='live'&&g.game&&[g.a,g.b].includes(me)?btn('play:'+g.game,'Play'):''
  const mine=G.filter(g=>play(g))
  let html=nav('home','Tournaments')+'<div class="ac-tag">'+games[t.kind]+' · '+states[t.status]+'</div>'+title(t.name)+sub(formats[t.format]+' · '+t.hours+'h turns · '+t.count+(waiting?' of '+t.capacity:'')+' players')+sub('Host · '+n(t.host))+
   (t.kind==='checkers'?sub(t.free?'Jumps optional':'Jumps forced'):t.kind==='words'?sub(t.rules?'Rare Word Challenge'+(t.rules&2?' · 10 seconds':'')+(t.rules&4?' · Leaving forfeits':''):'Rare Word Challenge off'):'')
  if(t.status==='open'&&t.format==='groups')html+=sub('Group standings seed a knockout final.')
  if(t.champion)html+='<div class="ac-card"><span class="ac-tag">Champion</span>'+title(t.champion)+'</div>'
  if(waiting){
   if(host)html+=(t.entry==='invite'?btn('start','Start tournament','ac-primary',t.count<4):sub('Starts when full.'))+btn('cancel','Cancel tournament','ac-link')
   else html+=entered?btn('withdraw','Withdraw','ac-link'):btn('join',t.mine==='invited'?'Accept':'Join','ac-primary')+(t.mine==='invited'?btn('decline','Decline','ac-link'):'')
  }
  if(mine.length)html+='<div class="ac-card"><span class="ac-tag">Your games</span>'+mine.map(g=>row('vs. '+esc(n(g.a===me?g.b:g.a)),play(g))).join('')+'</div>'
  html+=seg('tab',{players:'Players',leader:'Leaderboard',games:'Games',rounds:'Rounds'},tab)
  if(tab==='players')html+=P.map(p=>row(esc(p.name)+(me===p.id?' · You':''),sub(p.state==='invited'?'Invited':p.id===t.host?'Host':p.pod?'Group '+p.pod:'Entered'))).join('')
  else if(tab==='leader')html='<div>'+html+'</div><table><thead><tr><th>#</th><th>Player</th><th>W</th><th>D</th><th>L</th><th>Pts</th></tr></thead><tbody>'+P.filter(p=>p.state==='in').map((p,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(p.name)+'</td><td>'+p.w+'</td><td>'+p.d+'</td><td>'+p.l+'</td><td>'+Number(p.w+p.d/2).toLocaleString('en-US')+'</td></tr>').join('')+'</tbody></table>'+sub(t.format==='elimination'?'Draws go to a replay with sides reversed.':'Draws earn half a point. Ties use wins by opponents beaten, then head-to-head and seed.')
  else{
   let last=''
   for(const g of G){
    const group=(g.stage==='knockout'?'Knockout':g.pod?'Group '+g.pod:'')+' · Round '+g.r
    if(tab==='rounds'&&last!==group)html+=label(group.replace(/^ · /,''));last=group
    html+=row(esc(n(g.a))+(g.b?' vs. '+esc(n(g.b)):'')+sub(g.status==='bye'?'Bye':g.status==='done'?g.winner?n(g.winner)+' won':'Draw':g.status==='live'?'In progress':g.status==='replay'?'Draw · Replay':'Waiting'),play(g))
   }
   if(!G.length)html+=sub('Pairings appear at the start.')
  }
  render(html,keep)
 }
 pane.oninput=e=>{
  const k=e.target.dataset.key
  if(!live()){close();return}
  if(!k)return
  if(k==='sel'){sel=e.target.value;home();return}
  if(k==='find'){find(e.target.value.trim());return}
  draft[k]=e.target.type==='checkbox'?e.target.checked:e.target.value
  if(k==='kind'||k==='rare')form(true)
 }
 pane.onclick=async e=>{
  const b=e.target.closest('[data-cup]');if(!b||b.disabled)return
  const [a,id]=b.dataset.cup.split(':')
  if(!live()||a==='exit'){close();return}
  if(busy)return
  if(a==='intro')return welcome()
  if(a==='home'||a==='refresh'){try{localStorage.setItem(seen,'1')}catch{};return a==='refresh'&&item?load('view',item.id):load()}
  if(a==='new')return create()
  if(a==='view'){tab='players';return load('view',id)}
  if(a==='tab'){tab=id;return detail(true)}
  if(a==='play'){if(!window.WBW_ARCADE_ALERTS?.open)return error('Arcade is still loading. Try again.');close();window.WBW_ARCADE_ALERTS.open(id);return}
  if(['format','entry','release'].includes(a)){draft[a]=id;return form(true)}
  if(a==='pick'){
    const x=directory.find(v=>v.id===id);if(!x)return
    users.set(id,x.display_name||x.username);picked();pane.querySelector('[data-key=find]').value='';find('');return
  }
  if(a==='remove'){users.delete(id);return picked()}
  if(a==='create'){
    if(users.size>15)return error('Invite up to 15 players.')
    if(!draft.name.trim()){pane.querySelector('[data-key=name]').focus();return error('Enter a tournament name.')}
    if(draft.entry==='invite'&&users.size<3)return error('Invite at least three other players.')
    tab='players'
    return load('create',null,{...draft,invite:[...users.keys()]})
  }
  if(a==='cancel'||a==='withdraw'){
    b.dataset.cup='confirm-'+a;b.textContent='Confirm '+(a==='cancel'?'cancellation':'withdrawal');return
  }
  if(['join','start','decline','confirm-cancel','confirm-withdraw'].includes(a))return load(a.replace('confirm-',''),item.id)
 }
 pane.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}}
 let first=true;try{first=!localStorage.getItem(seen)}catch{}
 if(first)welcome();else load()
 return close
}
})()
