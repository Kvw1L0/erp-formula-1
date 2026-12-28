import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
test('Race Live: event integrity', {timeout:30000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'race-')),key='temporary-only-test'
 let round
 Object.assign(process.env,{ADMIN_KEY:key,DEVICE_KEY:'pit-test',RACE_DIR:dir,REHEARSAL:'0',RACE_TEST:'1'})
 let {handler}=await import('./server.mjs')
 const api=async(op,data={})=>{
  let response
  await handler({method:'POST',url:'/api',headers:{'content-type':'application/json'},setEncoding(){},async *[Symbol.asyncIterator](){yield JSON.stringify({op,round,...data})}},{setHeader(){},end(v){response=JSON.parse(v)}})
  return response
 }
 const admin=(op,d)=>api(op,{key,...d})
 const initial=await admin('state')
 round=initial.round
 assert.ok((await api('go')).error)
 const cases=initial.cases
 cases[1].timeLimitSeconds=5
 const grid=await admin('configure',{config:{cases,names:initial.teams.map(t=>t.name)}})
 round=grid.round
 const teams=await Promise.all(grid.teams.map(t=>api('join',{pin:t.pin})))
 assert.ok((await api('join',{pin:grid.teams[0].pin})).error)
 assert.equal((await admin('go')).phase,'run')
 assert.ok((await admin('simulate')).error)
 assert.equal((await api('state')).teams[0].pin,undefined)
 assert.equal((await admin('pause')).phase,'pause')
 assert.ok((await api('tyre',{...teams[0],tyre:'medium'})).error)
 await admin('resume')
 await Promise.all(teams.map(t=>api('tyre',{...t,tyre:'medium'})))
 assert.equal((await api('pit',{id:0,key:'pit-test'})).pit[0],50)
 const send=t=>api('send',{...t,answers:cases[0].steps.map(()=>0)})
 const responses=await Promise.all([...teams.slice(0,-1),teams[0]].map(send))
 assert.equal(responses.filter(r=>r.receipt).length,9)
 ;({handler}=await import('./server.mjs?restart'))
 assert.ok((await api('state',teams[0])).receipt)
 await admin('lock')
 const result=await admin('reveal')
 assert.equal(result.rows[9].gain,0)
 assert.equal(result.rows[9].ms,null)
 assert.ok((await admin('reveal')).error)
 const next=await admin('next')
 assert.ok((await admin('go')).error)
 round=next.round
 await admin('go')
 await wait(5200)
 assert.equal((await api('state')).phase,'locked')
 assert.ok((await send(teams[0])).error)
 new Function(readFileSync('live/index.html','utf8').split('<script>')[1].split('</script>')[0])
})