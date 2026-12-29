const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url='http://127.0.0.1:18750/';
async function check(){
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
 const p=await b.newPage({viewport:{width:1280,height:850}});
 p.setDefaultTimeout(5000);p.on('pageerror',console.error);
 await p.goto(url);
 await p.waitForSelector('g[data-id]');
 for(let i=0;i<3;i++)await p.click('#next');
 assert.equal(await p.getAttribute('[data-id="1"]','data-next'),'2');
 assert.equal(await p.getAttribute('[data-id="3"]','data-next'),'2');
 await p.screenshot({path:'lab/frame.png'});
 await p.click('#next');
 assert.equal(await p.innerText('#result'),'12 → 18 → 24 → NULL');
 await p.click('#prev');
 assert.equal(await p.innerText('#result'),'12 → 24 → NULL');
 await p.click('#reset');await p.selectOption('#speed','2');await p.click('#play');
 await p.waitForFunction(()=>document.querySelector('#steps').textContent==='6 / 6');
 const request=async raw=>(await p.request.get(url+'list',{headers:{'X-List':raw}})).text();
 let tests=0;
 for(const input of [[],[7],[4,4,-2],[1,2,3,4,5,6,7,8,9,10]]){
  for(const mode of ['insert','delete']){
   for(let pos=1;pos<=input.length+(mode==='insert'?1:0);pos++){
    const raw=[mode,pos,8,input.join(',')].join(';');
    const result=await request(raw);assert.ok(result.startsWith('['),raw+result);
    const steps=JSON.parse(result),expected=input.slice();
    if(mode==='insert')expected.splice(pos-1,0,8);else expected.splice(pos-1,1);
    assert.ok(new Set(steps.map(x=>x.op)).size>=3);
    for(const [i,f] of steps.entries()){
      assert.equal(f.seq,i+1);
      const d=f.data,nodes=new Map(d.nodes.map(n=>[n.id,n])),seen=new Set(),values=[];
      for(let k=d.head;k;k=nodes.get(k).next){
        assert.ok(!seen.has(k));seen.add(k);values.push(nodes.get(k).value);
      }
      assert.equal(seen.size+(d.detached?1:0),nodes.size);
      if(f.op==='complete')assert.deepEqual(values,expected);
    }
    tests++;
   }
  }
 }
 for(const raw of ['delete;1;0;','insert;4;5;1','insert;1;2;a','delete;0;0;1','insert;1;1000;1']){
   assert.ok(!(await request(raw)).startsWith('['));tests++;
 }
 console.log(tests,'cases passed');
 }finally{await b.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
