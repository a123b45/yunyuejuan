const fs = require("node:fs");
const path = require("node:path");
const { randomUUID, createHash } = require("node:crypto");
const { execFile } = require("node:child_process");
const express = require("express");
const { arrange, sizes } = require("../public/js/studio");
const designerPdf = require("./designer_pdf");
const root = path.resolve(process.env.YYJ_DATA || path.join(__dirname, "../data"), "documents");

function pages(id) {
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(root, id, "pages.json"), "utf8"));
  } catch { return null; }
}

// Only answer-card import may reuse a registered pair. Paper import always parses the uploaded exam.
// Importing a card must never disclose the exam itself.
function pairedDocument(data, mode) {
  const index = path.join(root,"pairs.json");
  if (mode !== "card" || !fs.existsSync(index)) return;
  const key = mode + ":" + createHash("sha256").update(data).digest("hex");
  const pair = JSON.parse(fs.readFileSync(index,"utf8"))[key];
  if (!pair) return;
  function load(id) {
    if (!pages(id)) throw Error("missing template");
    return {id,pages:JSON.parse(fs.readFileSync(path.join(root,id,"analysis.json"),"utf8"))};
  }
  const card=load(pair.background), proof=load(pair.proof);
  return { ...card, proof, source:mode==="source"?load(pair.source):null };
}

