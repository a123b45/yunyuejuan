const SheetStudio = (() => {
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const url = (id,page) => "/api/documents/" + id + "/" + page;
  const types = ["单选题","多选题","判断题","填空题","简答题","解答题","计算题","阅读理解","作文","写作","翻译题","实验题","选择题"];
  const sizes = { A4:[210,297], A3:[297,420], B4:[250,353], B5:[176,250], "8K":[270,390], "8开":[270,390], "16开":[195,270], A5:[148,210] };
  function defaults(q, kind) {
    const objective = /选择|单选|多选|判断/.test(kind);
    return Object.assign(q, {qType:kind, type:objective?"客观题":"主观题", options:kind==="判断题"?"A,B":"A,B,C,D",
      answer:"", lines:/作文|写作/.test(kind)?20:kind==="填空题"?2:6});
  }
  function make(no,kind,score) {
    return defaults({id:"q_"+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join(""), no, score, knowledge:""},kind);
  }
  function layoutName(pages) {
    return ["","单栏","两栏","三栏"][pages[0]?.columns] || "单栏";
  }

  const compact = text=>text.normalize("NFKC").replace(/\s/g,"");
  const numbered = /^(?:第(\d{1,3})题|(\d{1,3})[.、:)](?!\d))/;
  const numberOf = text=>{
    const m=text.match(numbered);
    return m && Number(m[1]||m[2]);
  };

  // A question may span columns and pages. Stop at the next numbered stem
  // or section so a reading passage cannot donate its section total.
  function refineExam(pages,questions) {
    const lines=pages.flatMap(p=>p.lines.map(([t])=>compact(t)));
    const seen=new Set();
    for(let i=0;i<lines.length;i++) {
      const no=numberOf(lines[i]);
      if(!no || seen.has(no)) continue;
      const q=questions.find(item=>item.no===no);
      if(!q) continue;
      seen.add(no);
      let end=i+1;
      while(end<lines.length && !numberOf(lines[end]) &&
        !/^(?:\(?[一二三四五六七八九十]+[)、.]|材料[一二三四][:：])/.test(lines[end])) end++;
      const body=lines.slice(i,end).join("");
      const mark=body.match(/\((\d+(?:\.\d+)?)分\)/);
      if(mark) q.score=Number(mark[1]);
      const options=Array.from(body.matchAll(/([A-H])[.、:]/g),m=>m[1]).join("");
      const clause=/断句/.test(body) && /A.*B.*C.*D.*E.*F.*G.*H/.test(body);
      if(clause || options.startsWith("ABC")) {
        const count=clause?8:options.match(/^ABCD?E?F?G?H?/)[0].length;
        defaults(q,clause || q.qType==="多选题" || /多项|多选|选出两/.test(lines[i])?"多选题":"单选题");
        q.options="ABCDEFGH".slice(0,count).split("").join(",");
        if(clause && /H.*I/.test(body)) q.optionWarning="第"+no+"题原卷标到 I，当前选项仅到 H，请核对。";
      } else if(/补写出|补写下列|默写/.test(lines[i])) defaults(q,"填空题");
      else if(/翻译成|译成现代汉语/.test(lines[i])) defaults(q,"翻译题");
      else if(q.score>=30 && /写作|写一篇/.test(body)) defaults(q,"作文");
      const subs=[];
      for(let j=i+1;j<end;j++) {
        const sm=lines[j].match(/^[（(](\d{1,2})[)）]/);
        if(!sm) continue;
        const scoreMark=lines[j].match(/[（(](\d+(?:\.\d+)?)分[)）]/);
        const score=scoreMark?Number(scoreMark[1]):0;
        subs.push({no:"("+sm[1]+")", lineCount:/补写出|补写下列|默写|空缺部分/.test(lines[i])?1:2, score, pageBreak:false});
      }
      if(subs.length) {
        q.subs=subs;
        q.subCount=subs.length;
        q.subStyle="(1)";
        if(subs.every(sub=>sub.score>0)) q.score=subs.reduce((n,sub)=>n+(Number(sub.score)||0),0);
      }
      i=end-1;
    }
  }

  function cardPages(pages) {
    // Prefer printed scoring anchors and bubble rows over numbered instructions.
    const anchors=new Set();
    for(const p of pages) for(const [raw] of p.lines) {
      const text=compact(raw);
      const option=text.match(/^(\d+)\[A\]\[B\]/);
      if(option) anchors.add(+option[1]);
      else if(/\(\d+(?:\.\d+)?分\)/.test(text)) anchors.add(numberOf(text));
    }
    return pages.map(p=>({...p,lines:p.lines.filter(([raw])=>{
      const text=compact(raw),no=numberOf(text);
      return !no || !anchors.has(no) || /\(\d+(?:\.\d+)?分\)/.test(text);
    })}));
  }

  function importPlan(data,mode) {
    const card=mode==="card" || !!data.proof;
    const questions=detect(data.proof?.pages || data.pages,card);
    const warnings=[];
    const exam=data.source?detect(data.source.pages,false):card?[]:questions;
    for(const q of exam) {
      if(q.optionWarning) warnings.push(q.optionWarning);
      delete q.optionWarning;
      if(!data.source) continue;
      const target=questions.find(item=>item.no===q.no);
      if(!target) {warnings.push("定稿未识别第"+q.no+"题");continue;}
      if(q.score!==target.score) warnings.push("第"+q.no+"题分值不一致，已保留定稿分值");
      if(target.type===q.type && q.type==="主观题" && target.qType==="解答题") target.qType=q.qType;
    }
    return {card,questions,warnings};
  }

  function detect(pages,card) {
    if(card) pages=cardPages(pages);
    const examNumbers=new Set(card?[]:pages.flatMap(p=>p.lines.map(([t])=>numberOf(compact(t)))));
    let kind = "解答题", points = 0, total = 0, sectionTitle = "";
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
          groups.push({end:numbers[numbers.length-1],score:+(heading[0].match(/每小?题(\d+)分/)?.[1]||3),region:{x,y,w,h,page}});
      }
    });
    for (const [page,p] of pages.entries()) {
      for (const [raw,x,y] of p.lines) {
        const text = raw.normalize("NFKC").replace(/\s/g,"");
        if (!card) {
          const neat = String(raw || "").replace(/\s+/g, " ").trim();
          if (/^[（(][一二三四五六七八九十]+[)）]/.test(text) && text.length <= 100 && !numberOf(text))
            sectionTitle = neat.slice(0, 100);
          else if (/^[一二三四五六七八九十]+[、.]/.test(text) && text.length <= 80 &&
            /阅读|语言文字|写作|作文|古诗文|现代文|积累|运用|表达/.test(text))
            sectionTitle = neat.slice(0, 100);
        }
        const label = text.match(/^(?:[一二三四五六七八九十]+[、.])?(?:非选择题|单项选择题|多项选择题|单选题|多选题|选择题|填空题|判断题|解答题|阅读理解|简答题|计算题|作文|写作|实验题|翻译题)/);
        const mark = text.match(/(?:每小?题|[(（]|本题)(\d+(?:\.\d+)?)分/);
        if (label) {
          kind = label[0].replace(/^[一二三四五六七八九十]+[、.]/,"").replace("非选择题","解答题").replace("单项选择题","单选题").replace("多项选择题","多选题");
          points = +(text.match(/每小?题(\d+(?:\.\d+)?)分/)?.[1] || 0);
          total = +(text.match(/共(\d+)小?题/)?.[1] || 0);
          if (!/作文|写作/.test(kind) || examNumbers.has(Math.max(0,...found.map(q=>q.no))+1)) continue;
        }
        {
          const choices=text.match(/^(\d{1,3})\[A\]\[B\](?:\[[C-H]\])*/);
          if (choices) {
            const no=Number(choices[1]);
            if (no && !found.some(q=>q.no===no)) {
              const n=choices[0].split("[").length-1;
              const q=make(no,n>4?"多选题":"单选题",points||3);
              q.options="ABCDEFGH".slice(0,n).split("").join(",");
              q.inferred=true;
              const w=Math.min(.95-x,.021+n*.019);
              if (card && w>0 && x>=0 && y>0 && y<.97)
                q.region={page,x:Math.max(0,x-.002),y:Math.max(0,y-.002),w,h:.019};
              found.push(q);
            }
            continue;
          }
        }
        const match = text.match(numbered);
        if (!match && !label) continue;
        let no = match ? +(match[1] || match[2]) : Math.max(0,...groups.map(g=>g.end),...found.map(q=>q.no))+1;
        if (!no || found.some(q=>q.no===no)) continue;
        const q = make(no,kind,+(mark?.[1] || points || 5));
        if (card) {
          if (q.score>=30 && p.lines.some(([t])=>/^题目[：:]/.test(t.trim()))) {
            defaults(q,"作文");
            q.region={page,x:.02,y:.04,w:.96,h:.90};
            found.push(q);
            continue;
          }
          const box = p.boxes.filter(([a,b,w,h])=>x>=a-.005 && x<a+w && y>=b-.005 && y<b+h)
            .sort((a,b)=>a[2]*a[3]-b[2]*b[3])[0];
          if (label) q.region = {page,x:.02,y:.06,w:.96,h:.87};
          else if (box) {
            q.region = {page,x:box[0],y:box[1],w:box[2],h:box[3]};
            if (q.type==="客观题" && box[3]>.12) defaults(q,"解答题");
          }
        }
        if (!card && sectionTitle) q.sectionTitle = sectionTitle;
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
    if (card) refineRegions(pages,found);
    else refineExam(pages,found);
    return card ? found.sort((a,b)=>a.no-b.no) : found;
  }

  function refineRegions(pages,questions) {
    for(const [page,p] of pages.entries()) {
      const anchors=[], located=new Set();
      for(const [raw,x,y,w,h] of p.lines) {
        const text=raw.normalize("NFKC").replace(/\s/g,"");
        const match=text.match(/^(?:第(\d+)题|(\d+)(?:[.、:)](?!\d)|\[A\]))/);
        if(!match) continue;
        const q=questions.find(item=>item.no===Number(match[1]||match[2]) && item.region?.page===page);
        if(!q || located.has(q)) continue;
        located.add(q);
        if(q.type==="客观题" && w && h && text.includes("[A]")) {
          const left=Math.max(0,x-.002),top=Math.max(0,y);
          q.region={page,x:left,y:top,w:Math.min(1-left,w+.004),h:Math.min(1-top,h)};
        } else if(q.type==="主观题" && !/作文|写作/.test(q.qType)) {
          anchors.push({q,x,y});
        }
      }
      for(const a of anchors) {
        const r=a.q.region;
        const group=anchors.filter(b=>b.x>=r.x-.004 && b.x<r.x+r.w && b.y>=r.y-.004 && b.y<r.y+r.h);
        if(group.length>1) {
          const next=Math.min(r.y+r.h,...group.filter(b=>b.y>a.y+.008).map(b=>b.y-.004));
          r.y=Math.max(0,a.y-.004);
          r.h=next-r.y;
        }
        const lines=(p.rules||[]).filter(([x,y,w])=>y>=r.y && y<r.y+r.h && x>=r.x-.005 && x+w<=r.x+r.w+.005 && w>r.w*.35);
        const parts=p.lines.filter(([,x,y])=>Math.abs(x-a.x)<.025 && y>=r.y && y<r.y+r.h)
          .sort((a,b)=>a[2]-b[2]).map(([t])=>compact(t).match(/^(?:\d+[.、])?\((\d+)\)\((\d+(?:\.\d+)?)分\)/)).filter(Boolean);
        if(parts.length>1 && parts.every((m,i)=>+m[1]===i+1))
          a.q.score=parts.reduce((sum,m)=>sum+Number(m[2]),0);
        const rows=[];
        for(const [,y] of lines.sort((a,b)=>a[1]-b[1])) {
          if(!rows.length || y-rows[rows.length-1]>.006) rows.push(y);
        }
        if(rows.length) a.q.lines=Math.min(28,rows.length);
      }
    }
  }

  function dimensions(s) {
    const [w,h]=sizes[s.paperSize] || sizes.A4;
    return s.landscape ? [h,w] : [w,h];
  }

  function original(p) {
    const mm=p.mm?.match(/[0-9.]+/g)?.map(Number);
    return mm?.length===2 ? mm : [210,210*p.height/p.width];
  }

  const essay=q=>/作文|写作|习作|书面表达|作文格/.test(q.qType);
  // A column can contain fixed-size essay blocks. Distribute its free space
  // independently on either side without moving those blocks.
  function fillColumns(questions,height) {
    const columns=new Map();
    for (const q of questions) {
      const key=q.region.page+":"+q.region.x;
      if(!columns.has(key)) columns.set(key,[]);
      columns.get(key).push(q);
    }
    function distribute(group,limit) {
      if (!group.length) return;
      const last=group[group.length-1].region;
      const extra=limit-last.y-last.h;
      const rows=group.reduce((sum,q)=>sum+(q.type==="主观题"?q.lines||6:0),0);
      if (extra<=0 || !rows) return;
      let shift=0;
      for (const q of group) {
        q.region.y+=shift;
        if(q.type==="主观题") {
          const growth=extra*(q.lines||6)/rows;
          q.region.h+=growth;
          shift+=growth;
        }
      }
    }
    for(const column of columns.values()) {
      let group=[];
      for(const q of column) {
        if (essay(q)) {
          distribute(group,q.region.y-3/height);
          group=[];
        } else group.push(q);
      }
      distribute(group,1-10/height);
    }
  }

  function mapRegions(questions,pages,filled,reverse=false) {
    for(const q of questions) {
      const r=q.region;
      if(!r || essay(q) || q.type==="客观题") continue;
      const fit=pages[r.page]?.fit;
      if(!fit) continue;
      const center=(r.x+r.w/2-fit.x)/fit.w;
      const moves=filled?.[r.page]?.moves || [];
      function position(y) {
        const offset=(y-fit.y)/fit.h;
        const from=reverse?1:0, to=1-from;
        for(const {left,right,points} of moves) {
          if(center<left || center>right || offset<=points[0][from]) continue;
          for(let i=1;i<points.length;i++) {
            const a=points[i-1], b=points[i];
            if(offset<=b[from] && b[from]>a[from]) {
              const fraction=(offset-a[from])/(b[from]-a[from]);
              return fit.y+fit.h*(a[to]+fraction*(b[to]-a[to]));
            }
          }
        }
        return y;
      }
      const end=position(r.y+r.h);
      r.y=position(r.y);
      r.h=end-r.y;
    }
  }

  async function choosePdf(name) {
    if(typeof window.showSaveFilePicker!=="function" || !window.isSecureContext) return null;
    try {
      return await window.showSaveFilePicker({
        suggestedName:name, types:[{description:"PDF 文档",accept:{"application/pdf":[".pdf"]}}],
        excludeAcceptAllOption:true
      });
    } catch(e) {
      if(e.name==="SecurityError" || e.name==="NotSupportedError") return null;
      throw e;
    }
  }

  async function savePdf(blob,name,handle) {
    if(handle) {
      const writer=await handle.createWritable();
      try {
        await writer.write(blob);
        await writer.close();
      } catch(e) {
        await writer.abort().catch(()=>{});
        throw e;
      }
      return;
    }
    const link=document.createElement("a");
    link.href=URL.createObjectURL(blob);
    link.download=name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  }

  function arrangeSmart(sheet,width,height) {
    const cols={"单栏":1,"两栏":2,"三栏":3}[sheet.layout] || 1;
    const marginX=10, gap=4, footer=12, mark=7;
    const colWidth=(width-2*marginX-(cols-1)*gap)/cols;
    const headerH=78;
    const warnH=8;
    const objectives=sheet.questions.filter(q=>q.type==="客观题").sort((a,b)=>a.no-b.no);
    const essays=sheet.questions.filter(essay);
    const subjectives=sheet.questions.filter(q=>q.type!=="客观题" && !essay(q)).sort((a,b)=>a.no-b.no);
    sheet.questions=[...objectives,...subjectives,...essays];
    let col=0, page=0;
    const topOf=(p,c)=>mark+4+(p===0 && c===0 ? headerH : warnH);
    let y=topOf(0,0);
    function advance(h) {
      if (y+h>height-footer) {
        if (++col===cols) {page++;col=0;}
        y=topOf(page,col);
      }
    }
    function place(q,h,wScale=1,xOffset=0) {
      advance(h);
      const x=marginX+col*(colWidth+gap)+xOffset*colWidth;
      q.region={page,x:x/width,y:y/height,w:(colWidth*wScale)/width,h:h/height};
      y+=h+1.2;
    }
    if (objectives.length) {
      const rowH=6.2;
      const left=[], right=[];
      objectives.forEach((q,i)=>(i%2===0?left:right).push(q));
      const startPage=page, startCol=col, startY=y;
      left.forEach(q=>place(q,rowH,0.48,0));
      const endY=y, endCol=col, endPage=page;
      page=startPage; col=startCol; y=startY;
      right.forEach(q=>place(q,rowH,0.48,0.52));
      if (endPage>page || (endPage===page && endCol>col) || (endPage===page && endCol===col && endY>y)) {
        page=endPage; col=endCol; y=Math.max(y,endY);
      }
      y+=3;
    }
    for (const q of subjectives) {
      const lines=q.lines||6;
      const h=Math.min(height-footer-topOf(page,col)-2, 8+6.2*lines);
      place(q,h);
    }
    for (const q of essays) {
      if (y>topOf(page,col)+10) {
        if (++col===cols) {page++;col=0;}
        y=topOf(page,col);
      }
      const avail=height-footer-y;
      const h=Math.max(120, avail);
      const span=Math.max(1, cols-col);
      q.lines=Math.min(28, Math.max(20, Math.round((h-16)/7)));
      q.region={page,x:(marginX+col*(colWidth+gap))/width,y:y/height,
        w:(colWidth*span+(span-1)*gap)/width,h:Math.min(h,height-footer-y)/height};
      page++; col=0; y=topOf(page,col);
    }
    const count=Math.max(1, ...sheet.questions.map(q=>(q.region?.page??0)+1));
    return Array.from({length:count},()=>({width,height}));
  }

  function arrange(sheet) {
    const [width,height]=dimensions(sheet);
    if (sheet.background) return (sheet.proofPages || sheet.pages).map(p=>{
      const [a,b]=original(p);
      const [w,h]=sheet.originalSize===false ? [width,height] : [a,b];
      const ratio=Math.min(w/a,h/b);
      const rw=a*ratio/w,rh=b*ratio/h;
      return {width:w,height:h,fit:{x:(1-rw)/2,y:(1-rh)/2,w:rw,h:rh}};
    });
    if (sheet.smartTemplate!==false) {
      const pages=arrangeSmart(sheet,width,height);
      if(sheet.autoFill) fillColumns(sheet.questions.filter(q=>!essay(q) && q.type!=="客观题"),height);
      return pages;
    }
    const cols={"单栏":1,"两栏":2,"三栏":3}[sheet.layout] || 1;
    const colWidth=(width-22-(cols-1)*5)/cols;
    let col=0,page=0,y=32;
    for (const q of sheet.questions) {
      const options=Math.max(2,Math.floor((colWidth-3)/11.4));
      const h=q.type==="客观题" ? 8+6*Math.ceil(q.options.split(",").length/options)
        : Math.min(height-44,9+7*(q.lines||6));
      if (y+h>height-10) {
        if (++col===cols) {page++;col=0;}
        y=32;
      }
      q.region={page,x:(12+col*(colWidth+5))/width,y:y/height,w:colWidth/width,h:h/height};
      y+=h+3;
    }
    if(sheet.autoFill) fillColumns(sheet.questions,height);
    return Array.from({length:page+1},()=>({width,height}));
  }

  // Store regions in scan coordinates. Letterboxing changes the coordinate system.
  function refit(questions,before,after) {
    for (const q of questions) {
      const r=q.region;
      if (!r) continue;
      const a=before[r.page]?.fit,b=after[r.page]?.fit;
      if (!a || !b) {delete q.region;continue;}
      const x=b.x+(r.x-a.x)*b.w/a.w, y=b.y+(r.y-a.y)*b.h/a.h;
      const w=r.w*b.w/a.w, h=r.h*b.h/a.h;
      if (x<-.00001 || y<-.00001 || x+w>1.00001 || y+h>1.00001) delete q.region;
      else Object.assign(r,{x:Math.max(0,x),y:Math.max(0,y),w,h});
    }
  }

  async function upload(file,word=false,mode="") {
    if (!file || file.size>25*1024*1024) throw Error("请选择 25 MB 内的文件");
    const response = await fetch("/api/documents?mode="+mode,{method:"POST",headers:{"Content-Type":word?"application/octet-stream":"application/pdf"},body:file});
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

  function writingArea(q,p) {
    const rows=Math.min(28,Math.max(1,Math.floor(q.lines)||6));
    const grid=/作文|写作/.test(q.qType);
    const columns=Math.max(1,Math.round((q.region.w*p.width-2.8)/7));
    const line=(x1,y1,x2,y2)=>`<line x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%" stroke="#999" stroke-width=".7"/>`;
    let marks="";
    for(let i=grid?0:1;i<=rows;i++) marks+=line(0,i*100/rows,100,i*100/rows);
    if(grid) for(let i=0;i<=columns;i++) marks+=line(i*100/columns,0,i*100/columns,100);
    return `<svg width="100%" height="100%">${marks}</svg>`;
  }

  function block(q,p,smart) {
    const objective=q.type==="客观题";
    if (smart && objective) {
      const opts=q.options.split(",").map((o,i)=>`<span>[${q.qType==="判断题"?["√","×"][i]:esc(o)}]</span>`).join("");
      return `<div class="response obj-line"><b>${q.no}</b> ${opts}</div>`;
    }
    if (smart && /作文|写作/.test(q.qType)) {
      return `<b>${q.no}.（${q.score}分）</b><div class="essay-title">题目：<i></i></div><div class="response">${writingArea(q,p)}</div><div class="essay-marks"><span>600</span><span>800</span></div>`;
    }
    const body=objective ? q.options.split(",").map((o,i)=>`<span>〔${q.qType==="判断题"?["√","×"][i]:esc(o)}〕</span>`).join("") :
      writingArea(q,p);
    const title=smart && !objective ? `${q.no}.（${q.score}分）` : `${q.no}. ${esc(q.qType)}（${q.score} 分）`;
    return `<b>${title}</b><div class="response">${body}</div>`;
  }
  function templateChrome(s,p,i) {
    const cols={"单栏":1,"两栏":2,"三栏":3}[s.layout] || 1;
    const marks=[0,1].flatMap(top=>[0,1].map(left=>`<i class="pos-mark" style="${top?"bottom":"top"}:calc(3.2 * var(--mm));${left?"right":"left"}:calc(3.2 * var(--mm))"></i>`)).join("");
    const mid=Array.from({length:cols-1},(_,k)=>k+1).flatMap(k=>[
      `<i class="pos-mark mid" style="top:calc(3.2 * var(--mm));left:${(k/cols)*100}%"></i>`,
      `<i class="pos-mark mid" style="bottom:calc(3.2 * var(--mm));left:${(k/cols)*100}%"></i>`
    ]).join("");
    const frames=Array.from({length:cols},(_,k)=>`<div class="col-frame" style="left:${(10+k*((p.width-20-(cols-1)*4)/cols+4))/p.width*100}%;width:${((p.width-20-(cols-1)*4)/cols)/p.width*100}%"><em>请在各题目的答题区域内作答，超出黑色矩形边框限定区域的答案无效！</em><small>第${i*cols+k+1}页</small></div>`).join("");
    const obj=s.questions.filter(q=>q.type==="客观题");
    const objTotal=obj.reduce((n,q)=>n+q.score,0);
    const header=i===0?`<div class="exam-header"><strong>${esc(s.name)}</strong><div class="id-row"><label>姓名</label>${"<u></u>".repeat(8)}</div><div class="id-row"><label>准考证号</label>${"<u></u>".repeat(12)}</div><div class="header-tools"><div class="barcode">贴条形码区</div><div class="sample"><b></b>正确填涂<span>贴缺考标识</span></div></div><div class="notes"><b>注意事项</b><p>1.答题前填写姓名、准考证号，并贴好条形码。</p><p>2.选择题用2B铅笔填涂；非选择题用黑色签字笔作答。</p><p>3.在答题区域内作答，超出边框无效。</p><p>4.保持卡面清洁，考试结束一并上交。</p></div>${obj.length?`<div class="vol">第Ⅰ卷共${objTotal}分（请用2B铅笔填涂）</div><div class="vol2">第Ⅱ卷（请在各试题的答题区内作答）</div>`:""}</div>`:"";
    return marks+mid+frames+header;
  }
  function paper(s,p,i,selected) {
    const smart=!s.background && s.smartTemplate!==false;
    const header=s.background?`<img draggable="false" src="${url(s.autoFill && s.fillPages?.[i]?.moves?.length?s.fillId:s.proof||s.background,i)}" style="position:absolute;left:${100*p.fit.x}%;top:${100*p.fit.y}%;width:${100*p.fit.w}%;height:${100*p.fit.h}%">`:
      smart?templateChrome(s,p,i):`<header><strong>${esc(s.name)}</strong><small>班级 __________　姓名 __________　考号 __________________　 第 ${i+1} 页</small></header>`;
    const regions=s.questions.map((q,j)=>{
      const r=q.region;
      if (!r || r.page!==i) return "";
      const draw=!s.background || q.replace;
      return `<div data-index="${j}" class="zone ${draw?"ink":"outline"} ${selected===j?"chosen":""} ${smart&&q.type==="客观题"?"obj":""} ${smart&&/作文|写作/.test(q.qType)?"essay":""}" style="left:${r.x*100}%;top:${r.y*100}%;width:${r.w*100}%;height:${r.h*100}%">${draw?block(q,p,smart):`<em>${q.no}</em>`}</div>`;
    }).join("");
    return `<div class="yy-page ${smart?"smart":""}" style="aspect-ratio:${p.width}/${p.height};--mm:${100/p.width}cqw">${header}${regions}</div>`;
  }

  function open(s,boot,api,toast) {
    let draft=!!(!location.hash.includes("record=1") && s.draft && !s.locked && confirm("此卡有未发布的草稿。继续编辑草稿？取消则打开正式版。"));
    if(draft) Object.assign(s,s.draft);
    const root=document.querySelector("#studio");
    const $=selector=>root.querySelector(selector);
    if (s.background && s.pages?.[0]?.columns) s.layout=layoutName(s.pages);
    const kinds=[...new Set([...types,...boot.questionTypes.map(t=>t.name)])];
    let list=s.questions, selected=0,page=0,dirty=false,zoom=100, pages, clean=!!s.background;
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
      <span class="st-zoom"><span id="zoom-value">100%</span><input id="zoom" type="range" min="80" max="240" step="10" value="100" aria-label="缩放" title="缩放左边内容"><button type="button" id="zoom-reset">默认</button></span>${buttons([["card","导入答题卡"],["source","导入试卷"],["export","导出 PDF"],["print","预览打印"],["draft","保存草稿"],["save","保存答题卡"]])}
      <input type="file" hidden accept=".doc,.docx,.pdf" id="file"></div>
      <div class="st-body"><section class="st-side"><h4>布局设置</h4>
      <div class="st-row"><select aria-label="纸张" id="size"></select>
      <select aria-label="方向" id="direction"><option>纵向</option><option>横向</option></select><span id="measure"></span></div>
      <div class="st-row" id="wordTools" hidden><button id="editText">编辑 Word 文字</button><button id="proof">校准底图</button></div>
      <div id="engine"></div><div class="st-row">
      <select aria-label="每面栏数" id="layout">${options(["单栏","两栏","三栏"],s.layout)}</select></div>
      <div class="fill-control">
        <label for="autoFill">自适应填充<input type="checkbox" role="switch" id="autoFill" aria-describedby="fillHint"></label>
        <small id="fillHint"></small>
      </div>
      <h4>题目设置</h4>
      <datalist id="kinds">${options(kinds)}</datalist>
      <div class="st-row"><input list="kinds" aria-label="新增题型" id="kind" value="单选题"><input type="number" id="count" aria-label="数量" value="1" min="1" max="100"><button id="add">＋ 添加</button></div>
      <div id="stats"></div><div id="items"></div><div id="edit"></div></section>
      <section class="st-view"><div class="st-row">${buttons([["prev","‹"],["next","›"]])}<b id="num"></b>
      <button id="clean">查看原版</button><button id="reference">查看原卷</button><span id="hint"></span></div>
      <div id="desk"></div></section></div><dialog id="modal"></dialog>`;
    const modal=$("#modal");
    function refresh(jump=false,keepFields=false) {
      pages=arrange(s);
      const q=list[selected];
      if (jump && q?.region) page=q.region.page;
      page=Math.max(0,Math.min(page,pages.length-1));
      const format=s.background?(s.proof?"PDF":s.pages[0].kind?"Word":"PDF"):null;
      $("#stats").innerHTML=`共 <b>${list.length} 题</b>　总分 <b>${+list.reduce((n,t)=>n+t.score,0).toFixed(2)}</b>　${format?`底图格式：<b>${format}</b>`:"自动排版"}`;
      $("#items").innerHTML=list.map((t,i)=>`<button data-i="${i}" class="${i===selected?"current":""}">${t.no}${t.inferred?" (推测)":""} · ${esc(t.qType)}　${t.score} 分 ${!t.region?"待框选":""}</button>`).join("") || "添加题目，或从上方导入 Word、PDF";
      const active=$("#items .current"), items=$("#items");
      if(active) {
        const delta=active.getBoundingClientRect().top-items.getBoundingClientRect().top;
        if(delta<0 || delta+active.offsetHeight>items.clientHeight) items.scrollTop+=delta;
      }
      if (!keepFields) $("#edit").innerHTML=q?`<div class="st-row"><label>题号<input data-k="no" type="number" min="1" value="${q.no}"></label>
        <label>题型（可输入）<input data-k="qType" list="kinds" value="${esc(q.qType)}"></label>
        <label>分值<input data-k="score" type="number" min=".1" step=".5" value="${q.score}"></label></div>
        <div class="st-row"><select data-k="type">${options(["客观题","主观题"],q.type)}</select>
        ${q.type==="客观题"?`<label>选项数<input data-k="options" type="number" min="2" max="8" value="${q.options.split(",").length}"></label>
`:
          `<label>作答行数<input data-k="lines" type="number" min="1" max="28" value="${q.lines}"></label>`}</div>
        ${q.qType==="判断题"?"A 表示正确，B 表示错误":""}
        <label>知识点<input data-k="knowledge" value="${esc(q.knowledge)}"></label>
        ${s.background?`<label><input type="checkbox" data-k="replace" ${q.replace?"checked":""}> 覆盖原区域并印刷新题块</label>`:""}
        <div class="st-row">${buttons([["up","上移"],["down","下移"],["del","删除本题"]])}</div>`:"";
      const printed=(s.proofPages || s.pages)?.[page];
      const columns=s.background && printed?.columns;
      $("#layout").value=columns?layoutName([printed]):s.layout;
      $("#num").textContent=s.background && columns>1
        ? `第 ${page+1} / ${pages.length} 面 · 每面 ${columns} 栏`
        : `${page+1} / ${pages.length} 页`;
      $("#reference").hidden=!s.source;
      $("#clean").hidden=!s.background;
      $("#clean").textContent=clean?"编辑题区":"查看原版";
      $("#desk").classList.toggle("original-view",clean);
      const p=pages[page], meta=s.pages?.[0];
      const native=s.background && s.originalSize!==false;
      $("#size").innerHTML=options([...(s.background?["原尺寸"]:[]),...Object.keys(sizes)],native?"原尺寸":s.paperSize);
      $("#direction").value=p.width>p.height?"横向":"纵向";
      $("#direction").disabled=!!native;
      $("#measure").textContent=`${+p.width.toFixed(1)} × ${+p.height.toFixed(1)} mm`;
      $("#autoFill").checked=!!s.autoFill;
      $("#fillHint").textContent=s.autoFill && s.background && !s.fillPages?.[page]?.moves?.length
        ?"本面保留原版，作文不调整。":"按栏分配底部留白，作文不调整。";
      $("#wordTools").hidden=!meta?.kind;
      $("#editText").hidden=meta?.kind!=="docx";
      $("#proof").textContent=s.proof?"取消校准":"校准底图";
      $("#engine").textContent=s.proof?"已使用校准 PDF。文字重新排版后需要再次校准。":
        meta?.engine==="LibreOffice"?"兼容排版 · 请核对浮动框。可用 Word 导出的 PDF 校准。":meta?.engine || "";
      for (const key of ["layout","seal"]) if ($("#"+key)) $("#"+key).disabled=!!s.background;
      $("#hint").textContent=s.background?"选中左侧题目，在底图拖框定位或重画":"点击题块编辑";
      $("#desk").innerHTML=paper(s,pages[page],page,selected);
      $(".yy-page").style.width=zoom+"%";
      if (s.locked) {
        $("#status").textContent="已录入 · 模板锁定";
        for (const el of root.querySelectorAll(".st-side input,.st-side select,#edit button,#title,#blank,#source,#card,#draft,#save,#add,#editText,#proof")) el.disabled=true;
        $("#hint").textContent="已关联答卷，可继续录入";
      } else if (s.background && clean) {
        $("#hint").textContent="原版预览 · 点击编辑题区开始框选";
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
          if (r?.w>.006 && r.h>.005) {
            if(s.fillId && essay(q)) {
              clearFill();
              toast("已还原底图，请在原版上框选作文区域");
            } else q.region=r;
            change();
          }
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
    function clearFill() {
      if(s.fillId) mapRegions(list,pages,s.fillPages,true);
      s.autoFill=false;
      s.fillId=s.fillPages=null;
    }
    $("#autoFill").onchange=async e=>{
      const enabled=e.target.checked;
      if(!enabled) clearFill();
      else if(!s.background) s.autoFill=true;
      else {
        const excluded=[];
        for(const q of list) {
          const r=q.region;
          if(!r || (q.type!=="客观题" && !essay(q))) continue;
          const f=pages[r.page].fit;
          excluded.push({page:r.page,x:(r.x-f.x)/f.w,y:(r.y-f.y)/f.h,w:r.w/f.w,h:r.h/f.h});
        }
        root.inert=true;
        $("#fillHint").textContent="正在按栏调整作答行距…";
        try {
          const res=await fetch("/api/documents/"+(s.proof||s.background)+"/fill",{
            method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({excluded})
          });
          const result=await res.json();
          if(!result.ok) throw Error(result.message);
          s.fillId=result.data.id;
          s.fillPages=result.data.pages;
          s.autoFill=true;
          mapRegions(list,pages,s.fillPages);
        } catch(e) {
          refresh();
          $("#fillHint").textContent=e.message;
          return;
        } finally {root.inert=false;}
      }
      change();refresh();
    };
    $("#size").onchange=()=>{
      s.originalSize=$("#size").value==="原尺寸";
      s.landscape=pages[page].width>pages[page].height;
      if(!s.originalSize) s.paperSize=$("#size").value;
      if(s.background) refit(list,pages,arrange(s));
      change();refresh();
    };
    $("#direction").onchange=()=>{
      s.landscape=$("#direction").value==="横向";
      if(s.background) refit(list,pages,arrange(s));
      change();refresh();
    };
    for (const [key,prop] of [["layout","layout"]])
      $("#"+key).onchange=e=>{s[prop]=key==="seal"?e.target.checked:e.target.value;change();refresh(true);};
    $("#edit").onchange=e=>{
      const q=list[selected], el=e.target,k=el.dataset.k;
      if (!k) return;
      clean=false;
      if (s.fillId && (k==="qType" || k==="type")) clearFill();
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
      refresh(true,["knowledge","score","no","lines"].includes(k));
    };
    $("#clean").onclick=()=>{clean=!clean;refresh();};
    $("#items").onclick=e=>{if(e.target.dataset.i!=null){clean=false;selected=+e.target.dataset.i;refresh(true);}};
    $("#desk").onclick=e=>{
      const zone=e.target.closest(".zone");
      if ((!s.background || s.locked) && zone) {selected=+zone.dataset.index;refresh();}
    };
    const syncZoomLabel=()=>{if($("#zoom-value"))$("#zoom-value").textContent=zoom+"%";};
    $("#zoom").oninput=e=>{zoom=e.target.value;$(".yy-page").style.width=zoom+"%";syncZoomLabel();};
    $("#zoom-reset").onclick=()=>{zoom=100;$("#zoom").value=100;if($("#zoom-value"))$("#zoom-value").textContent="100%";const page=$(".yy-page");if(page)page.style.width="100%";syncZoomLabel();};
    $("#prev").onclick=()=>{page--;refresh();};
    $("#next").onclick=()=>{page++;refresh();};
    $("#add").onclick=()=>{
      const count=+$("#count").value,kind=$("#kind").value.trim();
      if (!kind || !Number.isInteger(count) || count<1 || count>100 || list.length+count>500) return error(Error("填写题型，每次添加 1–100 题，最多 500 题"));
      clean=false;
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
      s.autoFill=false;
      s.fillId=s.fillPages=null;
      s.background=card?doc.id:null;
      s.proof=doc?.proof?.id || null;
      s.proofPages=doc?.proof?.pages || null;
      clean=card;
      s.originalSize=card;
      if(card) {
        const printed=s.proofPages || doc.pages;
        s.layout=layoutName(printed);
        const [w,h]=original(printed[0]);
        s.landscape=w>h;
        const size=Object.keys(sizes).find(key=>Math.abs(sizes[key][0]-Math.min(w,h))<1 && Math.abs(sizes[key][1]-Math.max(w,h))<1);
        if(size) s.paperSize=size;
      }
      s.pages=card?doc.pages:null;
      const source=card?doc.source:doc;
      s.source=source?.id || null;
      s.sourcePages=source?.pages || null;
      s.questions=list=questions;
      if (!card && s.smartTemplate!==false) {
        const hasEssay=questions.some(q=>/作文|写作/.test(q.qType));
        const objectives=questions.filter(q=>q.type==="客观题").length;
        if (hasEssay && objectives>=5) {
          s.paperSize="A3"; s.layout="三栏"; s.landscape=true;
        }
      }
      page=selected=0;
      zoom=100;$("#zoom").value=100;if($("#zoom-value"))$("#zoom-value").textContent="100%";
      $("#desk").scrollTo(0,0);
      change();refresh();
    }
    for(const mode of ["card","source"]) $("#"+mode).onclick=()=>{
      const file=$("#file");
      file.accept=".doc,.docx,.pdf";
      file.value="";
      file.onchange=async()=>{
        if (!file.files.length) return;
        try {
          root.inert=true;$("#status").textContent="正在解析…";
          const chosen=file.files[0];
          if (!/\.(docx?|pdf)$/i.test(chosen.name)) throw Error("请选择 Word 或 PDF 文件");
          const data=await upload(chosen,/\.docx?$/i.test(chosen.name),mode);
          const {questions,card,warnings}=importPlan(data,mode);
          const total=questions.reduce((n,q)=>n+q.score,0);
          const summary=[data.proof?"已匹配配套答题卡，将使用定稿 PDF 版式。":"",
            questions.length?`共 ${questions.length} 题，总分 ${total}，请复核题型、分值和题区。`:"没有可识别的题号，可对照原件手动建题。",
            ...warnings].filter(Boolean).join("\n");
          if (confirm(`${summary}\n使用此文件替换当前草稿？保存后生效。`)) {
            reset(data,card,questions);
            if (!card && !questions.length) $("#reference").click();
          }
        } catch(e){error(e);}
        finally {root.inert=false;$("#status").textContent=dirty?"未保存":draft?"草稿已保存":"已保存";}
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
    $("#draft").onclick=async()=>{
      const {name,background,proof,autoFill,fillId,originalSize,landscape,source,paperSize,layout,secretLine,revision,draftVersion,questions}=s;
      root.inert=true;
      try {
        const r=await api("/api/sheets/"+s.id,{method:"PUT",body:{saveDraft:true,name,background,proof,autoFill,fillId,originalSize,landscape,source,paperSize,layout,secretLine,revision,draftVersion,questions}});
        s.draftVersion=r.data.draftVersion;
        draft=true;dirty=false;
        $("#status").textContent="草稿已保存";toast("已保存草稿，不影响正式阅卷");
      } catch {} finally {root.inert=false;}
    };
    $("#save").onclick=async()=>{
      if (!list.length) return error(Error("请先添加题目"));
      const missing=list.findIndex(q=>s.background && !q.region);
      if (missing!==-1) {
        clean=false;selected=missing;refresh(true);
        return error(Error("请补全第 "+list[missing].no+" 题的题区"));
      }
      if (!confirm("保存会按当前题目重算本考试科目的成绩，确定保存？")) return;
      const {name,background,proof,autoFill,fillId,originalSize,landscape,source,paperSize,layout,secretLine,revision,questions}=s;
      root.inert=true;
      try {
        const result=await api("/api/sheets/"+s.id,{method:"PUT",body:{name,background,proof,autoFill,fillId,originalSize,landscape,source,paperSize,layout,secretLine,revision,draftVersion:s.draftVersion,questions}});
        s.revision=result.data.revision;draft=false;
        dirty=false;$("#status").textContent="已保存";toast("答题卡已保存");
      } catch {} finally {root.inert=false;}
    };
    function replaceBackground(doc) {
      clearFill();
      const previous=pages;
      clean=true;
      s.background=doc.id;
      s.pages=doc.pages;
      s.layout=layoutName(doc.pages);
      s.proof=s.proofPages=null;
      refit(list,previous,arrange(s));
      change();refresh();
    }

    $("#editText").onclick=async()=>{
      try {
        const response=await fetch("/api/documents/"+s.background+"/fields");
        if (!response.ok) throw Error("无法读取 Word 原文");
        const fields=await response.json();
        modal.innerHTML=`<div class="st-row"><h4>编辑 Word 文字</h4>
          <input id="findText" placeholder="查找标题、题号或说明">
          <button id="applyText">重新排版</button><button id="close">取消</button></div>
          <p>直接修改段落文字，保留原有文字框和表格。内容变长可能换行或分页，重新排版后请核对题区和分值。</p>
          <div id="words">${fields.map((f,i)=>`<label><small>${f.key.includes("header")?"页眉":f.key.includes("footer")?"页脚":"正文"} · ${i+1}</small><textarea rows="${Math.min(4,Math.ceil(f.text.length/60)||1)}" maxlength="5000">${esc(f.text)}</textarea></label>`).join("") || "没有可修改的文字段落"}</div>`;
        const inputs=[...modal.querySelectorAll("textarea")];
        $("#findText").oninput=e=>inputs.forEach(t=>t.parentNode.hidden=!t.value.includes(e.target.value));
        $("#close").onclick=()=>modal.close();
        $("#applyText").onclick=async()=>{
          const edits={};
          inputs.forEach((el,i)=>{if(el.value!==fields[i].text) edits[fields[i].key]=el.value;});
          if(!Object.keys(edits).length) return modal.close();
          if (s.proof && !confirm("重新排版将移除校准底图，继续吗？")) return;
          $("#applyText").disabled=true;
          $("#applyText").textContent="排版中…";
          modal.oncancel=e=>e.preventDefault();
          $("#close").disabled=true;
          try {
            const res=await fetch("/api/documents/"+s.background+"/revise",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({edits})});
            const result=await res.json();
            if(!result.ok) throw Error(result.message);
            replaceBackground(result.data);
            modal.close();
            toast("文字已更新，核对版面后请保存");
          } catch(e) {alert(e.message);}
          finally {
            modal.oncancel=null;
            $("#applyText").disabled=$("#close").disabled=false;
            $("#applyText").textContent="重新排版";
          }
        };
        modal.showModal();
      }catch(e){error(e);}
    };
    $("#proof").onclick=()=>{
      if (s.proof) {
        clearFill();
        s.proof=s.proofPages=null;
        refit(list,pages,arrange(s));
        change();refresh();return;
      }
      const input=document.createElement("input");
      input.type="file";input.accept="application/pdf";
      input.onchange=async()=>{
        if (!input.files.length) return;
        root.inert=true;
        try {
          const doc=await upload(input.files[0]);
          if (doc.pages.length!==s.pages.length) throw Error("请使用同一 Word 文档导出的同页数 PDF");
          if (!confirm("使用这份 PDF 作为定稿底图？请重新核对各题位置。")) return;
          clearFill();
          clean=true;s.proof=doc.id;s.proofPages=doc.pages;
          refit(list,pages,arrange(s));
          change();refresh();
        }catch(e){error(e);}finally{root.inert=false;}
      };
      input.click();
    };
    async function pdfAction(preview) {
      const {name,background,proof,autoFill,fillId,originalSize,landscape,paperSize,layout,secretLine,questions}=s;
      const filename=(name||"答题卡").replace(/[\\/:*?"<>|]/g,"_").replace(/\.pdf$/i,"")+".pdf";
      $("#print").disabled=$("#export").disabled=true;
      try {
        // The browser requires the chooser to open during the original click.
        const handle=preview?null:await choosePdf(filename);
        $("#export").textContent="导出中…";
        const response=await fetch("/api/sheet-pdf",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({name,background,proof,autoFill,fillId,originalSize,landscape,paperSize,layout,secretLine,questions})});
        if (!response.ok) throw Error((await response.json()).message);
        const blob=await response.blob();
        if(preview) {
          modal.innerHTML='<div class="st-row"><b>PDF 定稿预览</b><span id="fileInfo"></span><button id="download">另存为 PDF</button><button id="close">关闭</button></div><iframe title="PDF 定稿预览" style="border:none;width:100%;height:73vh"></iframe>';
          $("#fileInfo").textContent=pages.length+" 页 · "+$("#measure").textContent;
          const src=URL.createObjectURL(blob);
          modal.querySelector("iframe").src=src;
          $("#download").onclick=async()=>{
            try {
              const file=await choosePdf(filename);
              await savePdf(blob,filename,file);
              $("#fileInfo").textContent=file?"已保存 "+file.name:"已交给浏览器下载";
            } catch(e) {if(e.name!=="AbortError") alert("保存失败："+e.message);}
          };
          $("#close").onclick=()=>modal.close();
          modal.addEventListener("close",()=>{URL.revokeObjectURL(src);modal.replaceChildren();},{once:true});
          modal.showModal();
        } else {
          await savePdf(blob,filename,handle);
          toast(handle?"已保存 "+handle.name:"浏览器不支持选路径，已使用默认下载方式");
        }
      } catch(e) {if(e.name!=="AbortError") error(e);}
      finally {$("#print").disabled=$("#export").disabled=false;$("#export").textContent="导出 PDF";}
    }
    $("#print").onclick=()=>pdfAction(true);
    $("#export").onclick=()=>pdfAction(false);
    async function recordScans() {
      if (dirty || draft || !s.revision) return error(Error("请先保存正式答题卡"));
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
    if (new URLSearchParams(location.hash.split("?")[1]).get("record")==="1") recordScans();
    if (draft) $("#status").textContent="草稿已保存";
  }
  return {open,crop,detect,importPlan,arrange,refit,sizes,mapRegions,choosePdf,savePdf};
})();
if (typeof module!=="undefined") module.exports=SheetStudio;
