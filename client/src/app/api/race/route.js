import {randomUUID,randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto'
import {defaultCases} from './cases'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const root=(process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL||'https://granpremiof1veltis-default-rtdb.firebaseio.com').replace(/\/$/,'')+'/jungle_live_v2/'+(process.env.VERCEL_ENV==='preview'?'preview':'production')
const key=()=>Buffer.from(process.env.RACE_STATE_SECRET||'','hex')
function seal(room,value){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv)
 c.setAAD(Buffer.from(room))
 return Buffer.concat([iv,c.update(JSON.stringify(value)),c.final(),c.getAuthTag()]).toString('base64')
}
function open(room,string){
 const data=Buffer.from(string,'base64'),c=createDecipheriv('aes-256-gcm',key(),data.subarray(0,12))
 c.setAAD(Buffer.from(room));c.setAuthTag(data.subarray(-16))
 return JSON.parse(Buffer.concat([c.update(data.subarray(12,-16)),c.final()]).toString())
}
const db=(path,init={})=>fetch(root+'/'+path+'.json',{cache:'no-store',signal:AbortSignal.timeout(6000),...init})
const write=(path,value,tag)=>db(path,{method:'PUT',headers:{'Content-Type':'application/json',...tag&&{'if-match':tag}},body:JSON.stringify(value)})
const pin=()=>randomBytes(5).toString('hex')
function check(ok,msg='Acción no disponible'){if(!ok)throw Error(msg)}
function create({brand='JUNGLE',color='#caff38',names=Array.from({length:10},(_,i)=>'Equipo '+(i+1)),cases=defaultCases,pole=20,drs=10,logo='',film='',prize='Campeones',roles=['Piloto','Ingeniería','Estrategia','Dirección']}={}){
 check(Array.isArray(names)&&names.length>=2&&names.length<=24&&new Set(names).size===names.length&&names.every(n=>typeof n==='string'&&n.trim()),'Revisa los equipos')
 check(/^#[a-f0-9]{6}$/i.test(color)&&[pole,drs].every(x=>Number.isInteger(x)&&x>=0&&x<=100)&&Array.isArray(roles)&&roles.length,'Configuración inválida')
 check(Array.isArray(cases)&&cases.length&&cases.every(c=>Number.isInteger(c.timeLimitSeconds)&&c.timeLimitSeconds>=5&&Array.isArray(c.steps)&&c.steps.length&&c.steps.every(s=>Array.isArray(s.options)&&s.options.length>=2&&s.options.every(o=>Number.isInteger(o.points)&&o.points>=0&&o.points<=100)&&s.options.some(o=>o.points>0))),'Casos inválidos')
 return {id:randomUUID(),brand,color,logo,film,roles,prize,pole,drs,cases,phase:'grid',index:0,round:randomUUID(),teams:names.map((name,i)=>({name,id:i,pin:pin(),points:0,risk:0})),history:[],audit:[],entries:{},pit:{},scene:'grid',cue:0}
}

function engine(snapshot,demo,seen){
 let g=snapshot,archive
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
    archive=g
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
 const {op:command,id:teamId,reason,delta,scene}=b;const event={op:command,id:teamId,reason,delta,scene}
 g.audit.push({...event,at:now,role})
}
function view(role,id){
 const admin=role==='admin',t=role==='team'?g.teams[id]:null,c=g.cases[g.index]
 const {cases,entries,teams,history,audit,...publicData}=g
 return {...publicData,demo,now:Date.now(),count:cases.length,title:c.title,
 teams:ranked().map(({id,name,points,risk,pin,tyre})=>({id,name,points,risk,sent:!!entries[id],online:Date.now()-seen[id]<12000,...admin&&{pin,tyre}})),
 led:Date.now()-seen.led<12000,
 ...(admin&&{cases,history,audit,ai:false}),
 ...(g.phase==='result'&&{rows:history.at(-1),solution:c.steps.map(s=>({title:s.title,...s.options.reduce((a,b)=>a.points>=b.points?a:b)}))}),
 ...(t&&{tyre:t.tyre,radio:t.radio,receipt:entries[id]?.at,...t.tyre&&g.phase==='run'&&{task:{description:c.description,steps:c.steps.map(s=>({title:s.title,description:s.description,options:s.options.map(o=>o.text)}))}}})
 }
}

 return {action,view,get state(){return g},get archive(){return archive}}
}

