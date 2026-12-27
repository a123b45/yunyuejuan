const SheetStudio = (() => {
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const url = (id,page) => "/api/documents/" + id + "/" + page;
  const types = ["单选题","多选题","判断题","填空题","简答题","解答题","计算题","阅读理解","作文","写作","翻译题","实验题","选择题"];
  const sizes = { A4:[210,297], A3:[297,420], B4:[250,353] };
  function defaults(q, kind) {
    const objective = /选择|单选|多选|判断/.test(kind);
    return Object.assign(q, {qType:kind, type:objective?"客观题":"主观题", options:kind==="判断题"?"A,B":"A,B,C,D",
      answer:"", lines:/作文|写作/.test(kind)?20:kind==="填空题"?2:6});
  }
  function make(no,kind,score) {
    return defaults({id:"q_"+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join(""), no, score, knowledge:""},kind);
  }
  function detect(pages,card) {
    let kind = "解答题", points = 0, total = 0;
    const found = [];
    const groups = [];
    // Mixed raster/text choice blocks may expose only the last few numbers.
    if (card) pages.forEach((p,page) => {
      const heading = p.lines.find(([text])=>/^(?:单项|多项)?选择题/.test(text));
      if (!heading) return;
      for (const [x,y,w,h] of p.boxes) {
        if (h>.2 || Math.abs(y-heading[2])>.06) continue;
        const numbers = p.lines.filter(([t,a,b])=>/^\d{1,3}$/.test(t) && a>=x && a<x+w && b>=y && b<y+h).map(([t])=>+t);
        if (numbers.length>=3 && numbers.every((n,i)=>n===numbers[0]+i))
          groups.push({end:numbers.at(-1),score:+(heading[0].match(/每小?题(\d+)分/)?.[1]||3),region:{x,y,w,h,page}});
      }
    });
    for (const [page,p] of pages.entries()) {
      for (const [raw,x,y] of p.lines) {
        const text = raw.normalize("NFKC").replace(/\s/g,"");
        const label = text.match(/^(?:[一二三四五六七八九十]+[、.])?(?:非选择题|单项选择题|多项选择题|单选题|多选题|选择题|填空题|判断题|解答题|阅读理解|简答题|计算题|作文|写作|实验题|翻译题)/);
        const mark = text.match(/(?:每小?题|[(（]|本题)(\d+(?:\.\d+)?)分/);
        if (label) {
          kind = label[0].replace(/^[一二三四五六七八九十]+[、.]/,"").replace("非选择题","解答题").replace("单项选择题","单选题").replace("多项选择题","多选题");
          points = +(text.match(/每小?题(\d+(?:\.\d+)?)分/)?.[1] || 0);
          total = +(text.match(/共(\d+)小?题/)?.[1] || 0);
          if (!/作文|写作/.test(kind)) continue;
        }
        const match = text.match(/^(?:第(\d{1,3})题|(\d{1,3})[.、:)](?!\d))/);
        if (!match && !label) continue;
        let no = match ? +(match[1] || match[2]) : Math.max(0,...groups.map(g=>g.end),...found.map(q=>q.no))+1;
        if (!no || found.some(q=>q.no===no)) continue;
        const q = make(no,kind,+(mark?.[1] || points || 5));
        if (card) {
          const box = p.boxes.filter(([a,b,w,h])=>x>=a-.005 && x<a+w && y>=b-.005 && y<b+h)
            .sort((a,b)=>a[2]*a[3]-b[2]*b[3])[0];
          if (label) q.region = {page,x:.02,y:.06,w:.96,h:.87};
          else if (box) {
            q.region = {page,x:box[0],y:box[1],w:box[2],h:box[3]};
            if (q.type==="客观题" && box[3]>.12) defaults(q,"解答题");
          }
        }
        found.push(q);
        if (total && --total===0) points=0;
        if (found.length>=500) break;
      }
    }
    for (const group of groups) {
      if (group.end>150 || !found.some(q=>q.no<group.end)) continue;
      for (let n=1;n<=group.end;n++) {
        if (found.some(q=>q.no===n)) continue;
        found.push({...make(n,"单选题",group.score),region:{...group.region}, inferred:true});
      }
    }
    return card ? found.sort((a,b)=>a.no-b.no) : found;
  }

  function arrange(sheet) {
    if (sheet.background) return sheet.pages;
    const cols = {"单栏":1,"两栏":2,"三栏":3}[sheet.layout] || 1;
    const [width,height] = sizes[sheet.paperSize] || sizes.A4;
    let col=0,page=0,y=.125;
    for (const q of sheet.questions) {
      const h = q.type==="客观题" ? (q.options.length>9 && cols===3 ? .076 : .048) : Math.min(.82,.034+.028*q.lines);
      if (y+h>.96) {
        if (++col===cols) {page++;col=0;}
        y=.125;
      }
      q.region={page,x:.052+col*.91/cols,y,w:.91/cols-.016,h};
      y+=h+.009;
    }
    return Array.from({length:page+1},()=>({width,height}));
  }

  async function upload(file) {
    if (!file || file.size>25*1024*1024) throw Error("请选择 25 MB 内的 PDF");
    const response = await fetch("/api/documents",{method:"POST",headers:{"Content-Type":"application/pdf"},body:file});
    if (!response.ok) throw Error("上传失败，请检查登录状态或文件大小");
    const result = await response.json();
    if (!result.ok) throw Error(result.message);
    return result.data;
  }

  function crop(el,id,r) {
    el.textContent="正在加载题区…";
    const image = new Image();
    image.onload=()=>{
      const canvas=document.createElement("canvas");
      canvas.width=Math.round(r.w*image.width);
      canvas.height=Math.round(r.h*image.height);
      canvas.style.width="100%";
      canvas.getContext("2d").drawImage(image,-r.x*image.width,-r.y*image.height);
      el.replaceChildren(canvas);
    };
    image.onerror=()=>el.textContent="无法加载答卷，请重新登录后刷新";
    image.src=url(id,r.page);
  }

  function writingArea(q) {
    const rows=Math.min(28,Math.max(1,Math.floor(q.lines)||6));
    const grid=/作文|写作/.test(q.qType);
    const columns=Math.max(1,Math.round(q.region.w*36));
    const line=(x1,y1,x2,y2)=>`<line x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%" stroke="#999" stroke-width=".7"/>`;
    let marks="";
    for(let i=grid?0:1;i<=rows;i++) marks+=line(0,i*100/rows,100,i*100/rows);
    if(grid) for(let i=0;i<=columns;i++) marks+=line(i*100/columns,0,i*100/columns,100);
    return `<svg width="100%" height="100%">${marks}</svg>`;
  }

  function block(q) {
    const objective=q.type==="客观题";
    const body=objective ? q.options.split(",").map((o,i)=>`<span>〔${q.qType==="判断题"?["√","×"][i]:esc(o)}〕</span>`).join("") :
      writingArea(q);
    return `<b>${q.no}. ${esc(q.qType)}（${q.score} 分）</b><div class="response">${body}</div>`;
  }
  function paper(s,p,i,selected,printing=false) {
    const header=s.background?`<img draggable="false" src="${url(s.background,i)}">`:
      `<header><strong>${esc(s.name)}</strong><small>班级 __________　姓名 __________　考号 __________________　 第 ${i+1} 页</small></header>${s.secretLine?'<aside>密　封　线</aside>':""}`;
    const regions=s.questions.map((q,j)=>{
      const r=q.region;
      if (!r || r.page!==i) return "";
      const draw=!s.background || q.replace;
      if (printing && !draw) return "";
      return `<div data-index="${j}" class="zone ${draw?"ink":"outline"} ${selected===j?"chosen":""}" style="left:${r.x*100}%;top:${r.y*100}%;width:${r.w*100}%;height:${r.h*100}%">${draw?block(q):`<em>${q.no}</em>`}</div>`;
    }).join("");
    return `<div class="yy-page" style="aspect-ratio:${p.width}/${p.height}">${header}${regions}</div>`;
  }

  function open(s,boot,api,toast) {
    const root=document.querySelector("#studio");
    const $=selector=>root.querySelector(selector);
    const kinds=[...new Set([...types,...boot.questionTypes.map(t=>t.name)])];
    let list=s.questions, selected=0,page=0,dirty=false,zoom=100, pages;
    for (const q of list) q.lines ||= /作文|写作/.test(q.qType)?20:6;
    const warn=e=>{if (dirty && root.isConnected) {e.preventDefault();e.returnValue="";}};
    window.addEventListener("beforeunload",warn);
    window.addEventListener("hashchange",()=>window.removeEventListener("beforeunload",warn),{once:true});
    const error=e=>toast(e?.message || "操作失败","error");
    const change=()=>{dirty=true;$("#status").textContent="未保存";};
    const buttons=items=>items.map(([id,name])=>`<button id="${id}">${name}</button>`).join("");
    const options=(items,current)=>items.map(item=>`<option ${item===current?"selected":""}>${esc(item)}</option>`).join("");
    root.innerHTML=`<div class="st-top"><a href="#/exam/${s.examId}">‹ 考试详情</a>
      <input id="title" aria-label="名称" maxlength="80" value="${esc(s.name)}"><small id="status">已保存</small>
      ${buttons([["blank","新建空白"],["card","导入答题卡 PDF"],["source","试卷 PDF 制卡"],["print","打印 / PDF"],["scan","录入答卷"],["save","保存答题卡"]])}
      <input type="file" hidden accept="application/pdf" id="file"></div>
      <div class="st-body"><section class="st-side"><h4>题目设置</h4>
      <div class="st-row"><select id="size">${options(Object.keys(sizes),s.paperSize)}</select>
      <select id="layout">${options(["单栏","两栏","三栏"],s.layout)}</select>
      <label><input id="seal" type="checkbox" ${s.secretLine?"checked":""}> 密封线</label></div>
      <datalist id="kinds">${options(kinds)}</datalist>
      <div class="st-row"><input list="kinds" aria-label="新增题型" id="kind" value="单选题"><input type="number" id="count" aria-label="数量" value="1" min="1" max="100"><button id="add">＋ 添加</button></div>
      <div id="stats"></div><div id="items"></div><div id="edit"></div></section>
      <section class="st-view"><div class="st-row">${buttons([["prev","‹"],["next","›"]])}<b id="num"></b>
      <input id="zoom" type="range" min="80" max="240" step="10" value="100" aria-label="缩放">
      <button id="reference">查看原卷</button><span id="hint"></span></div>
      <div id="desk"></div></section></div><dialog id="modal"></dialog>`;
    const modal=$("#modal");
    function refresh(jump=false,keepFields=false) {
      pages=arrange(s);
      const q=list[selected];
      if (jump && q?.region) page=q.region.page;
      page=Math.max(0,Math.min(page,pages.length-1));
      $("#stats").textContent=`${list.length} 题　${+list.reduce((n,t)=>n+t.score,0).toFixed(2)} 分　${s.background?"PDF 底图":"自动排版"}`;
      $("#items").innerHTML=list.map((t,i)=>`<button data-i="${i}" class="${i===selected?"current":""}">${t.no}${t.inferred?" (推测)":""} · ${esc(t.qType)}　${t.score} 分 ${!t.region?"待框选":t.type==="客观题"&&!t.answer?"待设答案":""}</button>`).join("") || "选择题型添加，或从上方导入 PDF";
      $("#items .current")?.scrollIntoView({block:"nearest"});
      if (!keepFields) $("#edit").innerHTML=q?`<div class="st-row"><label>题号<input data-k="no" type="number" min="1" value="${q.no}"></label>
        <label>题型（可输入）<input data-k="qType" list="kinds" value="${esc(q.qType)}"></label>
        <label>分值<input data-k="score" type="number" min=".1" step=".5" value="${q.score}"></label></div>
        <div class="st-row"><select data-k="type">${options(["客观题","主观题"],q.type)}</select>
        ${q.type==="客观题"?`<label>选项数<input data-k="options" type="number" min="2" max="8" value="${q.options.split(",").length}"></label>
          <label>答案<input data-k="answer" value="${esc(q.answer)}" placeholder="如 AC"></label>`:
          `<label>作答行数<input data-k="lines" type="number" min="1" max="28" value="${q.lines}"></label>`}</div>
        ${q.qType==="判断题"?"A 表示正确，B 表示错误":""}
        <label>知识点<input data-k="knowledge" value="${esc(q.knowledge)}"></label>
        ${s.background?`<label><input type="checkbox" data-k="replace" ${q.replace?"checked":""}> 覆盖原区域并印刷新题块</label>`:""}
        <div class="st-row">${buttons([["up","上移"],["down","下移"],["del","删除本题"]])}</div>`:"";
      $("#num").textContent=`${page+1} / ${pages.length} 页`;
      $("#reference").hidden=!s.source;
      for (const key of ["size","layout","seal"]) $("#"+key).disabled=!!s.background;
      $("#hint").textContent=s.background?"选中左侧题目，在底图拖框定位或重画":"点击题块编辑";
      $("#desk").innerHTML=paper(s,pages[page],page,selected);
      $(".yy-page").style.width=zoom+"%";
      if (s.locked) {
        $("#status").textContent="已录入 · 模板锁定";
        for (const el of root.querySelectorAll(".st-side input,.st-side select,#edit button,#title,#blank,#source,#card,#save,#add")) el.disabled=true;
        $("#hint").textContent="已关联答卷，可继续录入";
      } else if (s.background && q) draw(q);
    }
    function draw(q) {
      const area=$(".yy-page");
      area.onpointerdown=e=>{
        if (e.button!==0) return;
        area.setPointerCapture(e.pointerId);
        const rect=area.getBoundingClientRect();
        const pos=e=>[Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)),Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height))];
        const [a,b]=pos(e);
        const box=document.createElement("div");
        box.className="zone chosen";
        area.append(box);
        let r;
        area.onpointermove=ev=>{
          const [x,y]=pos(ev);
          r={page,x:Math.min(a,x),y:Math.min(b,y),w:Math.abs(a-x),h:Math.abs(b-y)};
          box.style.cssText=`left:${100*r.x}%;top:${100*r.y}%;width:${100*r.w}%;height:${100*r.h}%`;
        };
        area.onpointerup=ev=>{
          if (r?.w>.006 && r.h>.005) {q.region=r;change();}
          else if (e.target.closest(".zone")) selected=+e.target.closest(".zone").dataset.index;
          refresh();
        };
        area.onpointercancel=()=>refresh();
      };
    }

    root.querySelector(".st-top a").onclick=e=>{
      if (dirty && !confirm("离开将丢失未保存的更改，确认离开？")) e.preventDefault();
    };
    $("#title").oninput=e=>{s.name=e.target.value;change();};
    for (const [key,prop] of [["size","paperSize"],["layout","layout"],["seal","secretLine"]])
      $("#"+key).onchange=e=>{s[prop]=key==="seal"?e.target.checked:e.target.value;change();refresh(true);};
    $("#edit").onchange=e=>{
      const q=list[selected], el=e.target,k=el.dataset.k;
      if (!k) return;
      if (k==="qType") {
        const kind=el.value.trim();
        if (types.includes(kind)) defaults(q,kind);
        else q.qType=kind;
      }
      else if (k==="type") {q.type=el.value;q.options ||= "A,B,C,D";q.answer="";}
      else if (k==="options") q.options="ABCDEFGH".slice(0,Math.max(2,Math.min(8,+el.value))).split("").join(",");
      else if (k==="replace") q.replace=el.checked;
      else if (k==="lines") q.lines=Math.max(1,Math.min(28,Math.round(+el.value)));
      else q[k]=el.type==="number"?+el.value:el.value.trim();
      change();
      refresh(true,["answer","knowledge","score","no","lines"].includes(k));
    };
    $("#items").onclick=e=>{if(e.target.dataset.i!=null){selected=+e.target.dataset.i;refresh(true);}};
    $("#desk").onclick=e=>{
      const zone=e.target.closest(".zone");
      if (!s.background && zone) {selected=+zone.dataset.index;refresh();}
    };
    $("#zoom").oninput=e=>{zoom=e.target.value;$(".yy-page").style.width=zoom+"%";};
    $("#prev").onclick=()=>{page--;refresh();};
    $("#next").onclick=()=>{page++;refresh();};
    $("#add").onclick=()=>{
      const count=+$("#count").value,kind=$("#kind").value.trim();
      if (!kind || !Number.isInteger(count) || count<1 || count>100 || list.length+count>500) return error(Error("填写题型，每次添加 1–100 题，最多 500 题"));
      selected=list.length;
      let no=Math.max(0,...list.map(q=>q.no))+1;
      for(let i=0;i<count;i++) list.push(make(no++,kind,/选|判断/.test(kind)?3:5));
      change();refresh(true);
    };
    $("#edit").onclick=e=>{
      const id=e.target.id;
      if (id==="del") {list.splice(selected,1);selected=Math.max(0,selected-1);}
      else if (["up","down"].includes(id)) {
        const j=selected+(id==="up"?-1:1);
        if (!list[j]) return;
        [list[j],list[selected]]=[list[selected],list[j]];selected=j;
      } else return;
      change();refresh(true);
    };
    function reset(doc,card,questions) {
      s.background=card?doc.id:null;
      s.pages=card?doc.pages:null;
      s.source=!card && doc?doc.id:null;
      s.sourcePages=s.source?doc.pages:null;
      s.questions=list=questions;
      page=selected=0;
      change();refresh();
    }
    $("#blank").onclick=()=>{if(confirm("清空当前草稿？保存后会替换原答题卡。"))reset(null,false,[]);};
    for(const mode of ["card","source"]) $("#"+mode).onclick=()=>{
      const file=$("#file");
      file.value="";
      file.onchange=async()=>{
        if (!file.files.length) return;
        try {
          $("#status").textContent="正在解析…";
          const data=await upload(file.files[0]);
          const questions=detect(data.pages,mode==="card");
          const summary=questions.length?`提取到 ${questions.length} 题，题型、分值和题区需要复核，缺失题目请手动补充。`:"没有可识别的题号，可对照原件手动建题。";
          if (confirm(`${summary}\n使用此文件替换当前草稿？保存后生效。`)) {
            reset(data,mode==="card",questions);
            if (mode==="source" && !questions.length) $("#reference").click();
          }
        } catch(e){error(e);}
        finally {$("#status").textContent=dirty?"未保存":"已保存";}
      };
      file.click();
    };
    function view(id,count) {
      let i=0;
      modal.innerHTML=`<div class="st-row"><button id="left">上一页</button><span id="counter"></span><button id="right">下一页</button><button id="close">关闭</button></div><img id="original">`;
      function update(){
        $("#original").src=url(id,i);
        $("#counter").textContent=(i+1)+" / "+count;
      }
      $("#left").onclick=()=>{i=Math.max(0,i-1);update();};
      $("#right").onclick=()=>{i=Math.min(count-1,i+1);update();};
      $("#close").onclick=()=>modal.close();
      update();modal.showModal();
    }
    $("#reference").onclick=()=>view(s.source,s.sourcePages.length);
    $("#save").onclick=async()=>{
      if (!list.length) return error(Error("请先添加题目"));
      const missing=list.findIndex(q=>(s.background && !q.region) || (q.type==="客观题" && !q.answer.trim()));
      if (missing!==-1) {
        selected=missing;refresh(true);
        return error(Error("请补全第 "+list[missing].no+" 题的题区和答案"));
      }
      if (!confirm("保存会按当前题目重算本考试科目的成绩，确定保存？")) return;
      const {name,background,source,paperSize,layout,secretLine,revision,questions}=s;
      root.inert=true;
      try {
        const result=await api("/api/sheets/"+s.id,{method:"PUT",body:{name,background,source,paperSize,layout,secretLine,revision,questions}});
        s.revision=result.data.revision;
        dirty=false;$("#status").textContent="已保存";toast("答题卡已保存");
      } catch {} finally {root.inert=false;}
    };
    $("#print").onclick=async()=>{
      const container=document.createElement("div");
      container.id="yy-print";
      const [w,h]=sizes[s.paperSize] || sizes.A4;
      const size=s.background ? (pages[0].mm || (pages[0].width>pages[0].height?"landscape":"portrait")) : w+"mm "+h+"mm";
      container.innerHTML=`<style>@page{size:${size};margin:0}</style>`+pages.map((p,i)=>paper(s,p,i,-1,true)).join("");
      document.body.append(container);
      try {
        await Promise.all([...container.querySelectorAll("img")].map(i=>i.decode()));
        window.print();
      } catch {error(Error("底图加载失败"));}
      finally {container.remove();}
    };
    $("#scan").onclick=async()=>{
      if (dirty || !s.revision) return error(Error("请先保存题区和答案"));
      await api("/api/exams/"+s.examId+"/generate-papers",{method:"POST",body:{subjectId:s.subjectId}});
      const papers=(await api("/api/papers",{query:{examId:s.examId,subjectId:s.subjectId}})).data;
      if (!papers.length) return error(Error("请先添加对应年级的学生"));
      modal.innerHTML=`<div class="st-row"><b>录入考生答卷</b><select id="student">${papers.map((p,i)=>`<option value="${i}">${esc(p.examNo)} · ${esc(p.studentName)} ${p.scan?"✓":""}</option>`).join("")}</select><button id="close">关闭</button></div>
        <p>每人一份 PDF，共 ${pages.length} 页，方向、边距与模板一致。请核对扫描图，手动录入客观题答案。</p>
        <input type="file" accept="application/pdf" id="studentFile"><div id="review"></div>
        <div class="st-row"><button id="record">保存本份答卷</button><a href="#/exam/${s.examId}">考试详情 / 开启阅卷</a></div>`;
      let scan,student;
      function review(answers) {
        $("#review").innerHTML=`<div>${scan?pages.map((p,i)=>`<img src="${url(scan,i)}">`).join(""):"请选择扫描件"}</div><div>${list.filter(q=>q.type==="客观题").map(q=>`<label>${q.no} 题<input data-answer="${q.id}" value="${esc(answers[q.id])}" placeholder="留空未答"></label>`).join("")}</div>`;
      }
      $("#student").onchange=()=>{
        student=papers[$("#student").value];
        scan=student.scan;
        $("#studentFile").value="";
        review(student.objectiveAnswers);
      };
      $("#student").onchange();
      $("#studentFile").onchange=async e=>{
        modal.inert=true;
        try {
          const doc=await upload(e.target.files[0]);
          if(doc.pages.length!==pages.length) throw Error("扫描件页数与模板不符");
          scan=doc.id;review({});
        } catch(e){alert(e.message);$("#student").onchange();}
        finally {modal.inert=false;}
      };
      $("#close").onclick=()=>modal.close();
      $("#record").onclick=async()=>{
        if (!scan) return alert("请选择考生 PDF");
        if (scan!==student.scan && !confirm("确认考号 "+student.examNo+"？导入将重置该生原评分和评语，并锁定本模板。")) return;
        const answers=Object.fromEntries([...modal.querySelectorAll("[data-answer]")].map(el=>[el.dataset.answer,el.value]));
        try {
          await api("/api/papers/"+student.id+"/objective",{method:"PUT",body:{scan,answers,revision:s.revision}});
          modal.close();s.locked=true;refresh();toast("已录入答卷");
        } catch(e){alert(e.message || "保存失败");}
      };
      modal.showModal();
    };
    refresh();
  }
  return {open,crop,detect,arrange};
})();
if (typeof module!=="undefined") module.exports=SheetStudio;
