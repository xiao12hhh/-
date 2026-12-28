const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({channel:'msedge',headless:true});
try{
const p=await b.newPage({viewport:{width:1360,height:840}});
p.on('pageerror',e=>console.error(e.message));
await p.goto('http://127.0.0.1:18748/course/');
await p.waitForSelector('#fleet button',{timeout:9000});
const snapshot=async()=> (await (await p.request.get('http://127.0.0.1:18748/api/robots')).json()).map(r=>[r.id,r.status,r.x,r.z]);
const before=await snapshot();console.log(before);
await p.click('#go',{timeout:4000});await p.waitForTimeout(12500);
const after=await snapshot();console.log(after,await p.innerText('#status'));

await p.click('#pause',{timeout:5000});await p.waitForTimeout(1500);const paused=await snapshot();console.log(paused);
if(!paused.every(r=>r[1]==='待命')||!after.every((r,i)=>r[2]!==before[i][2]||r[3]!==before[i][3]))throw Error('motion test failed');
await p.locator('#fleet button').last().click(); console.log(await p.innerText('#hint'));
console.log((await p.request.get('http://127.0.0.1:18748/')).status());
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