const reply=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
export async function GET(){
 try{
 const r=await db('health',{headers:{'X-Firebase-ETag':'true'}})
 return reply({service:'Race Live',ready:key().length===32&&r.ok&&!!r.headers.get('etag'),database:r.status})
 }catch{return reply({ready:false},503)}
}
export async function POST(req){
 try{
 check(req.headers.get('content-type')==='application/json')
 const str=await req.text();check(str.length<300000)
 const b=JSON.parse(str),now=Date.now()
 check(key().length===32,'Servicio sin configurar')
 if(b.op==='create'){
  const room=randomBytes(6).toString('hex'),admin=randomUUID(),game=create({film:'/videos/video-1-start.mp4'})
  const result=await write(room+'/game',seal(room,{admin,demo:b.demo===true,game}),'null_etag')
  check(result.ok,'No se pudo crear la sala en Firebase')
  return reply({room,key:admin})
 }
 const room=b.room
 check(typeof room==='string'&&/^[a-f0-9]{12}$/.test(room),'Revisa el código de sala')
 for(let attempt=0;attempt<8;attempt++){
  const r=await db(room+'/game',{headers:{'X-Firebase-ETag':'true'}})
  check(r.ok&&r.headers.get('etag'),'Firebase no disponible')
  const data=await r.json();check(data,'Sala no encontrada')
  const state=open(room,data),g=state.game
  if(b.id!==undefined)check(Number.isInteger(b.id)&&!!g.teams[b.id],'Equipo inválido')
  const role=b.key===state.admin?'admin':process.env.DEVICE_KEY&&b.key===process.env.DEVICE_KEY?'device':b.key&&Number.isInteger(b.id)&&g.teams[b.id].session===b.key?'team':'viewer'
  if(b.admin)check(role==='admin','Clave incorrecta')
  if(b.participant)check(role==='team','Sesión caducada')
  const seen=role==='admin'?(await db(room+'/presence/'+g.id).then(x=>x.json()))||{}:{}
  const e=engine(g,state.demo,seen)
  let changed=false,joined
  if(g.phase==='run'&&now>=g.end){g.phase='locked';changed=true}
  if(b.op==='join'){
   const t=g.teams.find(x=>x.pin===b.pin)
   check(t&&!t.session,'PIN incorrecto o tablet ocupada')
   t.session=randomUUID();joined={key:t.session,id:t.id};changed=true
  }else if(b.op!=='state'){
   if(!(role==='team'&&b.op==='send'&&b.round===g.round&&g.entries[b.id])){
    e.action(b,role,now);changed=true
   }
  }
  if(changed){
   if(e.archive)check((await write(room+'/archives/'+e.archive.id,seal(room,e.archive))).ok,'Error de archivo')
   const result=await write(room+'/game',seal(room,{...state,game:e.state}),r.headers.get('etag'))
   if(result.status===412){await new Promise(resolve=>setTimeout(resolve,20+Math.random()*120));continue}
   check(result.ok,'Sin confirmación de Firebase')
  }
  if(joined)return reply(joined)
  if(b.beat&&(role==='team'||b.led))await write(room+'/presence/'+g.id+'/'+(role==='team'?b.id:'led'),now).catch(()=>{})
  return reply(e.view(role,b.id))
 }
 return reply({error:'Sala ocupada. Reintenta.'},409)
 }catch(err){return reply({error:err.message.slice(0,120)},400)}
}
