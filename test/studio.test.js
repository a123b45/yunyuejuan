const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { spawn, execFileSync } = require("node:child_process");
globalThis.crypto ||= require("node:crypto").webcrypto;
const {detect,importPlan,arrange,refit,mapRegions,choosePdf,savePdf} = require("../public/js/studio");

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
  const docs=path.join(dir,"documents");
  fs.writeFileSync(path.join(docs,doc.id,"analysis.json"),JSON.stringify(doc.pages));
  const key=require("node:crypto").createHash("sha256").update(pdf).digest("hex");
  const pair={source:doc.id,background:doc.id,proof:doc.id};
  fs.writeFileSync(path.join(docs,"pairs.json"),JSON.stringify({["source:"+key]:pair,["card:"+key]:pair}));
  for (const mode of ["source","card"]) {
    const matched=await call("documents?mode="+mode,"POST",pdf);
    assert.equal(matched.proof.id,doc.id);
    assert.equal(!!matched.source,mode==="source");
  }
  const other=await call("documents?mode=source","POST",Buffer.concat([pdf,Buffer.from("\n")]));
  assert.ok(!other.proof);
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
  const ruled=execFileSync(process.env.YYJ_PYTHON||"python",["-I","-c",[
    "import sys,pymupdf as m","d=m.open()",
    "for i in range(2):",
    " p=d.new_page(width=400,height=600)",
    " p.draw_rect((30,40,370,540))",
    " for n in range(10): p.draw_line((45,80+25*n),(355,80+25*n))",
    "sys.stdout.buffer.write(d.tobytes())"
  ].join("\n")]);
  const template=await call("documents","POST",ruled);
  const fill=await call("documents/"+template.id+"/fill","POST",{excluded:[{page:1,x:0,y:0,w:1,h:1}]});
  assert.equal(fill.pages[0].moves.length,1);
  assert.equal(fill.pages[1].moves.length,0);
  const filled=await download({name:"测试",paperSize:"A4",layout:"单栏",background:template.id,
    autoFill:true,fillId:fill.id,questions:[]},"filled");
  assert.equal(filled.length,2);
  const file=path.join(dir,"filled.pdf");
  const last=JSON.parse(execFileSync(process.env.YYJ_PYTHON||"python",["-I","-c",
    "import sys,json,pymupdf as m;d=m.open(sys.argv[1]);print(json.dumps([max(y for y in range(60,535) if p.get_pixmap(clip=m.Rect(199,y,201,y+1),colorspace=m.csGRAY).samples[0]<230) for p in d]))",file]));
  assert.ok(last[0]>500);
  assert.ok(Math.abs(last[1]-305)<=1);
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
    if(process.env.YYJ_TEST_THREE_COLUMNS) {
      const questions=detect(word.pages,true);
      const excluded=questions.filter(q=>q.type==="客观题" || q.qType==="作文").map(q=>q.region);
      const fitted=await call("documents/"+word.id+"/fill","POST",{excluded});
      assert.equal(fitted.pages[0].moves.length,2);
      assert.equal(fitted.pages[1].moves.length,0);
      const spec={...blank,questions,background:word.id,originalSize:true,autoFill:true,fillId:fitted.id};
      mapRegions(questions,arrange({...spec,pages:word.pages}),fitted.pages);
      await download(spec,"word-filled");
    }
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

test("按栏扩展且保留作文区、原题区可逆",()=>{
  const questions=["解答题","解答题","作文","填空题"].map(qType=>({type:"主观题",qType,lines:3}));
  const s={questions,paperSize:"A4",layout:"单栏"};
  arrange(s);
  const essay={...questions[2].region};
  const original=questions[3].region.h;
  s.autoFill=true;arrange(s);
  assert.deepEqual(questions[2].region,essay);
  assert.ok(questions[3].region.h>original);
  const pages=[{fit:{x:0,y:0,w:1,h:1}}],fill=[{moves:[{left:0,right:1,points:[[0,0],[.5,.8],[1,1]]}]}];
  const q=[{type:"主观题",qType:"阅读",region:{page:0,x:.1,w:.2,y:.25,h:.25}}];
  mapRegions(q,pages,fill);
  assert.equal(q[0].region.y,.4);
  mapRegions(q,pages,fill,true);
  assert.equal(q[0].region.y,.25);
  assert.equal(q[0].region.h,.25);
});

test("选择 PDF 保存位置、写入、取消及兼容降级",async t=>{
  global.window={isSecureContext:true};
  t.after(()=>{delete global.window;});
  assert.equal(await choosePdf("试卷.pdf"),null);
  const events=[];
  window.showSaveFilePicker=async opts=>{
    events.push(opts.suggestedName);
    return {createWritable:async()=>({write:async b=>events.push(b.size),close:async()=>events.push("done")})};
  };
  const handle=await choosePdf("试卷.pdf");
  await savePdf(new Blob(["%PDF"]), "试卷.pdf", handle);
  assert.deepEqual(events,["试卷.pdf",4,"done"]);
  window.showSaveFilePicker=async()=>{throw new DOMException("取消","AbortError");};
  await assert.rejects(choosePdf("试卷.pdf"),{name:"AbortError"});
});

test("试卷跨行取分、跨页选项、断句和写作",()=>{
  const pages=[{lines:[["1.题干"],["（4分）"],["2.题干（3分）"],["A.甲"]]},
    {lines:[["B.乙 C.丙 D.丁"],["3.三处断句"],["（3分）"],["甲A乙B丙C丁D戊E己F庚G辛H壬I"],
      ["三、写作（60分）"],["4.根据要求写作。（60分）"]]}];
  const {questions,warnings}=importPlan({pages},"source");
  assert.deepEqual(questions.map(q=>[q.qType,q.score]),[["解答题",4],["单选题",3],["多选题",3],["作文",60]]);
  assert.equal(questions[2].options,"A,B,C,D,E,F,G,H");
  assert.equal(warnings.length,1);
});

test("配套卡按定稿定位，跳过注意事项并累加小题",()=>{
  const proof={pages:[{boxes:[[.01,.3,.3,.6]],lines:[
    ["1.填写姓名",.02,.01],["2.答题说明",.02,.03],["1 [A] [B] [C] [D]",.02,.2,.12,.015],
    ["2. (1)（4分）",.02,.31],["(2)（4分）",.02,.5],["3.（6分）",.02,.64]]}]};
  for(const mode of ["source","card"]) {
    const {card,questions}=importPlan({pages:[],proof,source:mode==="source"?{pages:[{lines:[["1.题干（3分）"]]}]}:null},mode);
    assert.ok(card);
    assert.deepEqual(questions.map(q=>[q.qType,q.score]),[["单选题",3],["解答题",8],["解答题",6]]);
    assert.equal(questions[0].region.y,.2);
    assert.ok(questions.every(q=>q.region));
  }
});
