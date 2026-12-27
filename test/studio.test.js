const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { spawn, execFileSync } = require("node:child_process");
globalThis.crypto ||= require("node:crypto").webcrypto;
const {detect,arrange} = require("../public/js/studio");

test("试卷题型、分值、自动分页",()=>{
  const questions=detect([{lines:[["一、单选题（每题3分）"],["1. 题干"],["二、多选题"],["2、（4分）"],["三、填空题"],["第3题（5分）"]]}],false);
  assert.deepEqual(questions.map(q=>[q.qType,q.score]),[["单选题",3],["多选题",4],["填空题",5]]);
  const rows=Array.from({length:50},()=>({...questions[2]}));
  assert.ok(arrange({questions:rows,layout:"两栏",paperSize:"A4"}).length>1);
  assert.ok(rows.every(({region:r})=>r.y+r.h<1 && r.x+r.w<1));
});

test("PDF 导入、保存、绑定、按题评分、锁定及错页校验",async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"yyj-"));
  const port=32000+Math.floor(Math.random()*12000);
  const child=spawn(process.execPath,["server.js"],{env:{...process.env,PORT:String(port),YYJ_DATA:dir},stdio:["ignore","pipe","inherit"]});
  t.after(async()=>{
    if(child.exitCode===null) {child.kill();await once(child,"exit");}
    fs.rmSync(dir,{recursive:true,force:true});
  });
  await once(child.stdout,"data");
  const base="http://127.0.0.1:"+port+"/api/";
  let cookie="";
  async function call(route,method="GET",body,ok=true) {
    const pdf=Buffer.isBuffer(body);
    const response=await fetch(base+route,{method,headers:{cookie,"Content-Type":pdf?"application/pdf":"application/json"},body:pdf?body:JSON.stringify(body)});
    if(response.headers.has("set-cookie")) cookie=response.headers.get("set-cookie").split(";")[0];
    const result=await response.json();
    assert.equal(result.ok,ok,route+" "+result.message);
    return result.data ?? result;
  }
  await call("login","POST",{username:"admin",password:"123456"});
  await call("documents","POST",Buffer.from("bad"),false);
  const pdf=execFileSync(process.env.YYJ_PYTHON||"python",["-I","-c",[
    "import sys,pymupdf","doc=pymupdf.open()","p=doc.new_page()","p.draw_rect((40,80,490,200))",
    "p.insert_text((50,110),'1. (5分)',fontname='china-s')","sys.stdout.buffer.write(doc.tobytes())"
  ].join("\n")]);
  const doc=await call("documents","POST",pdf);
  const q=detect(doc.pages,true)[0];
  assert.ok(q.region && q.region.w>.5);
  const sheet=(await call("sheets"))[0];
  const obj={...q,id:"q_test",no:2,type:"客观题",qType:"多选题",answer:"AC",score:3};
  const route="sheets/"+sheet.id;
  const body={background:doc.id,questions:[q,obj]};
  await call(route,"PUT",{...body,questions:[q,q]},false);
  await call(route,"PUT",{...body,questions:[{...q,region:{...q.region,page:2}}]},false);
  await call(route,"PUT",body);
  await call(route,"PUT",body,false);
  assert.equal((await call("sheets"))[0].pages.length,1);
  const image=base+"documents/"+doc.id+"/0";
  assert.equal((await fetch(image)).status,401);
  assert.equal((await fetch(image,{headers:{cookie}})).headers.get("content-type"),"image/jpeg");
  const paper=(await call("papers"))[0];
  const scan=doc.id;
  const result=await call("papers/"+paper.id+"/objective","PUT",{scan,revision:1,answers:{q_test:"c,a"}});
  assert.equal(result.objectiveScore,3);
  await call(route,"PUT",{...body,revision:1},false);
  const params=new URLSearchParams({examId:sheet.examId,subjectId:sheet.subjectId,questionId:q.id});
  assert.equal((await call("marking/next?"+params)).scan,scan);
  const grade={paperId:paper.id,questionId:q.id,score:4,scan};
  await call("marking/score","POST",{...grade,score:10},false);
  assert.equal((await call("marking/score","POST",grade)).totalScore,7);
  assert.ok((await call("marking/next?"+params)).done);
});