function install(app, auth) {
  designerPdf.install(app, auth);
  let busy = 0;
  const python = process.env.YYJ_PYTHON || "python";
  function ingest(req, res, word, previous) {
    if (busy >= 2) return res.json({ok:false,message:"正在处理其他文件，请稍后重试"});
    const id = randomUUID();
    const folder = path.join(root,id);
    fs.mkdirSync(folder, {recursive:true});
    busy++;
    const args = ["-I","-B",path.join(__dirname,"render.py"),folder];
    if (word) args.push("word");
    if (previous) args.push(path.join(root,previous));
    const proc=execFile(python,args,{timeout:word?160000:90000,windowsHide:true,maxBuffer:16*1024*1024},
      (err,output,stderr)=>{
        busy--;
        let message;
        if (!err) {
          try {
            const result=JSON.parse(output);
            if (Array.isArray(result)) return res.json({ok:true,data:{id,pages:result}});
            message=result.message;
          } catch {}
        }
        fs.rmSync(folder,{force:true,recursive:true,maxRetries:2});
        const missing=err?.code==="ENOENT" || stderr?.includes("ModuleNotFoundError");
        res.json({ok:false,message:message || (missing ? "请配置 Python 并安装 requirements.txt" :
          word?"Word 转换失败，请检查本机排版服务、文件格式、加密状态及页数":"请使用未加密、40 页以内的普通 PDF")});
      });
    proc.stdin.on("error",()=>{});
    proc.stdin.end(previous?JSON.stringify(req.body.edits):req.body);
  }

  app.post("/api/documents",auth,express.raw({type:["application/pdf","application/octet-stream"],limit:"25mb"}),(req,res)=>{
    const word=req.is("application/octet-stream");
    if (!Buffer.isBuffer(req.body) || (!word && !req.body.subarray(0,1024).includes("%PDF-")))
      return res.json({ok:false,message:"请选择有效的 PDF 或 Word 文件"});
    try {
      const match=pairedDocument(req.body,req.query.mode);
      if (match) return res.json({ok:true,data:match});
    } catch {
      return res.json({ok:false,message:"配套文件损坏或缺失，请重新登记试卷与定稿"});
    }
    ingest(req,res,word);
  });
  app.get("/api/documents/:id/fields",auth,(req,res)=>{
    const {id}=req.params;
    if (pages(id)?.[0]?.kind!=="docx") return res.sendStatus(404);
    res.set("Cache-Control","no-store").sendFile(path.join(root,id,"fields.json"));
  });
  app.post("/api/documents/:id/revise",auth,(req,res)=>{
    const id=req.params.id;
    if (pages(id)?.[0]?.kind!=="docx" || !req.body?.edits || typeof req.body.edits!=="object" || Array.isArray(req.body.edits))
      return res.json({ok:false,message:"请重新打开 DOCX 文件"});
    ingest(req,res,true,id);
  });
  app.post("/api/documents/:id/fill",auth,(req,res)=>{
    const source=req.params.id;
    const meta=pages(source);
    const excluded=req.body?.excluded;
    if (!meta || meta[0].parent || !fs.existsSync(path.join(root,source,"original.pdf")) ||
        !Array.isArray(excluded) || excluded.length>500 ||
        excluded.some(r=>!r || ![r.page,r.x,r.y,r.w,r.h].every(Number.isFinite)))
      return res.json({ok:false,message:"底图或题区无效，请重新导入"});
    if (busy>=2) return res.json({ok:false,message:"正在处理其他文件，请稍后再试"});
    const id=randomUUID();
    const folder=path.join(root,id);
    fs.mkdirSync(folder,{recursive:true});
    busy++;
    const args=["-I",path.join(__dirname,"fill_layout.py"),path.join(root,source),folder];
    const proc=execFile(python,args,{timeout:90000,windowsHide:true,maxBuffer:8*1024*1024},(err)=>{
      busy--;
      const result=pages(id);
      if(!err && result) return res.json({ok:true,data:{id,pages:result}});
      fs.rmSync(folder,{force:true,recursive:true,maxRetries:2});
      res.json({ok:false,message:err?"排版失败，已保留原版":"未找到需要扩展的横线作答区，已保留原版"});
    });
    proc.stdin.on("error",()=>{});
    proc.stdin.end(JSON.stringify(excluded));
  });
  app.post("/api/sheet-pdf",auth,(req,res)=>{
    const s=req.body;
    const problem=validate(s,true);
    if(problem) return res.status(400).json({message:problem});
    if (busy>=2) return res.status(429).json({message:"正在转换其他文件，请稍后再试"});
    s.pages=pages(s.background);
    s.proofPages=pages(s.proof);
    s.outputPages=arrange(s);
    if (s.outputPages.length>100 || !s.questions.length && !s.background)
      return res.status(400).json({message:"请提供 1–100 页的题卡"});
    const args=["-I",path.join(__dirname,"export_sheet.py")];
    if (s.background && s.questions.some(q=>q.replace && !q.region)) return res.status(400).json({message:"请先框选覆盖题块的位置"});
    const id=s.fillId || s.proof || s.background;
    if (id) {
      if (!fs.existsSync(path.join(root,id,"original.pdf")))
        return res.status(400).json({message:"旧版底图没有保留原始 PDF，请重新导入"});
      args.push(path.join(root,id));
    }
    busy++;
    const proc=execFile(python,args,{encoding:"buffer",timeout:90000,maxBuffer:100*1024*1024,windowsHide:true},(err,output)=>{
      busy--;
      if (err) return res.status(422).json({message:"无法导出，请检查题区及 Python 依赖"});
      res.set({"Cache-Control":"no-store","Content-Type":"application/pdf"}).send(output);
    });
    proc.stdin.on("error",()=>{});
    proc.stdin.end(JSON.stringify(s));
  });
  // Text, rule and box positions of an imported document, used to rebuild it in the designer.
  app.get("/api/documents/:id/analysis", auth, (req, res) => {
    const { id } = req.params;
    const meta = pages(id);
    if (!meta) return res.sendStatus(404);
    const stored = path.join(root, id, "analysis.json");
    if (fs.existsSync(stored)) {
      try { return res.json({ ok: true, data: { id, pages: JSON.parse(fs.readFileSync(stored, "utf8")), meta } }); } catch {}
    }
    const pdf = path.join(root, id, "original.pdf");
    if (!fs.existsSync(pdf)) return res.json({ ok: false, message: "原件不存在，请重新导入" });
    const script = "import json,sys\nimport pymupdf\nout=[]\ndoc=pymupdf.open(sys.argv[1])\nfor page in doc:\n    rect=page.rect\n    lines,rules,boxes=[],[],[]\n    for block in page.get_text('dict', flags=pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES)['blocks']:\n        for line in block.get('lines', []):\n            text=''.join(span['text'] for span in line['spans']).strip()\n            box=pymupdf.Rect(line['bbox'])*page.rotation_matrix\n            if len(text)>=6 and not text.replace('_','').strip(): rules.append([box.x0/rect.width,box.y1/rect.height,box.width/rect.width])\n            if text: lines.append([text[:500], round(box.x0/rect.width,5), round(box.y0/rect.height,5), round(box.width/rect.width,5), round(box.height/rect.height,5)])\n    for item in page.get_drawings():\n        r=item['rect']*page.rotation_matrix\n        if r.height<1 and r.width>rect.width*.045 and rect.contains(r): rules.append([r.x0/rect.width,r.y0/rect.height,r.width/rect.width])\n        if item['type']!='f' and rect.width*.11<r.width<rect.width*.99 and r.height>rect.height*.035 and rect.contains(r): boxes.append([r.x0/rect.width,r.y0/rect.height,r.width/rect.width,r.height/rect.height])\n    fills=[]\n    for item in page.get_drawings():\n        r=item['rect']*page.rotation_matrix\n        if item['type'] in ('f','fs') and r.width<rect.width*.08 and r.height<rect.height*.08 and r.width>1 and r.height>1:\n            fills.append([round(r.x0/rect.width,5),round(r.y0/rect.height,5),round(r.width/rect.width,5),round(r.height/rect.height,5)])\n    out.append(dict(lines=lines[:1500], rules=rules[:1500], boxes=boxes[:1000], fills=fills[:500], width=rect.width, height=rect.height))\nprint(json.dumps(out))\n";
    const python = process.env.YYJ_PYTHON || "python";
    execFile(python, ["-I", "-B", "-c", script, pdf], { timeout: 60000, windowsHide: true, maxBuffer: 32 * 1024 * 1024 }, (err, output) => {
      if (err) return res.json({ ok: false, message: "无法读取 PDF 内容" });
      try { res.json({ ok: true, data: { id, pages: JSON.parse(output), meta } }); }
      catch { res.json({ ok: false, message: "无法读取 PDF 内容" }); }
    });
  });
  app.get("/api/documents/:id/:page", auth, (req, res) => {
    const { id, page } = req.params;
    if (!/^\d{1,2}$/.test(page) || !pages(id)?.[page]) return res.sendStatus(404);
    const png=path.join(root,id,page+".png");
    res.set("Cache-Control","private, no-store").sendFile(fs.existsSync(png)?png:path.join(root,id,page+".jpg"));
  });
}

