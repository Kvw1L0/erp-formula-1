import http from 'node:http'
import fs from 'node:fs'
import {randomUUID,randomBytes} from 'node:crypto'
import {defaultCases} from '../server/src/data/defaultCases.js'
const {ADMIN_KEY,DEVICE_KEY,PORT=4080,RACE_DIR='.race-live',REHEARSAL}=process.env
if(!ADMIN_KEY || ADMIN_KEY.length<12) throw Error('Define ADMIN_KEY (12+ caracteres)')
fs.mkdirSync(RACE_DIR,{recursive:true,mode:0o700})
const demo=REHEARSAL==='1', file=RACE_DIR+(demo?'/demo':'/event')
const read=()=>JSON.parse(fs.readFileSync(file,'utf8'))
const pin=()=>randomBytes(5).toString('hex')
function check(ok,msg='Acción no disponible'){if(!ok)throw Error(msg)}
function create({brand='JUNGLE',color='#caff38',names=Array.from({length:10},(_,i)=>'Equipo '+(i+1)),cases=defaultCases,pole=20,drs=10,logo='',film='',prize='Campeones',roles=['Piloto','Ingeniería','Estrategia','Dirección']}={}){
 check(Array.isArray(names)&&names.length>=2&&names.length<=24&&new Set(names).size===names.length&&names.every(n=>typeof n==='string'&&n.trim()),'Revisa los equipos')
 check(/^#[a-f0-9]{6}$/i.test(color)&&[pole,drs].every(x=>Number.isInteger(x)&&x>=0&&x<=100)&&Array.isArray(roles)&&roles.length,'Configuración inválida')
 check(Array.isArray(cases)&&cases.length&&cases.every(c=>Number.isInteger(c.timeLimitSeconds)&&c.timeLimitSeconds>=5&&Array.isArray(c.steps)&&c.steps.length&&c.steps.every(s=>Array.isArray(s.options)&&s.options.length>=2&&s.options.every(o=>Number.isInteger(o.points)&&o.points>=0&&o.points<=100)&&s.options.some(o=>o.points>0))),'Casos inválidos')
 return {id:randomUUID(),brand,color,logo,film,roles,prize,pole,drs,cases,phase:'grid',index:0,round:randomUUID(),teams:names.map((name,i)=>({name,id:i,pin:pin(),points:0,risk:0})),history:[],audit:[],entries:{},pit:{},scene:'grid',cue:0}
}
let g=fs.existsSync(file)?read():create()
function save(){
 fs.writeFileSync(file+'.tmp',JSON.stringify(g),{mode:0o600})
 fs.renameSync(file+'.tmp',file)
}
save()
const seen=new Map()
function ranked(){return [...g.teams].sort((a,b)=>b.points-a.points||a.id-b.id)}
function finish(){
 const order=ranked(), rows=g.teams.map(t=>{
  const e=g.entries[t.id],steps=g.cases[g.index].steps
  const scores=steps.map((s,i)=>s.options[e?.answers[i]]?.points??0)
  const max=steps.reduce((a,s)=>a+Math.max(...s.options.map(o=>o.points)),0)
  const base=Math.round(1000*scores.reduce((a,b)=>a+b,0)/max)
  return {id:t.id,name:t.name,base,ms:e?.ms??null,tyre:e?.tyre||'',before:t.points,risk:t.risk,pit:g.pit[t.id]||0,answers:e?.answers||[],scores}
 })
 const fastest=Math.min(...rows.filter(r=>r.base===1000).map(r=>r.ms))
 for(const r of rows){
  const t=g.teams[r.id],perfect=r.base===1000
  r.boost=perfect&&r.ms===fastest?g.pole:perfect&&g.index>0&&order.findIndex(x=>x.id===r.id)>=Math.floor(order.length*.7)?g.drs:0
  const strategy=r.tyre==='soft'?(perfect&&r.ms<g.cases[g.index].timeLimitSeconds*600?100:-50):r.tyre==='hard'?Math.min(50,r.risk):0
  r.gain=r.ms===null?0:Math.max(0,Math.round(r.base*(1+r.boost/100))+strategy+r.pit-r.risk)
  t.points+=r.gain
  t.risk=r.base<700?50:0
  r.total=t.points
 }
 g.history.push(rows)
 g.held=false;g.phase='result';g.scene='race';g.cue++
}
function tick(){
 if(g.phase==='run'&&Date.now()>=g.end){g.phase='locked';save()}
}
if(process.env.RACE_TEST!=='1')setInterval(tick,200).unref()
function action(b,role,now){
 const {op,id}=b,t=g.teams[id]
 check(b.round===g.round,'Ronda desactualizada')
 if(role==='team'){
  check(g.phase==='run'&&now<g.end,'Fuera de plazo')
  check(t&&t.session===b.key,'Sesión caducada')
  if(op==='tyre'){
   check(!t.tyre&&['soft','medium','hard'].includes(b.tyre))
   t.tyre=b.tyre
  }else{
   check(op==='send'&&t.tyre&&!g.entries[id],'Envío ya registrado o sin estrategia')
   check(Array.isArray(b.answers)&&b.answers.length===g.cases[g.index].steps.length&&b.answers.every((v,i)=>Number.isInteger(v)&&g.cases[g.index].steps[i].options[v]),'Completa las respuestas')
   g.entries[id]={answers:b.answers,tyre:t.tyre,ms:now-g.start,at:now}
  }
  return
 }
 if(op==='pit'){
  check((role==='device'||role==='admin')&&t&&g.phase==='run'&&!g.pit[id])
  g.pit[id]=50
 }else{
  check(role==='admin','Acceso restringido')
  switch(op){
   case 'configure':{
    check(g.phase==='grid'&&!g.index)
    g=create(b.config);break
   }
   case 'new':
    check(b.confirm===g.id)
    fs.copyFileSync(file,file+'.'+g.id)
    g=create({...g,names:g.teams.map(t=>t.name)});break
   case 'release':check(t);delete t.session;break
   case 'go':
    check(g.phase==='grid')
    g.held=false;g.phase='run';g.scene='clock';g.start=now;g.end=now+1000*g.cases[g.index].timeLimitSeconds;break
   case 'pause':check(g.phase==='run');g.phase='pause';g.paused=now;break
   case 'resume':check(g.phase==='pause');g.start+=now-g.paused;g.end+=now-g.paused;g.phase='run';break
   case 'lock':check(['run','pause'].includes(g.phase));g.phase='locked';break
   case 'reveal':check(g.phase==='locked');finish();break
   case 'next':
    check(g.phase==='result'&&g.index+1<g.cases.length)
    g.held=false;g.index++;g.phase=g.scene='grid';g.round=randomUUID();g.entries={};g.pit={}
    for(const team of g.teams)delete team.tyre
    break
   case 'adjust':
    check(g.phase==='result'&&t&&Number.isInteger(b.delta)&&Math.abs(b.delta)<=2000&&b.reason?.trim())
    t.points+=b.delta;g.history.at(-1)[id].total=t.points;break
   case 'scene':
    check(['black','grid','clock','film','hold',...(g.phase==='result'?['race','review','podium']:[])].includes(b.scene))
    if(b.scene==='hold')g.held=!g.held
    else {g.previous=g.scene;g.scene=b.scene;g.held=false}
    g.cue++;break
   case 'back':{
    check(g.previous&&(['grid','clock','black','film'].includes(g.previous)||g.phase==='result'))
    ;[g.scene,g.previous]=[g.previous,g.scene];g.held=false;g.cue++;break
   }
   case 'radio':check(t&&typeof b.message==='string');t.radio={at:now,text:b.message.slice(0,250)};break
   case 'simulate':
    check(demo&&g.phase==='run')
    for(const team of g.teams)g.entries[team.id]??={answers:g.cases[g.index].steps.map(s=>Math.floor(Math.random()*s.options.length)),tyre:'medium',ms:now-g.start,simulated:true}
    break
   default:throw Error('Acción desconocida')
  }
 }
 const {key,config,...event}=b
 g.audit.push({...event,at:now,role})
}
function view(role,id){
 const admin=role==='admin',t=role==='team'?g.teams[id]:null,c=g.cases[g.index]
 const {cases,entries,teams,history,audit,...publicData}=g
 return {...publicData,demo,now:Date.now(),count:cases.length,title:c.title,
 teams:ranked().map(({id,name,points,risk,pin,tyre})=>({id,name,points,risk,sent:!!entries[id],online:Date.now()-seen.get(g.id+':'+id)<6000,...admin&&{pin,tyre}})),
 led:Date.now()-seen.get('led')<6000,
 ...(admin&&{cases,history,audit,ai:!!process.env.RADIO_MODEL}),
 ...(g.phase==='result'&&{rows:history.at(-1),solution:c.steps.map(s=>({title:s.title,...s.options.reduce((a,b)=>a.points>=b.points?a:b)}))}),
 ...(t&&{tyre:t.tyre,radio:t.radio,receipt:entries[id]?.at,...t.tyre&&g.phase==='run'&&{task:{description:c.description,steps:c.steps.map(s=>({title:s.title,description:s.description,options:s.options.map(o=>o.text)}))}}})
 }
}
const html=fs.readFileSync(new URL('./index.html',import.meta.url))
export async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Frame-Options','DENY')
 if(req.method==='GET'&&['/','/participant','/admin','/race-screen','/host'].includes(req.url)){
  res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html)
 }
 if(req.method==='GET'&&/^\/media\/[\w-]+\.(png|jpg|mp4)$/.test(req.url)&&fs.existsSync(RACE_DIR+req.url)){
  res.setHeader('Content-Type',req.url.endsWith('mp4')?'video/mp4':req.url.endsWith('png')?'image/png':'image/jpeg')
  return fs.createReadStream(RACE_DIR+req.url).pipe(res)
 }
 res.setHeader('Content-Type','application/json')
 try{
  check(req.method==='POST'&&req.url==='/api'&&req.headers['content-type']==='application/json')
  let raw='';req.setEncoding('utf8')
  for await(const chunk of req){raw+=chunk;check(raw.length<1000000)}
  const b=JSON.parse(raw),now=Date.now()
  if(b.id!==undefined)check(Number.isInteger(b.id)&&!!g.teams[b.id],'Equipo inválido')
  tick()
  if(b.op==='join'){
   const t=g.teams.find(t=>t.pin===b.pin)
   check(t&&!t.session,'PIN incorrecto o tablet ocupada')
   t.session=randomUUID();save()
   return res.end(JSON.stringify({key:t.session,id:t.id}))
  }
  const role=b.key===ADMIN_KEY?'admin':DEVICE_KEY&&b.key===DEVICE_KEY?'device':Number.isInteger(b.id)&&b.key&&g.teams[b.id]?.session===b.key?'team':'viewer'
  if(b.admin)check(role==='admin','Clave incorrecta')
  if(b.participant)check(role==='team','Sesión caducada')
  if(role==='team')seen.set(g.id+':'+b.id,now)
  if(b.led)seen.set('led',now)
  if(b.op==='suggest'){
   check(role==='admin'&&process.env.RADIO_MODEL,'Configura RADIO_MODEL para generar radio local')
   const team=g.teams[b.id]
   const prompt='Escribe en español una sola frase de radio de carrera de máximo 18 palabras. Sin inventar datos. Posición '+(ranked().indexOf(team)+1)+', puntos '+team.points+', penalización pendiente '+team.risk
   const result=await fetch('http://127.0.0.1:11434/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:process.env.RADIO_MODEL,prompt,stream:false}),signal:AbortSignal.timeout(15000)})
   check(result.ok,'Modelo no disponible')
   return res.end(JSON.stringify({text:(await result.json()).response.slice(0,250)}))
  }
  if(b.op!=='state'){action(b,role,now);save()}
  res.end(JSON.stringify(view(role,b.id)))
 }catch(e){res.statusCode=400;res.end(JSON.stringify({error:e.message}))}
}
if(process.env.RACE_TEST!=='1')http.createServer(handler).listen(PORT,()=>console.log('Race Live · '+PORT))
