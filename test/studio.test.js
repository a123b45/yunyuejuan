const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { spawn, execFileSync } = require("node:child_process");
globalThis.crypto ||= require("node:crypto").webcrypto;
const {detect,arrange,refit} = require("../public/js/studio");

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
  async function download(s,name) {
    const response=await fetch(base+"sheet-pdf",{method:"POST",headers:{cookie,"Content-Type":"application/json"},body:JSON.stringify(s)});
    assert.equal(response.status,200,response.ok?"":await response.text());
    const file=path.join(dir,name+".pdf");
    fs.writeFileSync(file,Buffer.from(await response.arrayBuffer()));
    const inspect=execFileSync(process.env.YYJ_PYTHON||"python",["-I","-c",
      "import sys,json,pymupdf as m;d=m.open(sys.argv[1]);print(json.dumps([[round(p.rect.width*25.4/72),round(p.rect.height*25.4/72),p.get_text()]for p in d]))",file]);
    if(process.env.YYJ_TEST_OUTPUT) fs.copyFileSync(file,path.join(process.env.YYJ_TEST_OUTPUT,name+".pdf"));
    return JSON.parse(inspect);
  }
  const q=detect(doc.pages,true)[0];
  assert.ok(q.region && q.region.w>.5);
  const sheet=(await call("sheets"))[0];
  const obj={...q,id:"q_test",no:2,type:"客观题",qType:"多选题",answer:"AC",score:3};
  const route="sheets/"+sheet.id;
  const body={background:doc.id,questions:[q,obj,{...obj,id:"q_unkeyed",no:3,answer:""}]};
  const blank={name:"数学试卷",paperSize:"A4",layout:"两栏",questions:[q,obj]};
  const output=await download(blank,"blank");
  assert.deepEqual(output[0].slice(0,2),[210,297]);
  assert.match(output[0][2],/数学试卷/);
  assert.ok(!output[0][2].includes("AC"));
  const resized=await download({...blank,...body,paperSize:"8开",originalSize:false,landscape:true},"fit");
  assert.deepEqual(resized[0].slice(0,2),[390,270]);
  assert.deepEqual((await download({...blank,...body},"native"))[0].slice(0,2),[210,297]);
  await call("documents","POST",Buffer.from("bad"),false);
  await call(route,"PUT",{...body,questions:[q,q]},false);
  await call(route,"PUT",{...body,questions:[{...q,region:{...q.region,page:2}}]},false);
  const saved=await call(route,"PUT",{...blank,...body,saveDraft:true,questions:[{...obj,answer:"",region:null}]});
  const restored=(await call("sheets"))[0];
  assert.equal(restored.draft.pages.length,1);
  assert.equal(restored.draft.questions[0].answer,"");
  assert.equal(restored.revision,undefined);
  body.draftVersion=saved.draftVersion;
  assert.equal((await call(route,"PUT",body)).questions[2].answer,"");
  await call(route,"PUT",body,false);
  assert.equal((await call("sheets"))[0].pages.length,1);
  const image=base+"documents/"+doc.id+"/0";
  assert.equal((await fetch(image)).status,401);
  assert.equal((await fetch(image,{headers:{cookie}})).headers.get("content-type"),"image/png");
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
  if (process.env.YYJ_TEST_DOCX) {
    const res=await fetch(base+"documents",{method:"POST",headers:{cookie,"Content-Type":"application/octet-stream"},body:fs.readFileSync(process.env.YYJ_TEST_DOCX)});
    const result=await res.json();
    assert.equal(result.ok,true,result.message);
    const word=result.data;
    const fields=await (await fetch(base+"documents/"+word.id+"/fields",{headers:{cookie}})).json();
    const edit=await call("documents/"+word.id+"/revise","POST",{edits:{[fields[0].key]:"测试答题卡"}});
    const changed=await (await fetch(base+"documents/"+edit.id+"/fields",{headers:{cookie}})).json();
    assert.equal(changed[0].text,"测试答题卡");
    const revised=await download({...blank,questions:[],background:edit.id},"word-revised");
    assert.equal(revised.length,edit.pages.length);
    assert.match(revised[0][2],/测试答题卡/);
    const original=await download({...blank,questions:[],background:word.id},"word");
    const calibrated=await download({...blank,questions:[],background:edit.id,proof:word.id},"calibrated");
    assert.deepEqual(calibrated,original);
    console.log(word.pages[0].engine,fields.length,original.map(p=>p.slice(0,2)));
  }
});

test("纸张改变分页，导入卡换纸再还原保持题区",()=>{
  const questions=Array.from({length:14},()=>({type:"主观题",lines:6}));
  assert.ok(arrange({questions,paperSize:"A4"}).length>arrange({questions,paperSize:"A3"}).length);
  const sheet={background:"example",pages:[{mm:"420mm 297mm"}],paperSize:"A4"};
  const before=arrange(sheet),after=arrange({...sheet,originalSize:false});
  const list=[{region:{x:.3,y:.4,w:.3,h:.5,page:0}}];
  refit(list,before,after);
  assert.ok(list[0].region.h<.3);
  refit(list,after,before);
  assert.ok(Math.abs(list[0].region.h-.5)<1e-8);
});

test("同一栏多题按题号拆分，识别作答横线和试卷选项",()=>{
  const pages=[{columns:3,lines:[["8．（4 分）",.38,.1],["9．（6 分）",.38,.3],
    ["1 [A] [B] [C] [D]",.1,.2,.08,.012]],
    boxes:[[.36,.06,.28,.8]],rules:[[.4,.15,.22],[.4,.2,.22],[.4,.37,.22]]}];
  const [choice,a,b]=detect(pages,true);
  assert.equal(choice.answer,"");
  assert.equal(a.lines,2);
  assert.equal(b.lines,1);
  assert.ok(a.region.y+a.region.h<=b.region.y+.00001);
  assert.equal(detect(pages,false).find(q=>q.no===1).options,"A,B,C,D");
});