function canonical(value) {
  return [...new Set(String(value || "").toUpperCase().replace(/[\s,，、]+/g, ""))].sort().join("");
}

function validate(sheet, exporting=false) {
  if (!sheet || typeof sheet !== "object") return "请填写答题卡";
  if (sheet.proof && (!pages(sheet.proof) || !pages(sheet.background) || pages(sheet.proof).length!==pages(sheet.background).length))
    return "校准文件页数不符";
  if (sheet.fillId && (!sheet.autoFill || !sheet.background ||
       pages(sheet.fillId)?.[0]?.parent!==(sheet.proof||sheet.background))) return "自适应底图与原件不匹配";
  if (sheet.autoFill && sheet.background && !sheet.fillId) return "请重新开启自适应填充";
  const bg = sheet.background && pages(sheet.background);
  if (sheet.background && !bg || sheet.source && !pages(sheet.source)) return "关联文件不存在";
  const safe = s => typeof s === "string" && !/[<>]/.test(s) && s.length <= 200;
  if (!safe(sheet.name) || !sheet.name.trim() || !Array.isArray(sheet.questions) || sheet.questions.length > 500)
    return "请填写有效的答题卡名称，最多支持 500 题";
  if (!Object.hasOwn(sizes,sheet.paperSize) || !["单栏","两栏","三栏"].includes(sheet.layout)) return "纸张或栏数无效";
  const ids = new Set(), numbers = new Set();
  for (const q of sheet.questions) {
    if (!q || typeof q.id !== "string" || !/^q[\w-]{1,70}$/.test(q.id) || ids.has(q.id) || !Number.isInteger(q.no) || q.no < 1 || numbers.has(q.no))
      return "题号须为不重复的正整数";
    ids.add(q.id);
    numbers.add(q.no);
    if (!safe(q.qType) || !q.qType.trim() || !safe(q.knowledge || "") || !["客观题","主观题"].includes(q.type) ||
        !Number.isFinite(q.score) || q.score <= 0 || q.score > 1000) return "请检查第" + q.no + "题的题型和分值";
    if (q.type === "客观题") {
      q.answer = canonical(q.answer);
      if (typeof q.options !== "string" || !/^A(,[B-H]){1,7}$/.test(q.options) ||
          !"A,B,C,D,E,F,G,H".startsWith(q.options) || (q.qType==="判断题" && q.options!=="A,B") || [...q.answer].some(c => !q.options.split(",").includes(c)) ||
          (["单选题","判断题"].includes(q.qType) && q.answer.length > 1)) return "请检查第" + q.no + "题的选项和答案";
    }
    if (q.lines != null && (!Number.isInteger(q.lines) || q.lines<1 || q.lines>28)) return "作答行数应在 1–28 之间";
    const r = q.region;
    if (bg && !r && !exporting && !sheet.designerMode) return "请先框选第" + q.no + "题";
    if (r && (![r.x,r.y,r.w,r.h].every(Number.isFinite) || r.x<0 || r.y<0 || r.w<=0 || r.h<=0 ||
      r.x+r.w>1.00001 || r.y+r.h>1.00001 || !Number.isInteger(r.page) || r.page<0 || r.page >= (bg?.length || 500)))
      return "题区超出页面范围";
  }
}
module.exports = { install, pages, validate, canonical };
