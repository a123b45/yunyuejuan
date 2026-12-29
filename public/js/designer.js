/* Restored answer-sheet designer from the lost 云阅卷平台 editor. */
const SheetDesigner = (() => {
  function toast(msg, type) {
    if (SheetDesigner._toast) return SheetDesigner._toast(msg, type);
  }
  function api(url, options) {
    return SheetDesigner._api(url, options);
  }
  function escAttr(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function escHtml(s) {
    return escAttr(s);
  }
  function isEssaySubject(sheet) {
    var name = String(sheet.subjectName || "");
    return name === "语文" || name === "英语";
  }

  var sheetPageMetrics = { paper: "B4", layout: "两栏", panels: 2, width: 760, height: 1075, padTop: 50, padX: 6, padBottom: 68 };

  function sheetPaperName(v) {
    v = String(v || "");
    return ["A3", "A4", "B4", "B5", "8K"].indexOf(v) >= 0 ? v : "B4";
  }

  function sheetCardLayout(v) {
    return v === "三栏" ? "三栏" : "两栏";
  }

  function sheetLayoutLabel(v) {
    return sheetCardLayout(v) === "三栏" ? "一面三页" : "一面两页";
  }

  function clampMargin(v) {
    return Math.max(0, Math.min(200, Number(v) || 0));
  }

  function pageMarginSaved(sheet, axis) {
    var v = axis === "垂直" ? sheet && sheet.pageMarginV : sheet && sheet.pageMarginH;
    if (v !== undefined && v !== null && v !== "") return clampMargin(v);
    var legacy = sheet && sheet.pageMargin !== undefined && sheet.pageMargin !== null && sheet.pageMargin !== ""
      ? clampMargin(sheet.pageMargin)
      : null;
    if (legacy !== null && ((sheet.pageMarginAxis === "垂直") === (axis === "垂直"))) return legacy;
    return null;
  }

  function sheetDefaultPadTop(sheet) {
    var paper = sheetPaperName(sheet && sheet.paperSize);
    var mmH = paper === "B4" ? 364 : paper === "B5" ? 257 : paper === "8K" ? 270 : 297;
    var height = Math.round(mmH * 760 / 210);
    return Math.max(28, Math.round(50 * height / 1075));
  }

  function pageMarginValue(sheet, axis) {
    var v = pageMarginSaved(sheet, axis);
    if (v !== null) return v;
    return axis === "垂直" ? sheetDefaultPadTop(sheet) : 6;
  }

  function sheetPageSpec(sheet) {
    var paper = sheetPaperName(sheet && sheet.paperSize);
    var layout = sheetCardLayout(sheet && sheet.layout);
    var panels = 1;
    var mmW = 210;
    var mmH = 297;
    if (paper === "A3") {
      mmW = 420;
      mmH = 297;
      panels = layout === "三栏" ? 3 : 2;
    } else if (paper === "8K") {
      mmW = 390;
      mmH = 270;
      panels = layout === "三栏" ? 3 : 2;
    } else if (paper === "B4") {
      mmW = 257;
      mmH = 364;
      panels = 1;
    } else if (paper === "B5") {
      mmW = 182;
      mmH = 257;
      panels = 1;
    }
    var pxPerMm = 760 / 210;
    var width = Math.round((mmW / panels) * pxPerMm);
    var height = Math.round(mmH * pxPerMm);
    var padTop = Math.max(28, Math.round(50 * height / 1075));
    var padX = 6;
    var padBottom = Math.max(36, Math.round(68 * height / 1075));
    var savedH = pageMarginSaved(sheet, "水平");
    var savedV = pageMarginSaved(sheet, "垂直");
    if (savedH !== null) padX = savedH;
    if (savedV !== null) { padTop = savedV; padBottom = savedV; }
    return {
      paper: paper,
      layout: layout,
      panels: panels,
      width: width,
      height: height,
      padTop: padTop,
      padX: padX,
      padBottom: padBottom
    };
  }

  function applySheetPageMetrics(sheet) {
    sheetPageMetrics = sheetPageSpec(sheet);
    return sheetPageMetrics;
  }

  function isChineseEssay(sheet, q) {
    return !!(sheet && sheet.subjectName === "语文" && q && String(q.qType || "").indexOf("作文") >= 0);
  }

  function chineseEssayCols(q) {
    var n = Number(q && q.itemCols) || 0;
    if (n >= 8 && n <= 40) return Math.round(n);
    return 17;
  }

  function chineseEssayChunks(q, lastPage) {
    var rows = chineseEssayRows(q);
    if (rows === 71) return [23, 24, 24];
    var chunks = [];
    var left = rows;
    var first = true;
    while (left > 0) {
      var take = Math.min(left, chineseEssayChunkRows(q, first));
      chunks.push(take);
      left -= take;
      first = false;
    }
    if (chunks.length > 3 && rows <= 71) {
      var firstRows = Math.max(4, Math.ceil(rows / 3) - 1);
      var rest = rows - firstRows;
      var mid = Math.ceil(rest / 2);
      chunks = [firstRows, mid, rest - mid];
    }
    if (lastPage && chunks.length) chunks[chunks.length - 1] = chunks[chunks.length - 1];
    return chunks;
  }

  function chineseEssayPageColsList(q) {
    var pages = chineseEssayChunks(q).length;
    var stored = Array.isArray(q && q.essayPageCols) ? q.essayPageCols : [];
    var base = chineseEssayCols(q);
    var wordEssay = chineseEssayRows(q) === 71 && (base === 17 || Number(stored[0]) === 17);
    var out = [];
    for (var i = 0; i < pages; i++) {
      var n = Number(stored[i]);
      if (n >= 8 && n <= 40) out.push(Math.round(n));
      else if (wordEssay) out.push(i === 0 ? 17 : 16);
      else out.push(base);
    }
    return out;
  }

  function chineseEssayPageIndex(q) {
    if (q && q.essayPage != null && q.essayPage !== "") return Math.max(0, Number(q.essayPage) || 0);
    var from = q && q.pageFrom || 0;
    var chunks = chineseEssayChunks(q);
    var start = 0;
    for (var i = 0; i < chunks.length; i++) {
      if (from < start + chunks[i]) return i;
      start += chunks[i];
    }
    return Math.max(0, chunks.length - 1);
  }

  function chineseEssayPageCols(q) {
    var list = chineseEssayPageColsList(q);
    return list[chineseEssayPageIndex(q)] || chineseEssayCols(q);
  }

  function chineseEssayWordMarks(q) {
    var cols = chineseEssayPageColsList(q);
    return chineseEssayRows(q) === 71 && cols[0] === 17 && cols[1] === 16 && cols[2] === 16;
  }

  function essayPageColsHtml(q, cls) {
    return '<span class="q-essay-page-cols" id="' + (cls === "edit-essay-page-col" ? "edit-essay-page-cols" : (cls === "add-essay-page-col" ? "add-essay-page-cols" : "")) + '">' + chineseEssayPageColsList(q).map(function (n, i) {
      return '<label>第' + (i + 1) + '页每行</label><input class="form-control input-sm q-gen-no ' + cls + '" data-page="' + i + '" value="' + n + '"><span>格</span>';
    }).join("") + "</span>";
  }

  function parseEssayPageCols(raw) {
    try {
      var list = JSON.parse(raw || "[]");
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function readEssayPageCols($root, cls, q) {
    var list = chineseEssayPageColsList(q);
    $root.find("." + cls).each(function () {
      var i = Number($(this).attr("data-page"));
      if (i >= 0 && i < list.length) list[i] = clampNum($(this).val(), 8, 40, list[i]);
    });
    return list;
  }

  function chineseEssayRows(q) {
    var n = Number(q && q.lineCount) || 0;
    if (n > 0) return Math.min(n, 120);
    return 71;
  }

  function chineseEssayChunkRows(q, first) {
    var cell = 652 / chineseEssayCols(q);
    var pitch = cell + 6;
    var chrome = (first ? 110 : 20) + 48;
    return Math.max(4, Math.floor((930 - chrome) / pitch));
  }

  function chineseEssayPageBudget(first, last) {
    var spec = sheetPageMetrics || sheetPageSpec();
    var inner = spec.height - spec.padTop - spec.padBottom;
    var top = first ? 0 : 4;
    var chrome = (first ? 70 : 8) + 12;
    var plus = last ? 42 : 0;
    return inner - 78 - top - chrome - plus;
  }

  function sheetTwipPx(twip) {
    return (Number(twip) || 0) / 1440 * 25.4 * (760 / 210);
  }

  function chineseEssayWordSpec() {
    if (!sheetPageMetrics || sheetPageMetrics.paper !== "A3") return null;
    return {
      rowH: Math.round(sheetTwipPx(460)),
      gap: Math.round(sheetTwipPx(115)),
      tableW: Math.round(sheetTwipPx(6805))
    };
  }

  function chineseEssayRowHeight(q, first, last) {
    var word = chineseEssayWordSpec();
    if (word) return word.rowH;
    var from = q.pageFrom || 0;
    var to = q.pageTo != null ? q.pageTo : chineseEssayRows(q);
    var n = Math.max(1, to - from);
    var gap = 4;
    return Math.max(22, Math.floor((chineseEssayPageBudget(first, last) - Math.max(0, n - 1) * gap) / n));
  }

  function essayDefaultLines(sheet, kind) {
    if (kind !== "作文题") return 6;
    return sheet && sheet.subjectName === "语文" ? 71 : 12;
  }

  function chineseEssayHtml(q) {
    var rows = chineseEssayRows(q);
    var cols = chineseEssayPageCols(q);
    var from = q.pageFrom || 0;
    var to = q.pageTo != null ? q.pageTo : rows;
    var firstEssay = !q.continued;
    var lastEssay = !!q.essayLast;
    var fitRows = chineseEssayRows(q) <= 71;
    var word = chineseEssayWordSpec();
    var rowH = fitRows ? chineseEssayRowHeight(q, firstEssay, lastEssay) : 0;
    var html = '<div class="cn-essay' + (fitRows ? " cn-essay-fit" : "") + (word ? " cn-essay-word" : "") + '" style="--essay-cols:' + cols + (fitRows ? ";--essay-row-h:" + rowH + "px" : "") + (word ? ";--essay-gap:" + word.gap + "px;--essay-table-w:" + word.tableW + "px" : "") + '">';
    if (!q.continued) {
      if (!q.hideQuestion) html += '<div class="cn-essay-head"><b>' + q.no + '.</b><span>（' + (Number(q.score) || 0) + '分）</span></div>';
      html += '<div class="cn-essay-title"><span class="cn-essay-label">题目：</span><i></i><span class="cn-essay-label cn-essay-label-spacer" aria-hidden="true">题目：</span></div>';
    }
    if (q.showLines !== false) {
      html += '<div class="cn-essay-grid">';
      var pageCols = chineseEssayPageColsList(q);
      var chunks = chineseEssayChunks(q);
      var count = 0;
      var cursor = 0;
      for (var p = 0; p < chunks.length && cursor < from; p++) {
        var take = Math.min(chunks[p], from - cursor);
        count += take * (pageCols[p] || cols);
        cursor += take;
      }
      var endedWithSeparator = false;
      for (var r = from; r < to; r++) {
        html += '<div class="cn-essay-row">';
        for (var c = 0; c < cols; c++) html += "<i></i>";
        html += "</div>";
        count += cols;
        var mark = "";
        var markCls = "";
        var markStyle = "";
        if (chineseEssayWordMarks(q)) {
          if (r === 37) { mark = "600"; markCls = " cn-essay-mark-600"; markStyle = ' style="padding-left:calc(100% * 7 / ' + cols + ')"'; }
          else if (r === 49) { mark = "800"; markCls = " cn-essay-mark-800"; }
        } else if (count - cols < 600 && count >= 600) mark = "600";
        else if (count - cols < 800 && count >= 800) mark = "800";
        if (mark) {
          html += '<div class="cn-essay-mark' + markCls + (fitRows ? " fit" : "") + '"' + markStyle + ">" + mark + "</div>";
          endedWithSeparator = true;
        } else if (r < to - 1 || to < rows) {
          html += '<div class="cn-essay-gap' + (fitRows ? " fit" : "") + '"></div>';
          endedWithSeparator = true;
        } else {
          endedWithSeparator = false;
        }
      }
      if (!endedWithSeparator) html += '<div class="cn-essay-gap cn-essay-bottom' + (fitRows ? " fit" : "") + '"></div>';
      html += "</div>";
    }
    return html + "</div>";
  }

  function normalizeQuestionMajor(q) {
    if (q && q.qType === "填空题") q.type = "主观题";
    return q;
  }

  function questionKindLabel(q) {
    if (q.qType === "选择题") return "选择题（" + (q.choiceMode === "多选" ? "多选" : "单选") + "）";
    return q.qType || q.type || "";
  }

  function qPageIcon() {
    return '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><rect x="5.2" y="1.6" width="8.2" height="10.2" rx="1.1" fill="none" stroke="#fff" stroke-width="1.4"/><rect x="2.6" y="4.2" width="8.2" height="10.2" rx="1.1" fill="#165DFF" stroke="#fff" stroke-width="1.4"/></svg>';
  }

  function qHoverBar(no, withPage) {
    return '<span class="q-hover-bar"><a class="btn-q-edit" data-no="' + no + '" title="设置">⚙</a>' +
      (withPage === false ? "" : '<a class="btn-q-page" data-no="' + no + '" title="换页">' + qPageIcon() + "</a>") +
      '<a class="btn-q-del" data-no="' + no + '">×</a></span>';
  }

  function qSubPageBar(no, subIndex) {
    return '<span class="q-hover-bar q-sub-hover"><a class="btn-q-edit" data-no="' + no + '" title="设置">⚙</a>' +
      '<a class="btn-q-page" data-no="' + no + '" data-sub="' + subIndex + '" title="换页">' + qPageIcon() + "</a>" +
      '<a class="btn-q-del" data-no="' + no + '">×</a></span>';
  }

  function storedParentNoStyle(q) {
    var v = q && q.parentNoStyle;
    if (v === "隐藏" || v === "并行" || v === "另开") return v;
    if (q && q.hideParentNo) return "隐藏";
    return "";
  }

  function parentNoStyleName(q, compact) {
    var v = storedParentNoStyle(q);
    if (v) return v;
    if (q && answerSubs(q).length) return "另开";
    return compact ? "并行" : "另开";
  }

  function parentNoStyleSelect(style, cls, id) {
    return '<label>大题题号样式</label><select class="form-control input-sm' + (cls ? " " + cls : "") + '"' + (id ? ' id="' + id + '"' : "") + ">" +
      '<option' + (style === "隐藏" ? " selected" : "") + ">隐藏</option>" +
      '<option' + (style !== "隐藏" && style !== "并行" ? " selected" : "") + ">另开</option>" +
      '<option' + (style === "并行" ? " selected" : "") + ">并行</option></select>";
  }

  function optionLetters(q) {
    if ((q && q.qType) === "判断题") {
      if (q.optionStyle === "对错") return ["对", "错"];
      if (q.optionStyle === "TF") return ["T", "F"];
      if (q.optionStyle === "AB") return ["A", "B"];
      return ["√", "×"];
    }
    var count = Math.max(2, Math.min(8, Number(q.optionCount) || 4));
    var lower = q.optionStyle === "小写字母";
    var letters = [];
    for (var i = 0; i < count; i++) letters.push(String.fromCharCode((lower ? 97 : 65) + i));
    return letters;
  }

  function clampNum(v, min, max, fallback) {
    var n = Number(v);
    if (!n && n !== 0) n = fallback;
    return Math.max(min, Math.min(max, n));
  }

  function freeNum(v, fallback) {
    if (v === undefined || v === null || v === "") return fallback;
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    return n;
  }

  function choiceItemPos(v) {
    return freeNum(v, 50);
  }

  function choiceGapPx(v) {
    return freeNum(v, 6);
  }

  function answerLineStyle(v) {
    return v === "紧凑" ? "紧凑" : "开放";
  }

  function sheetPageFill(v) {
    return v === true || v === "true" || v === 1 || v === "1";
  }

  function sheetDoneOn(v) {
    return v === true || v === "true" || v === 1 || v === "1";
  }

  function sheetColorName(v) {
    return v === "粉红" ? "粉红" : "白色";
  }

  function fillStyleName(v) {
    return v === "方块" ? "方块" : "括号";
  }

  function headerStyleName(v) {
    if (v === "左中右" || v === "手写条码" || v === "样例条码") return v;
    return "左右";
  }

  function sheetFillStyle(sheet) {
    return fillStyleName(sheet && sheet.fillStyle);
  }

  function sheetHeaderStyle(sheet) {
    if (sheet && (sheet.headerStyle === "左中右" || sheet.fillStyle === "左中右")) return "左中右";
    if (sheet && (sheet.headerStyle === "手写条码" || sheet.headerStyle === "样例条码")) return sheet.headerStyle;
    return "左右";
  }

  function cornerMarkName(v) {
    if (v === "竖块" || v === "横块") return v;
    return "无";
  }

  function fillAreaStyleValue(sheet) {
    var header = sheetHeaderStyle(sheet);
    if (header === "左中右" || header === "手写条码" || header === "样例条码") return header;
    return examNoModeName(sheet && sheet.examNoMode);
  }

  function cornerMarkCount(sheet) {
    var kind = cornerMarkName(sheet && sheet.cornerMark);
    var fallback = kind === "竖块" ? 52 : 4;
    var n = Math.round(freeNum(sheet && sheet.cornerMarkCount, fallback));
    if (n < 0) n = 0;
    if (n > 120) n = 120;
    return n;
  }

  function cornerRowHtml(tag, n, edge) {
    if (!n) return "";
    var ticks = "";
    for (var i = 0; i < n; i++) ticks += "<" + tag + "></" + tag + ">";
    var single = n === 1 ? " is-single" : "";
    return '<div class="align-dense ' + edge + single + '">' + ticks + "</div>";
  }

  function cornerMarkHtml(sheet) {
    var kind = cornerMarkName(sheet && sheet.cornerMark);
    if (kind === "无") return "";
    var n = cornerMarkCount(sheet);
    if (!n) return "";
    var tag = kind === "竖块" ? "i" : "b";
    var topN = Math.ceil(n / 2);
    var botN = Math.floor(n / 2);
    var cls = kind === "竖块" ? "align-vert" : "align-horiz";
    return '<div class="asheet-align ' + cls + '">' + cornerRowHtml(tag, topN, "top") + cornerRowHtml(tag, botN, "bottom") + "</div>";
  }

    function sheetBlankPanelHtml(sheet) {
    // Truly blank A3 panel: no fake footer like 「第2页（共1页）」
    var spec = applySheetPageMetrics(sheet);
    var color = sheetColorName(sheet.sheetColor) === "白色" ? " white" : "";
    var red = sheet.redCard ? " red" : "";
    return '<div class="asheet-page asheet-blank-panel"><div class="asheet' + color + red + ' paper-blank" style="--sheet-page-w:' +
      spec.width + 'px;--sheet-page-h:' + spec.height + 'px;--sheet-pad-top:' + spec.padTop +
      'px;--sheet-pad-x:' + spec.padX + 'px;--sheet-pad-bottom:' + spec.padBottom + 'px">' +
      '<div class="asheet-main"><div class="asheet-body"></div></div></div></div>';
  }
  function examNoModeName(v) {
    if (v === "粘贴" || v === "填涂与粘贴") return v;
    return "填涂";
  }

  function sheetHeadHtml(sheet, fill, barcode) {
    if (sheetHeaderStyle(sheet) === "左中右") {
      var digits = Number(sheet.examNoDigits) || 8;
      var boxes = "";
      for (var i = 0; i < digits; i++) boxes += "<i></i>";
      var examTitle = sheet.sheetTitle || sheet.examName || sheet.name || "答题卡";
      var subTitle = (sheet.subjectName || "") + "答题卡" + (sheet.abPaper ? "　A卷" : "");
      return '<h2 class="asheet-title-lcr"><span>' + examTitle + "</span><span>" + subTitle + "</span></h2>" +
        '<div class="asheet-head asheet-head-lcr">' +
          '<div class="asheet-lcr-left">' +
            '<div class="asheet-name-line"><span>姓　名</span><b></b></div>' +
            '<div class="asheet-no-label">学生编号</div>' +
            '<div class="asheet-no-boxes">' + boxes + "</div>" +
            '<div class="asheet-absent-box"><span>缺席标识</span><i></i></div>' +
          "</div>" +
          '<div class="asheet-notice asheet-lcr-mid"><em>注意事项</em><div>' +
            "<p>1.选择题必须使用2B铅笔填涂；非选择题必须使用黑色签字笔答题，字体工整，简洁清楚。</p>" +
            "<p>2.须按题号顺序在各题目的答题区域内作答，超出答题区域书写的答案无效。</p>" +
            '<div class="asheet-fill-sample"><span>填涂样例</span><span>正确填涂 <i></i></span></div>' +
          "</div></div>" +
          '<div class="asheet-lcr-right">' +
            '<div class="asheet-lcr-meta"><span>班级</span><span>姓名：</span></div>' +
            '<div class="asheet-barcode asheet-lcr-code"><b>条码粘贴区</b><div class="asheet-barcode-box">贴条码区</div></div>' +
            '<div class="asheet-lcr-no"></div>' +
            '<div class="asheet-lcr-meta"><span>考场：</span><span>座位号：</span></div>' +
          "</div>" +
        "</div>";
    }
    if (sheetHeaderStyle(sheet) === "样例条码") {
      var sampleDigits = Number(sheet.examNoDigits) || 8;
      var sampleBoxes = "";
      for (var n = 0; n < sampleDigits; n++) sampleBoxes += "<i></i>";
      var sampleTitle = sheet.sheetTitle || sheet.examName || sheet.name || "答题卡";
      if (sheet.subjectName && sampleTitle.indexOf(sheet.subjectName) < 0) sampleTitle += sheet.subjectName;
      if (sampleTitle.indexOf("答题卡") < 0) sampleTitle += "答题卡";
      if (sheet.abPaper) sampleTitle += "　A卷";
      return '<div class="asheet-head-sample">' +
        '<h2 class="asheet-sample-title">' + escHtml(sampleTitle) + "</h2>" +
        '<div class="asheet-sample-body">' +
          '<div class="asheet-sample-left">' +
            '<div class="asheet-sample-name"><span><i>姓</i><i>名</i></span><b></b></div>' +
            '<div class="asheet-sample-no"><span><i>准</i><i>考</i><i>证</i><i>号</i></span><div class="asheet-no-boxes">' + sampleBoxes + "</div></div>" +
            '<div class="asheet-sample-marks">' +
              '<div class="asheet-sample-fill"><div class="fill-sample-title">填涂样例</div><div class="fill-sample-ok"><span>正确填涂</span><i></i></div></div>' +
              '<div class="asheet-sample-absent">贴缺考标识</div>' +
            "</div>" +
          "</div>" +
          '<div class="asheet-sample-right">' +
            '<div class="asheet-sample-code">贴条形码区</div>' +
            '<div class="asheet-sample-forbid"><span>考生禁填！由监考老师填写。</span><i></i></div>' +
          "</div>" +
        "</div>" +
        '<div class="asheet-sample-notice"><em>注意事项</em><div>' +
          "<p>1.答题前，考生先将自己的姓名、准考证号填写清楚，并认真核准条形码上的姓名、准考证号，在规定的位置贴好条形码。</p>" +
          "<p>2.选择题必须使用2B铅笔填涂；非选择题必须使用签字笔或钢笔答题；字体工整、笔迹清楚。</p>" +
          "<p>3.请按题号顺序在各题目的答题区域内作答，超出答题区域书写的答案无效；在试题卷、草稿纸上答题无效。</p>" +
          "<p>4.保持卡面清洁，不要折叠，不要弄破。考试结束后，请将答题卡、试题卷一并上交。</p>" +
        "</div></div>" +
      "</div>";
    }
    if (sheetHeaderStyle(sheet) === "手写条码") {
      var handTitle = sheet.sheetTitle || sheet.examName || sheet.name || "答题卡";
      return '<div class="asheet-head-hand">' +
        '<div class="asheet-hand-title">' + handTitle + (sheet.abPaper ? "　A卷" : "") + "</div>" +
        '<div class="asheet-hand-card">答题卡</div>' +
        '<div class="asheet-hand-row">' +
          '<div class="asheet-hand-left">' +
            '<div class="asheet-hand-line"><span>姓　　名：</span><b></b></div>' +
            '<div class="asheet-hand-line"><span>准考证号：</span><b></b></div>' +
          "</div>" +
          '<div class="asheet-hand-code">贴条形码区</div>' +
        "</div>" +
      "</div>";
    }
    return "<h2>" + escHtml(sheet.sheetTitle || sheet.name || "答题卡") + (sheet.abPaper ? "　A卷" : "") + "</h2>" +
      '<div class="asheet-head">' +
        '<div class="asheet-notice"><b>注意事项</b><p>1. 答题前，考生先将自己的姓名、班级、考场、座号填写清楚。</p><p>2. 客观题必须使用2B铅笔填涂，修改时用橡皮擦干净。</p><p>3. 主观题必须使用黑色签字笔书写。</p><p>4. 保持卡面清洁，不要折叠、弄破。</p>' +

        "</div>" +
        '<div class="asheet-idbox">' + barcode + fill +
          '<div class="asheet-absent"><span>缺考标记</span><span>考生禁填</span></div>' +
        "</div>" +
      "</div>";
  }

  function choiceBubbleHtml(q, sheet) {
    var square = sheetFillStyle(sheet) === "方块";
    var letters = optionLetters(q);
    var vGap = freeNum(sheet.choiceOptionVGap, 0);
    var span = Math.max(0, letters.length - 1) * vGap;
    var pad = "";
    if (span > 0) pad = ' style="padding-bottom:' + span + 'px"';
    else if (span < 0) pad = ' style="padding-top:' + (-span) + 'px"';
    var bubbles = letters.map(function (x, i) {
      var shift = i && vGap ? ' style="transform:translateY(' + (i * vGap) + 'px)"' : "";
      return '<span class="bubble"' + shift + ">" + (square ? x : "[" + x + "]") + "</span>";
    }).join("");
    return '<span class="choice-options"' + pad + ">" + bubbles + "</span>";
  }

  function subStyleName(v) {
    return v === "(1)" || v === "(1)." ? "(1)" : "1.";
  }

  function defaultSubNo(style, i) {
    return subStyleName(style) === "(1)" ? "(" + i + ")" : i + ".";
  }

  function plainSubNo(style, no) {
    var cur = no != null ? String(no).trim() : "";
    if (subStyleName(style) === "(1)" && /^\(\d+\)\.$/.test(cur)) return cur.slice(0, -1);
    return cur;
  }

  function answerSubLabel(style, i, sub) {
    var custom = plainSubNo(style, sub && sub.no);
    return custom || defaultSubNo(style, i);
  }

  function restyleSubNos(subs, fromStyle, toStyle) {
    return (subs || []).map(function (sub, i) {
      var cur = plainSubNo(fromStyle, sub && sub.no);
      var next = Object.assign({}, sub);
      if (!cur || cur === defaultSubNo(fromStyle, i + 1) || cur === defaultSubNo(toStyle, i + 1)) next.no = defaultSubNo(toStyle, i + 1);
      else next.no = cur;
      return next;
    });
  }

  function splitParentScore(total, n, i) {
    var score = Number(total);
    if (!n) return 4;
    if (!isFinite(score) || score < 0) return 4;
    var base = Math.floor(score / n);
    var rem = score - base * n;
    return base + (i < rem ? 1 : 0);
  }

  function answerSubs(q) {
    var n = clampNum(q && q.subCount, 0, 12, 0);
    var src = Array.isArray(q && q.subs) ? q.subs : [];
    var fallback = clampNum(q && q.lineCount, 1, 30, 6);
    var style = subStyleName(q && q.subStyle);
    var out = [];
    for (var i = 0; i < n; i++) {
      var hasScore = src[i] && src[i].score !== undefined && src[i].score !== null && src[i].score !== "";
      var rawNo = plainSubNo(style, src[i] && src[i].no);
      out.push({
        no: rawNo || defaultSubNo(style, i + 1),
        lineCount: clampNum(src[i] && src[i].lineCount, 1, 30, fallback),
        score: hasScore ? clampNum(src[i].score, 0, 100, 4) : splitParentScore(q && q.score, n, i),
        pageBreak: !!(src[i] && src[i].pageBreak)
      });
    }
    return out;
  }

  function answerSubScoreTotal(subs) {
    return (subs || []).reduce(function (n, sub) { return n + (Number(sub.score) || 0); }, 0);
  }

  function parseAnswerSubs(raw) {
    try {
      var list = JSON.parse(raw || "[]");
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function answerSubLinesHtml(item, cls) {
    var subs = answerSubs(item);
    if (!subs.length) return "";
    var style = subStyleName(item.subStyle);
    var noCls = cls.replace("lines", "no");
    return '<details class="q-subs-more"><summary>小题行数已按答案自动生成（共 ' + subs.length + ' 小题，' + subs.reduce(function (n, s) { return n + (Number(s.lineCount) || 0); }, 0) + ' 行），需要时展开调整</summary><div class="q-answer-subs">' + subs.map(function (sub, i) {
      return '<span class="q-answer-sub"><input class="form-control input-sm q-sub-no ' + noCls + '" value="' + escAttr(answerSubLabel(style, i + 1, sub)) + '">' +
        '<input class="form-control input-sm q-gen-no ' + cls + '" value="' + sub.lineCount + '"><span>行</span>' +
        '<input class="form-control input-sm q-gen-no ' + cls.replace("lines", "score") + '" value="' + sub.score + '"><span>分</span></span>';
    }).join("") + "</div></details>";
  }

  function readAnswerSubs($root, cls) {
    var scoreCls = cls.replace("lines", "score");
    var noCls = cls.replace("lines", "no");
    var subs = [];
    $root.find("." + cls).each(function (i) {
      var $score = $root.find("." + scoreCls).eq(i);
      var $no = $root.find("." + noCls).eq(i);
      subs.push({
        no: $no.length ? String($no.val() || "").trim() : "",
        lineCount: clampNum($(this).val(), 1, 30, 6),
        score: $score.length ? clampNum($score.val(), 0, 100, 4) : 4
      });
    });
    return subs;
  }

  function fillBlankSpec(q) {
    var blanks = clampNum(q.blankCount, 1, 20, 1);
    var perRow = clampNum(q.blanksPerRow, 1, 8, (q.layout === "每行两空" ? 1 : 1));
    var lines = 1;
    var rows = clampNum(q.blankRows, 1, 24, Math.ceil(blanks / perRow));
    return { blanks: blanks, perRow: perRow, lines: lines, rows: rows };
  }

  function fillBlankHtml(q) {
    var spec = fillBlankSpec(q);
    var html = '<div class="blank-slots">';
    var left = spec.blanks;
    while (left > 0) {
      var take = Math.min(spec.perRow, left);
      html += '<div class="blank-row">';
      for (var i = 0; i < take; i++) {
        html += '<span class="fill-blank-stack">';
        for (var r = 0; r < spec.lines; r++) html += '<i class="fill-blank"></i>';
        html += "</span>";
      }
      html += "</div>";
      left -= take;
    }
    return html + "</div>";
  }

  function fillBlankScore(value, fallback) {
    var n = Number(value);
    return isFinite(n) && n >= 0 ? n : fallback;
  }

  function fillPartFallbackScore(q) {
    var blanks = 1;
    if (q && q.fillCustom && Array.isArray(q.fillParts) && q.fillParts.length) {
      blanks = q.fillParts.reduce(function (n, part) { return n + clampNum(part && part.blanks, 1, 8, 1); }, 0) || 1;
    } else {
      blanks = clampNum(q && q.blankCount, 1, 20, 1);
    }
    var total = Number(q && q.score);
    if (!isFinite(total) || total < 0) return 5;
    return blanks ? total / blanks : 5;
  }

  function fillPartScores(part, blanks, fallback) {
    var src = part && Array.isArray(part.scores) ? part.scores : [];
    var scores = [];
    for (var i = 0; i < blanks; i++) scores.push(fillBlankScore(src[i], fallback));
    return scores;
  }

  function fillParts(q, fallbackScore) {
    var src = Array.isArray(q && q.fillParts) ? q.fillParts : [];
    var fallback = fallbackScore != null ? fallbackScore : fillPartFallbackScore(q);
    var out = [];
    for (var i = 0; i < src.length && out.length < 12; i++) {
      var blanks = clampNum(src[i] && src[i].blanks, 1, 8, 1);
      out.push({
        prefix: src[i] && src[i].prefix != null ? String(src[i].prefix) : "",
        blanks: blanks,
        scores: fillPartScores(src[i], blanks, fallback),
        joiner: src[i] && src[i].joiner != null ? String(src[i].joiner) : "",
        extraLines: clampNum(src[i] && src[i].extraLines, 0, 12, 0),
        gridCount: clampNum(src[i] && src[i].gridCount, 1, 30, 1),
        blankStyle: src[i] && src[i].blankStyle === "方格" ? "方格" : "横线",
        prefixMode: src[i] && src[i].prefixMode === "另开" ? "另开" : "并行"
      });
    }
    return out;
  }

  function fillPartBlankTotal(parts) {
    return (parts || []).reduce(function (n, part) { return n + clampNum(part && part.blanks, 1, 8, 1); }, 0);
  }

  function fillPartScoreTotal(parts) {
    return (parts || []).reduce(function (n, part) {
      return n + fillPartScores(part, clampNum(part && part.blanks, 1, 8, 1), 0).reduce(function (sum, score) { return sum + score; }, 0);
    }, 0);
  }

  function fillPartScoreHtml(scores) {
    return '<label>，分：</label>' + (scores || []).map(function (score) {
      return '<input class="form-control input-sm q-gen-no q-fill-part-score" value="' + score + '">';
    }).join("");
  }

  function fillPartPreviewHtml(part) {
    var blanks = clampNum(part && part.blanks, 1, 8, 1);
    var extra = clampNum(part && part.extraLines, 0, 12, 0);
    var box = part && part.blankStyle === "方格";
    var gridCount = clampNum(part && part.gridCount, 1, 30, 1);
    var prefix = escHtml(part && part.prefix || "");
    var joiner = escHtml(part && part.joiner || "");
    var blankHtml = "";
    if (box) {
      for (var b = 0; b < blanks; b++) {
        if (b > 0 && part && part.joiner) blankHtml += joiner;
        for (var g = 0; g < gridCount; g++) blankHtml += '<i class="q-fill-preview-box"></i>';
      }
    } else {
      for (var b2 = 0; b2 < blanks; b2++) {
        if (b2 > 0 && part && part.joiner) blankHtml += joiner;
        blankHtml += "______";
      }
    }
    var lineCls = "q-fill-part-preview-line" + (box ? " q-fill-part-preview-boxes" : "");
    var html = "";
    if (part && part.prefixMode === "另开" && prefix) {
      html += '<div class="q-fill-part-preview-line">示例：' + prefix + "</div>";
      html += '<div class="' + lineCls + '">' + blankHtml + "</div>";
    } else {
      html += '<div class="' + lineCls + '">示例：' + prefix + (blankHtml || (box ? "□" : "______")) + "</div>";
    }
    if (!box) for (var e = 0; e < extra; e++) html += '<div class="q-fill-part-preview-extra"></div>';
    return html;
  }

  function fillPartRowHtml(part) {
    var blanks = clampNum(part && part.blanks, 1, 8, 1);
    var scores = fillPartScores(part, blanks, 5);
    var preview = {
      prefix: part && part.prefix || "",
      blanks: blanks,
      joiner: part && part.joiner || "",
      extraLines: part && part.extraLines || 0,
      gridCount: clampNum(part && part.gridCount, 1, 30, 1),
      blankStyle: part && part.blankStyle === "方格" ? "方格" : "横线",
      prefixMode: part && part.prefixMode === "另开" ? "另开" : "并行"
    };
    var box = preview.blankStyle === "方格";
    return '<div class="q-fill-part' + (blanks >= 2 ? " multi" : "") + '"><div class="q-fill-part-line">' +
      '<label>填空</label><input class="form-control input-sm q-gen-no q-fill-part-blanks" value="' + blanks + '"><label>处</label>' +
      '<span class="q-fill-part-tail"><label>前缀</label><input class="form-control input-sm q-fill-prefix" value="' + escAttr(preview.prefix) + '">' +
      '<label>填空方式</label><select class="form-control input-sm q-fill-part-style">' +
      '<option value="横线"' + (preview.blankStyle === "横线" ? " selected" : "") + '>横线</option>' +
      '<option value="方格"' + (preview.blankStyle === "方格" ? " selected" : "") + '>方格</option></select>' +
      '<details class="q-fill-more"><summary>更多格式</summary>' +
      '<span class="q-fill-more-fields"><span class="q-fill-part-scores">' + fillPartScoreHtml(scores) + "</span>" +
      '<select class="form-control input-sm q-fill-part-prefix-mode"><option value="并行"' + (preview.prefixMode === "并行" ? " selected" : "") + '>并行</option><option value="另开"' + (preview.prefixMode === "另开" ? " selected" : "") + '>另开</option></select>' +
      '<span class="q-fill-joiner-field"><label>间隔</label><input class="form-control input-sm q-fill-joiner" value="' + escAttr(preview.joiner) + '"></span>' +
      '<span class="q-fill-extra-field"' + (box ? ' style="display:none"' : "") + '><label>行数</label><input class="form-control input-sm q-gen-no q-fill-extra" value="' + preview.extraLines + '"></span>' +
      '<span class="q-fill-grid-field"' + (box ? "" : ' style="display:none"') + '><label>方格数量</label><input class="form-control input-sm q-gen-no q-fill-grid-count" value="' + preview.gridCount + '"></span>' +
      '</span></details>' +
      '</span></div>' +
      '<div class="q-fill-part-preview">' + fillPartPreviewHtml(preview) + "</div></div>";
  }

  function readFillPart($part) {
    var blanks = clampNum($part.find(".q-fill-part-blanks").val(), 1, 8, 1);
    var scores = [];
    $part.find(".q-fill-part-score").each(function () { scores.push($(this).val()); });
    return {
      prefix: String($part.find(".q-fill-prefix").val() || ""),
      blanks: blanks,
      scores: fillPartScores({ scores: scores }, blanks, 5),
      joiner: String($part.find(".q-fill-joiner").val() || ""),
      extraLines: clampNum($part.find(".q-fill-extra").val(), 0, 12, 0),
      gridCount: clampNum($part.find(".q-fill-grid-count").val(), 1, 30, 1),
      blankStyle: String($part.find(".q-fill-part-style").val() || "横线") === "方格" ? "方格" : "横线",
      prefixMode: String($part.find(".q-fill-part-prefix-mode").val() || "并行") === "另开" ? "另开" : "并行"
    };
  }

  function syncFillPartFields($part) {
    var box = String($part.find(".q-fill-part-style").val() || "横线") === "方格";
    $part.find(".q-fill-extra-field").toggle(!box);
    $part.find(".q-fill-grid-field").toggle(box);
  }

  function syncFillPartPreview($part) {
    syncFillPartFields($part);
    $part.find(".q-fill-part-preview").html(fillPartPreviewHtml(readFillPart($part)));
  }

  function syncFillPartScores($part) {
    var blanks = clampNum($part.find(".q-fill-part-blanks").val(), 1, 8, 1);
    var scores = [];
    $part.find(".q-fill-part-score").each(function () { scores.push($(this).val()); });
    var fallback = scores.length ? fillBlankScore(scores[scores.length - 1], 5) : 5;
    $part.find(".q-fill-part-blanks").val(blanks);
    $part.find(".q-fill-part-scores").html(fillPartScoreHtml(fillPartScores({ scores: scores }, blanks, fallback)));
    $part.toggleClass("multi", blanks >= 2);
    syncFillPartPreview($part);
  }

  function syncFillCustomTotal($scope) {
    var $total = $scope.find(".q-fill-total");
    if (!$total.length) return;
    var sum = 0;
    $scope.find(".q-fill-part-score").each(function () { sum += fillBlankScore($(this).val(), 0); });
    $total.val(sum);
  }

  function parseFillParts(raw) {
    try {
      var list = JSON.parse(raw || "[]");
      return fillParts({ fillParts: Array.isArray(list) ? list : [] });
    } catch (e) {
      return [];
    }
  }

  function fillCustomHtml(q) {
    var parts = fillParts(q);
    if (!parts.length) parts = [{ prefix: "", blanks: 1, joiner: "", extraLines: 0 }];
    var html = '<div class="fill-custom">';
    parts.forEach(function (part, idx) {
      html += '<div class="fill-custom-line">';
      if (idx === 0 && !q.hideQuestion) html += '<b>' + q.no + '.</b><small class="sub-score">(' + (Number(q.score) || 0) + "分)</small>";
      if (part.prefix) html += '<span class="fill-prefix">' + escHtml(part.prefix) + "</span>";
      if (part.prefixMode === "另开" && part.prefix) {
        html += "</div>";
        html += '<div class="fill-custom-line fill-custom-blanks">';
      }
      if (part.blankStyle === "方格") {
        var boxCount = clampNum(part.gridCount, 1, 30, 1);
        for (var b = 0; b < part.blanks; b++) {
          if (b > 0 && part.joiner) html += '<span class="fill-joiner">' + escHtml(part.joiner) + "</span>";
          for (var g = 0; g < boxCount; g++) html += '<i class="fill-blank fill-box"></i>';
        }
      } else {
        for (var b2 = 0; b2 < part.blanks; b2++) {
          if (b2 > 0 && part.joiner) html += '<span class="fill-joiner">' + escHtml(part.joiner) + "</span>";
          html += '<i class="fill-blank"></i>';
        }
      }
      html += "</div>";
      if (part.blankStyle !== "方格") {
        for (var e = 0; e < part.extraLines; e++) html += '<i class="fill-blank fill-extra"></i>';
      }
    });
    return html + "</div>";
  }

  function fillCustomHasGrid(q) {
    return fillParts(q).some(function (part) { return part.blankStyle === "方格"; });
  }

  function fillPartsEditorHtml(item) {
    var parts = fillParts(item, item && item.fillCustom ? fillPartFallbackScore(item) : (Number(item && item.score) || 5));
    if (!parts.length) parts = fillParts({ fillParts: [{ prefix: "", blanks: clampNum(item.blankCount, 1, 8, 1), joiner: "", extraLines: 0 }] }, Number(item && item.score) || 5);
    return '<div class="q-fill-parts"' + (item.fillCustom ? "" : ' style="display:none"') + ">" +
      parts.map(fillPartRowHtml).join("") +
      '<button type="button" class="btn btn-default btn-sm q-fill-part-add">添加一行</button></div>';
  }

  function readFillParts($root) {
    var parts = [];
    $root.find(".q-fill-part").each(function () {
      parts.push(readFillPart($(this)));
    });
    return parts;
  }

  function fillItemCols(q) {
    if (q.itemCols) return clampNum(q.itemCols, 1, 5, 1);
    if (q.layout === "每行两空" || q.layout === "每行两题") return 2;
    if (q.layout === "每行三题") return 3;
    if (q.layout === "每行四题") return 4;
    if (q.layout === "每行五题") return 5;
    return 1;
  }

  function choiceItemCols(q) {
    if (q && Number(q.itemCols)) return clampNum(q.itemCols, 1, 5, 2);
    if (q && q.layout === "每行三题") return 3;
    if (q && q.layout === "每行四题") return 4;
    if (q && q.layout === "每行五题") return 5;
    return 2;
  }

  function choiceLayoutName(cols) {
    return "每行" + ["一", "两", "三", "四", "五"][clampNum(cols, 1, 5, 2) - 1] + "题";
  }

  function choiceDirectionName(v) {
    return v === "横向" ? "横向" : "纵向";
  }

  function choiceAlignName(v) {
    if (v === "居中") return "居中";
    if (v === "右对齐") return "右对齐";
    return "左对齐";
  }

  function choiceLeftGapValue(v) {
    if (v === "" || v === null || v === undefined) return null;
    var n = Number(v);
    if (!isFinite(n)) return null;
    return Math.max(0, Math.min(1000, Math.round(n)));
  }

  function independentGapPx(v) {
    return clampNum(v, 0, 200, 0);
  }

  function groupSheetQuestions(questions) {
    var groups = [];
    (questions || []).forEach(function (q) {
      normalizeQuestionMajor(q);
      // Keep render branches by qType, but suppress duplicate titles for same section on consecutive groups
      var key = [q.sectionTitle || "", q.type || "", q.qType || ""].join("|");
      var independent = !!q.independent;
      if (!groups.length || groups[groups.length - 1].key !== key || independent) {
        var g = {
          key: key, title: q.sectionTitle || "", type: q.type, qType: q.qType, items: [q],
          independent: independent, independentGap: independent ? independentGapPx(q.independentGap) : 0
        };
        if (!independent && groups.length && g.title && g.title === groups[groups.length - 1].title) {
          q.hideSectionTitle = true;
        }
        groups.push(g);
      } else {
        groups[groups.length - 1].items.push(q);
      }
    });
    return groups;
  }

  function sectionNoList(items) {
    var nos = [];
    (items || []).forEach(function (q) {
      if (nos.indexOf(q.no) < 0) nos.push(q.no);
    });
    return nos;
  }

  function fullSectionGroup(sheet, pageItems) {
    var pageNos = sectionNoList(pageItems);
    var groups = groupSheetQuestions((sheet && sheet.questions) || []);
    for (var i = 0; i < groups.length; i++) {
      if (groups[i].items.some(function (q) { return pageNos.indexOf(q.no) >= 0; })) return groups[i];
    }
    return null;
  }

  function sectionGroupForNo(sheet, no) {
    var groups = groupSheetQuestions((sheet && sheet.questions) || []);
    for (var i = 0; i < groups.length; i++) {
      if (groups[i].items.some(function (q) { return Number(q.no) === Number(no); })) return groups[i];
    }
    return null;
  }

  function sectionTitleHiddenForNo(sheet, no) {
    var group = sectionGroupForNo(sheet, no);
    return !!(group && group.items[0] && group.items[0].hideSectionTitle);
  }

  function hideTitleCheckHtml(hidden) {
    return '<label class="side-check q-edit-hide-title"><input type="checkbox" id="edit-hide-title"' + (hidden ? " checked" : "") + "> 隐藏题名</label>";
  }

  function hideQuestionCheckHtml(hidden) {
    return '<label class="side-check q-edit-hide-question"><input type="checkbox" id="edit-hide-question"' + (hidden ? " checked" : "") + "> 隐藏题目</label>";
  }

  function restoreHideTitleCheck($form) {
    if (!$form || !$form.length) return;
    var $title = $("#q-edit-title");
    if (!$title.length) return;
    var $header = $title.closest(".modal-header");
    var $inHeader = $header.find("#edit-hide-title");
    var $inForm = $form.find("#edit-hide-title");
    if ($inHeader.length) {
      $inForm.closest("label").remove();
      return;
    }
    if ($inForm.length) {
      $title.after($inForm.closest("label"));
      return;
    }
    $title.after(hideTitleCheckHtml($form.attr("data-hide-title") === "1"));
  }

  function fullSectionNos(sheet, pageItems) {
    var group = fullSectionGroup(sheet, pageItems);
    return group ? sectionNoList(group.items) : sectionNoList(pageItems);
  }

  function flattenSheetGroups(groups) {
    var next = [];
    (groups || []).forEach(function (g) { next = next.concat(g.items); });
    return next;
  }

  function moveSheetSection(questions, fromNos, toNos, placeAfter) {
    var groups = groupSheetQuestions(questions);
    var fromKey = (fromNos || []).join(",");
    var toKey = (toNos || []).join(",");
    var from = -1;
    var to = -1;
    groups.forEach(function (g, i) {
      var key = sectionNoList(g.items).join(",");
      if (key === fromKey) from = i;
      if (key === toKey) to = i;
    });
    if (from < 0 || to < 0 || from === to) return questions;
    var moved = groups.splice(from, 1)[0];
    if (from < to) to -= 1;
    groups.splice(placeAfter ? to + 1 : to, 0, moved);
    return flattenSheetGroups(groups);
  }

  function moveSheetQuestion(questions, fromNo, toNo, placeAfter) {
    fromNo = Number(fromNo);
    toNo = Number(toNo);
    if (!fromNo || !toNo || fromNo === toNo) return questions;
    var groups = groupSheetQuestions(questions);
    var group = null;
    groups.forEach(function (g) {
      if (g.items.some(function (q) { return Number(q.no) === fromNo; })) group = g;
    });
    if (!group || !group.items.some(function (q) { return Number(q.no) === toNo; })) return questions;
    var from = -1;
    var to = -1;
    group.items.forEach(function (q, i) {
      if (Number(q.no) === fromNo) from = i;
      if (Number(q.no) === toNo) to = i;
    });
    if (from < 0 || to < 0 || from === to) return questions;
    var moved = group.items.splice(from, 1)[0];
    if (from < to) to -= 1;
    group.items.splice(placeAfter ? to + 1 : to, 0, moved);
    return flattenSheetGroups(groups);
  }

  function isContinuedQuestion(q) {
    if (!q) return false;
    if (q.continued) return true;
    if (q.spanKind === "lines" && Number(q.pageFrom) > 0 && q._spanSubLines == null) return true;
    if (q.spanKind === "lines" && q._spanSubLines != null && (Number(q.subLineFrom) > 0 || !!q.continued)) return true;
    return false;
  }

  function continuedNoHtml(q) {
    return String(q.no) + (isContinuedQuestion(q) ? ".（续）" : ".");
  }

  function sliceQuestionPage(q, from, to, continued) {
    var copy = Object.assign({}, q);
    copy.pageFrom = from;
    copy.pageTo = to;
    copy.continued = !!continued;
    return copy;
  }

  function sheetQuestionPages(questions, sheet) {
    var pages = [];
    var current = [];
    function flushPage() {
      if (!current.length) return;
      pages.push(current);
      current = [];
    }
    (questions || []).forEach(function (q, idx) {
      var subs = q.qType === "解答题" ? answerSubs(q) : [];
      if (idx > 0 && q.pageBreak) flushPage();
      if (isChineseEssay(sheet, q)) {
        if (current.length) flushPage();
        if (Number(q.essayStartPage) > 1) { /* no blank pads */ }
        var chunks = chineseEssayChunks(q, true);
        var start = 0;
        chunks.forEach(function (take, index) {
          var end = start + take;
          var piece = sliceQuestionPage(q, start, end, start > 0);
          piece.essayPage = index;
          piece.essayLast = index === chunks.length - 1;
          current.push(piece);
          start = end;
          if (start < chineseEssayRows(q)) flushPage();
        });
        return;
      }
      // Same-question line continuation (no real subs)
      var lineSpans = Array.isArray(q.lineSpans) && q.lineSpans.length > 1 ? q.lineSpans : null;
      if (!subs.length && lineSpans) {
        lineSpans.forEach(function (sp, index) {
          if (index > 0) flushPage();
          var piece = sliceQuestionPage(q, Number(sp.from) || 0, Number(sp.to) || 0, index > 0);
          piece.spanKind = "lines";
          piece.lineCount = Math.max(1, (Number(sp.to) || 0) - (Number(sp.from) || 0));
          piece.parentLineCount = Number(q.lineCount) || piece.lineCount;
          current.push(piece);
        });
        return;
      }
      if (!subs.length) {
        current.push(q);
        return;
      }
      // subs may themselves have lineSpans
      var start = 0;
      for (var i = 1; i < subs.length; i++) {
        if (!subs[i].pageBreak) continue;
        pushSubSlice(q, subs, start, i);
        flushPage();
        start = i;
      }
      pushSubSlice(q, subs, start, subs.length);

      function pushSubSlice(qq, all, from, to) {
        // If any sub in range has lineSpans, expand
        var anySpans = false;
        for (var s = from; s < to; s++) {
          if (all[s] && Array.isArray(all[s].lineSpans) && all[s].lineSpans.length > 1) anySpans = true;
        }
        if (!anySpans) {
          current.push(sliceQuestionPage(qq, from, to, from > 0));
          return;
        }
        for (var s2 = from; s2 < to; s2++) {
          var sub = all[s2];
          var spans = sub && Array.isArray(sub.lineSpans) && sub.lineSpans.length > 1 ? sub.lineSpans : null;
          if (!spans) {
            if (s2 > from) {
              // keep contiguous non-span subs together only if no prior flush — simplify: one sub per piece
            }
            var piece1 = sliceQuestionPage(qq, s2, s2 + 1, s2 > 0 || (current.length && true));
            if (s2 > from || (s2 === from && from > 0)) {
              /* continued sub index */
            }
            if (current.length && (s2 > from)) {
              // same page OK for sequential subs without spans
            }
            current.push(sliceQuestionPage(qq, s2, s2 + 1, s2 > 0));
            continue;
          }
          spans.forEach(function (sp, index) {
            if (index > 0 || (s2 > from)) flushPage();
            else if (s2 > from) flushPage();
            var piece = sliceQuestionPage(qq, s2, s2 + 1, s2 > 0 || index > 0);
            piece.spanKind = "lines";
            piece.subLineFrom = Number(sp.from) || 0;
            piece.subLineTo = Number(sp.to) || 0;
            // Override displayed lines for this single sub via temporary marker
            piece._spanSubLines = Math.max(1, (Number(sp.to) || 0) - (Number(sp.from) || 0));
            current.push(piece);
          });
        }
      }
    });
    if (current.length || !pages.length) pages.push(current);
    return pages;
  }

  function secTitleEyeHtml(hidden) {
    var label = hidden ? "显示题名" : "隐藏题名";
    var svg = hidden
      ? '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M1.6 8s2.3-3.8 6.4-3.8S14.4 8 14.4 8s-2.3 3.8-6.4 3.8S1.6 8 1.6 8z" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r="1.7" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3 13L13 3" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'
      : '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M1.6 8s2.3-3.8 6.4-3.8S14.4 8 14.4 8s-2.3 3.8-6.4 3.8S1.6 8 1.6 8z" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r="1.7" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
    return '<button type="button" class="sec-title-eye' + (hidden ? " is-off" : "") + '" title="' + label + '" aria-label="' + label + '">' + svg + "</button>";
  }

  function safeInsertColor(v, fallback) {
    var s = String(v || "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
  }

  function insertGapValue(item, key) {
    var v = item && item[key];
    if (v === undefined || v === null || v === "") v = item && item.gapY;
    return clampNum(v, 0, 100, 4);
  }

  function normalizeSheetInserts(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (item, i) {
      item = item || {};
      return {
        id: String(item.id || ("ins_" + i)),
        anchorNo: Number(item.anchorNo) || 0,
        place: item.place === "below" || item.place === "下面" ? "below" : "above",
        layout: item.layout === "粉红线圈内" || item.layout === "粉红圈外" ? item.layout : "黑色答题区线框内",
        text: String(item.text == null ? "" : item.text),
        fontSize: clampNum(item.fontSize, 8, 36, 14),
        align: item.align === "left" || item.align === "right" ? item.align : "center",
        color: safeInsertColor(item.color, "#333333"),
        border: item.border !== false,
        borderColor: safeInsertColor(item.borderColor, "#ff0000"),
        bold: !!item.bold,
        gapTop: insertGapValue(item, "gapTop"),
        gapBottom: insertGapValue(item, "gapBottom")
      };
    });
  }

  function sheetInserts(sheet) {
    return normalizeSheetInserts(sheet && sheet.inserts);
  }

  function normalizeFreeOffsets(map) {
    if (!map || typeof map !== "object" || Array.isArray(map)) return {};
    var out = {};
    Object.keys(map).forEach(function (key) {
      var raw = map[key];
      if (!raw || typeof raw !== "object") return;
      var x = Math.round(Number(raw.x) || 0);
      var y = Math.round(Number(raw.y) || 0);
      if (!x && !y) return;
      out[String(key)] = { x: x, y: y };
    });
    return out;
  }

  function sheetFreeOffsets(sheet) {
    return normalizeFreeOffsets(sheet && sheet.freeOffsets);
  }

  function ensureSheetDragKeys(root, pageTag) {
    if (!root) return;
    var prefix = "p" + String(pageTag == null ? 0 : pageTag) + ":";
    function mark(selector, makeKey) {
      Array.prototype.forEach.call(root.querySelectorAll(selector), function (el, i) {
        if (!el.getAttribute("data-drag-key")) el.setAttribute("data-drag-key", prefix + makeKey(el, i));
      });
    }
    mark(".asheet h2, h2.asheet-title-lcr, h2.asheet-sample-title, .asheet-hand-title", function () { return "title"; });
    mark(".asheet-foot-tip", function (el, i) { return "text:foot-tip:" + i; });
    mark(".asheet-foot-page", function (el, i) { return "text:foot-page:" + i; });
    mark(".asheet-notice p, .asheet-sample-notice p", function (el, i) { return "text:notice:" + i; });
    mark(".asheet-notice > b, .asheet-notice > em, .asheet-sample-notice > em, .asheet-notice em, .asheet-sample-notice em", function (el, i) { return "text:notice-head:" + i; });
    mark(".asheet-sample-name, .asheet-name-line, .asheet-hand-line", function (el, i) { return "text:name:" + i; });
    mark(".asheet-sample-no, .asheet-no-label", function (el, i) { return "text:examno:" + i; });
    mark(".fill-sample-title, .asheet-fill-sample", function (el, i) { return "text:fill-sample:" + i; });
    mark(".fill-sample-ok", function (el, i) { return "text:fill-ok:" + i; });
    mark(".asheet-sample-absent, .asheet-absent, .asheet-absent-box", function (el, i) { return "text:absent:" + i; });
    mark(".asheet-sample-code, .asheet-barcode, .asheet-hand-code", function (el, i) { return "text:barcode:" + i; });
    mark(".asheet-sample-forbid", function (el, i) { return "text:forbid:" + i; });
    mark(".asheet-hand-card", function (el, i) { return "text:hand-card:" + i; });
    mark(".asheet-lcr-meta", function (el, i) { return "text:meta:" + i; });
    mark(".asheet-sec-title", function (el) { return "text:sec-title:" + String(el.getAttribute("data-nos") || ""); });
    mark(".asheet-sec", function (el) { return "sec:" + String(el.getAttribute("data-sec-nos") || ""); });
    mark(".choice-item, .blank-item, .sub-item", function (el) { return "q:" + String(el.getAttribute("data-no") || ""); });
    mark(".sheet-insert", function (el) { return "insert:" + String(el.getAttribute("data-insert-id") || ""); });
  }

  function applyFreeOffsetsHtml(html, sheet, pageTag) {
    if (!html) return html;
    var offsets = sheetFreeOffsets(sheet);
    var wrap = document.createElement("div");
    wrap.innerHTML = html;
    ensureSheetDragKeys(wrap, pageTag);
    Array.prototype.forEach.call(wrap.querySelectorAll("[data-drag-key]"), function (el) {
      el.classList.add("drag-unit");
      var key = String(el.getAttribute("data-drag-key") || "");
      var off = offsets[key];
      if (!off) return;
      el.style.position = "relative";
      el.style.left = off.x + "px";
      el.style.top = off.y + "px";
    });
    return wrap.innerHTML;
  }

  function insertQuestionStartsHere(q) {
    return !q.continued;
  }

  function insertQuestionEndsHere(q) {
    if (q.essayLast === false) return false;
    if (q.qType === "解答题") {
      var subs = answerSubs(q);
      if (subs.length && q.pageTo != null && Number(q.pageTo) < subs.length) return false;
    }
    return true;
  }

  function insertAnchorHtml(q, side) {
    if (!q) return "";
    if (side === "before" && !insertQuestionStartsHere(q)) return "";
    if (side === "after" && !insertQuestionEndsHere(q)) return "";
    return '<i class="sheet-ins-anchor" data-no="' + escAttr(q.no) + '" data-side="' + side + '"></i>';
  }

  function sheetInsertHtml(item) {
    var align = item.align === "left" || item.align === "right" ? item.align : "center";
    var size = clampNum(item.fontSize, 8, 36, 14);
    var color = safeInsertColor(item.color, "#333333");
    var borderOn = item.border !== false;
    var borderColor = safeInsertColor(item.borderColor, "#ff0000");
    var gapTop = insertGapValue(item, "gapTop");
    var gapBottom = insertGapValue(item, "gapBottom");
    var style = "text-align:" + align + ";font-size:" + size + "px;color:" + color + ";" +
      "margin-top:" + gapTop + "px;margin-bottom:" + gapBottom + "px;" +
      (borderOn ? "border:1px solid " + borderColor + ";" : "border:0;") +
      (item.bold ? "font-weight:bold;" : "");
    var text = escHtml(item.text || "").replace(/\r\n|\r|\n/g, "<br>");
    return '<div class="sheet-insert' + (borderOn ? " has-border" : "") + '" data-insert-id="' + escAttr(item.id) + '" style="' + style + '">' +
      '<div class="sheet-insert-text">' + text + "</div>" +
      '<span class="sheet-insert-tools"><button type="button" class="btn-insert-edit" data-id="' + escAttr(item.id) + '">编辑</button>' +
      '<button type="button" class="btn-insert-del" data-id="' + escAttr(item.id) + '">删除</button></span></div>';
  }

  function insertHasQuestion(zone, marker, before) {
    var qs = zone.querySelectorAll(".choice-item, .blank-item, .sub-item");
    for (var i = 0; i < qs.length; i++) {
      var pos = marker.compareDocumentPosition(qs[i]);
      if (before && (pos & Node.DOCUMENT_POSITION_PRECEDING)) return true;
      if (!before && (pos & Node.DOCUMENT_POSITION_FOLLOWING)) return true;
    }
    return false;
  }

  function splitAnswerZoneAtMarker(marker, startBeforeMarker) {
    var zone = marker.closest(".asheet-answer");
    var frame = marker.closest(".asheet-qframe");
    if (!zone || !frame || !zone.parentNode) return null;
    var range = document.createRange();
    if (startBeforeMarker) range.setStartBefore(marker);
    else range.setStartAfter(marker);
    range.setEnd(frame, frame.childNodes.length);
    var tail = range.extractContents();
    if (!tail.childNodes.length) return null;
    var newZone = zone.cloneNode(false);
    var newFrame = frame.cloneNode(false);
    newFrame.appendChild(tail);
    var trailing = [];
    var node = frame.nextSibling;
    while (node) {
      trailing.push(node);
      node = node.nextSibling;
    }
    newZone.appendChild(newFrame);
    trailing.forEach(function (n) { newZone.appendChild(n); });
    zone.parentNode.insertBefore(newZone, zone.nextSibling);
    return newZone;
  }

  function insertQuestionTarget(frame, marker) {
    var no = marker.getAttribute("data-no");
    if (!frame || no == null) return null;
    var items = frame.querySelectorAll(".choice-item, .blank-item, .sub-item");
    for (var i = 0; i < items.length; i++) {
      if (String(items[i].getAttribute("data-no")) === String(no)) return items[i];
    }
    return null;
  }

  function placeSheetInsert(marker, block, layout) {
    var zone = marker.closest(".asheet-answer");
    var frame = marker.closest(".asheet-qframe");
    var side = marker.getAttribute("data-side") === "after" ? "after" : "before";
    if (!zone || !frame) {
      if (side === "after") marker.parentNode.insertBefore(block, marker.nextSibling);
      else marker.parentNode.insertBefore(block, marker);
      return;
    }
    if (layout === "粉红圈外") {
      // Outside the pink rounded frame, inside the page answer area.
      if (side === "before") {
        if (!insertHasQuestion(zone, marker, true)) {
          zone.parentNode.insertBefore(block, zone);
          return;
        }
        var nextZone = splitAnswerZoneAtMarker(marker, true);
        if (nextZone) nextZone.parentNode.insertBefore(block, nextZone);
        else zone.parentNode.insertBefore(block, zone);
        return;
      }
      if (!insertHasQuestion(zone, marker, false)) {
        zone.parentNode.insertBefore(block, zone.nextSibling);
        return;
      }
      var splitZone = splitAnswerZoneAtMarker(marker, false);
      if (splitZone) zone.parentNode.insertBefore(block, splitZone);
      else zone.parentNode.insertBefore(block, zone.nextSibling);
      return;
    }
    if (layout === "粉红线圈内") {
      // Inside the pink rounded frame, outside the black answer frame.
      if (side === "before") zone.insertBefore(block, frame);
      else zone.insertBefore(block, frame.nextSibling);
      return;
    }
    // Inside the black answer frame (which is nested in the pink frame).
    var target = insertQuestionTarget(frame, marker);
    if (side === "before") {
      if (target) {
        var section = target.closest(".asheet-sec");
        var firstQuestion = section ? section.querySelector(".choice-item, .blank-item, .sub-item") : null;
        if (section && firstQuestion === target) frame.insertBefore(block, section);
        else target.parentNode.insertBefore(block, target);
      } else {
        marker.parentNode.insertBefore(block, marker);
      }
      return;
    }
    if (target) target.parentNode.insertBefore(block, target.nextSibling);
    else marker.parentNode.insertBefore(block, marker.nextSibling);
  }

  function applySheetInsertsHtml(html, sheet) {
    var inserts = sheetInserts(sheet);
    if (html.indexOf("sheet-ins-anchor") < 0) return html;
    var wrap = document.createElement("div");
    wrap.innerHTML = html;
    if (inserts.length) {
      inserts.forEach(function (item) {
        var side = item.place === "below" ? "after" : "before";
        var marker = wrap.querySelector('.sheet-ins-anchor[data-no="' + String(item.anchorNo).replace(/"/g, "") + '"][data-side="' + side + '"]');
        if (!marker || !marker.parentNode) return;
        var box = document.createElement("div");
        box.innerHTML = sheetInsertHtml(item);
        var block = box.firstChild;
        if (!block) return;
        placeSheetInsert(marker, block, item.layout);
      });
    }
    Array.prototype.forEach.call(wrap.querySelectorAll(".sheet-ins-anchor"), function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    return wrap.innerHTML;
  }


  function sheetPageHtml(sheet, questions, pageIndex, pageCount, dragTag) {
    var spec = applySheetPageMetrics(sheet);
    var digits = Number(sheet.examNoDigits) || 8;
    var fill = "";
    if (sheet.examNoMode !== "粘贴") {
      fill = '<div class="asheet-fill"><b>准考证号</b><div class="digit-row">';
      for (var d = 0; d < digits; d++) {
        fill += '<div class="digit-col">';
        for (var n = 0; n <= 9; n++) fill += "<i>" + n + "</i>";
        fill += "</div>";
      }
      fill += "</div></div>";
    }
    var barcode = sheet.examNoMode !== "填涂"
      ? '<div class="asheet-barcode"><b>条码粘贴区</b><div class="asheet-barcode-box">贴条码区</div></div>'
      : "";
    questions = questions || [];
    var bodyHtml = "";
    if (!questions.length) {
      bodyHtml = '<div class="asheet-answers"><div class="asheet-answer"><div class="asheet-qframe"><div class="asheet-blank"></div></div></div></div>';
    } else {
      var sections = groupSheetQuestions(questions).map(function (g) {
        var choiceSec = g.type === "客观题" && g.qType !== "填空题";
        var full = fullSectionGroup(sheet, g.items) || g;
        var total = full.items.reduce(function (n, q) { return n + (Number(q.score) || 0); }, 0);
        var title = full.title || ((full.type === "客观题" ? "客观题" : "主观题") + (full.qType ? " · " + full.qType : ""));
        var first = g.items[0];
        var continuedTitle = !!(first && first.continued) || !!(first && full.items[0] && Number(first.no) !== Number(full.items[0].no));
        var titleHidden = !!(full.items[0] && full.items[0].hideSectionTitle);
        var hideTitle = continuedTitle || titleHidden;
        var secNos = fullSectionNos(sheet, g.items);
        var titleHtml = "";
        if (!continuedTitle && titleHidden) {
          titleHtml = "";
        } else if (!hideTitle) {
          titleHtml = '<div class="asheet-sec-title" data-nos="' + secNos.join(",") + '"><span class="sec-title-text" title="点击修改大题名称">' + escHtml(title) + "</span>" + secTitleEyeHtml(false) + "<span>（共" + total + "分）</span></div>";
        }
        var independent = !!(g.independent || (first && first.independent));
        var independentGap = independent ? independentGapPx((first && first.independentGap) != null ? first.independentGap : g.independentGap) : null;
        var html = '<div class="asheet-sec" data-sec-nos="' + secNos.join(",") + '"' + (independent ? ' style="margin-top:' + independentGap + 'px"' : "") + '>' + titleHtml;
        if (g.type === "客观题" && g.qType !== "填空题") {
          var runs = [];
          g.items.forEach(function (q) {
            var cols = g.qType === "选择题" ? choiceItemCols(q) : 2;
            if (!runs.length || runs[runs.length - 1].cols !== cols) runs.push({ cols: cols, items: [q] });
            else runs[runs.length - 1].items.push(q);
          });
          html += '<div class="choice-block">';
          g.items.forEach(function (q) { html += insertAnchorHtml(q, "before"); });
          runs.forEach(function (run) {
            var rows = Math.max(1, Math.ceil(run.items.length / run.cols));
            var colCount = run.items.length < run.cols ? run.items.length : run.cols;
            var direction = choiceDirectionName(run.items[0] && run.items[0].choiceDirection);
            var leftGap = choiceLeftGapValue(run.items[0] && run.items[0].choiceLeftGap);
            var useLeftGap = leftGap !== null && choiceAlignName(run.items[0] && run.items[0].choiceAlign) === "左对齐";
            html += '<div class="choice-grid cols-' + colCount + (useLeftGap ? " choice-left-gap" : "") + '" style="--choice-gap:' + choiceGapPx(sheet.choiceGap) + 'px;--choice-item-pos:' + choiceItemPos(sheet.choiceItemGap) + '%;--choice-item-vgap:' + freeNum(sheet.choiceItemVGap, 0) + 'px' + (useLeftGap ? ";--choice-left-gap:" + leftGap + "px" : "") + '">';
            for (var c = 0; c < colCount; c++) {
              html += '<div class="choice-col">';
              var colItems = direction === "横向"
                ? run.items.filter(function (q, idx) { return idx % colCount === c; })
                : run.items.slice(c * rows, (c + 1) * rows);
              colItems.forEach(function (q) {
                var alignCls = choiceAlignName(q.choiceAlign) === "居中" ? " choice-align-center" : (choiceAlignName(q.choiceAlign) === "右对齐" ? " choice-align-right" : "");
                html += '<div class="choice-item' + (optionLetters(q).length >= 7 ? " choice-many" : "") + alignCls + '" data-no="' + q.no + '">' + (q.hideQuestion ? "" : "<b>" + q.no + "</b>") + choiceBubbleHtml(q, sheet) +
                  qHoverBar(q.no) + "</div>";
              });
              html += "</div>";
            }
            html += "</div>";
          });
          g.items.forEach(function (q) { html += insertAnchorHtml(q, "after"); });
          html += "</div>";
        } else if (g.qType === "填空题") {
          html += '<div class="blank-grid">';
          g.items.forEach(function (q) {
            html += insertAnchorHtml(q, "before");
            html += '<div class="blank-item cols-' + (q.fillCustom ? 1 : fillItemCols(q)) + (q.fillCustom ? " fill-custom-item" + (fillCustomHasGrid(q) ? " fill-grid-item" : "") : "") + '" data-no="' + q.no + '">' +
              (q.fillCustom ? fillCustomHtml(q) : ((q.hideQuestion ? "" : '<b class="' + (isContinuedQuestion(q) ? 'q-no is-continued' : 'q-no') + '">' + continuedNoHtml(q) + '</b>') + fillBlankHtml(q))) +
              qHoverBar(q.no) + "</div>";
            html += insertAnchorHtml(q, "after");
          });
          html += "</div>";
        } else {
          var twoCol = g.qType !== "解答题" && String(g.qType || "").indexOf("作文") < 0 && g.items.some(function (q) { return q.layout === "每行两题"; });
          html += '<div class="sub-grid' + (twoCol ? " two" : "") + '"' + (g.qType === "解答题" ? ' style="--answer-line-gap:' + (typeof SheetBalanceLayout!=="undefined"&&SheetBalanceLayout.sheetDisplayLineGapPx?SheetBalanceLayout.sheetDisplayLineGapPx(sheet):clampNum(sheet.answerLineGap,12,40,18)) + 'px"' : "") + '>';
          g.items.forEach(function (q) {
            html += insertAnchorHtml(q, "before");
            if (isChineseEssay(sheet, q)) {
              html += '<div class="sub-item essay cn-essay-item" data-no="' + q.no + '">' + chineseEssayHtml(q) + qHoverBar(q.no) + "</div>";
              html += insertAnchorHtml(q, "after");
              return;
            }
            var lines = Math.max(1, Number(q.lineCount) || ((q.qType || "").indexOf("作文") >= 0 ? 12 : 6));
            if (q.spanKind === "lines" && q._spanSubLines == null) { /* whole-question line continuation */ }
            else if (q.spanKind !== "lines") { lines = Math.max(2, lines); }
            var lineHtml = "";
            var allSubs;
            var subFrom;
            var subTo;
            var subs;
            if (q.spanKind === "lines" && q._spanSubLines != null && q.pageTo != null && (Number(q.pageTo) - Number(q.pageFrom || 0) === 1)) {
              var fullSubs = answerSubs(q);
              subFrom = Number(q.pageFrom) || 0;
              subTo = Number(q.pageTo);
              allSubs = fullSubs.slice();
              if (allSubs[subFrom]) {
                allSubs[subFrom] = Object.assign({}, allSubs[subFrom], { lineCount: Math.max(1, Number(q._spanSubLines) || 1) });
              }
              subs = allSubs.slice(subFrom, subTo);
            } else if (q.spanKind === "lines") {
              allSubs = [];
              subFrom = 0;
              subTo = 0;
              subs = [];
            } else {
              allSubs = q.qType === "解答题" ? answerSubs(q) : [];
              subFrom = q.pageFrom || 0;
              subTo = q.pageTo != null ? q.pageTo : allSubs.length;
              subs = allSubs.slice(subFrom, subTo);
            }
            var compact = q.qType === "解答题" && answerLineStyle(sheet.answerLineStyle) === "紧凑";
            if (subs.length) {
              subs.forEach(function (sub, idx) {
                var subIndex = subFrom + idx;
                var partLines = "";
                var firstLine = "";
                if (q.showLines !== false) {
                  if (compact) {
                    firstLine = "<i></i>";
                    for (var s = 1; s < sub.lineCount; s++) partLines += "<i></i>";
                  } else {
                    for (var s = 0; s < sub.lineCount; s++) partLines += "<i></i>";
                  }
                }
                var parentBit = (q.qType === "解答题" && !q.hideQuestion && parentNoStyleName(q, compact) === "并行" && !isContinuedQuestion(q) && idx === 0) ? "<b class='parent-no'>" + q.no + ".</b>" : "";
                if (compact) {
                  lineHtml += '<div class="sub-part" data-sub="' + subIndex + '"><div class="sub-first">' + parentBit + "<em>" + escHtml(answerSubLabel(q.subStyle, subIndex + 1, sub)) + "</em><small class='sub-score'>（" + sub.score + "分）</small>" + firstLine + "</div><div class='sub-lines'>" + partLines + "</div>" + qSubPageBar(q.no, subIndex) + "</div>";
                } else {
                  lineHtml += '<div class="sub-part" data-sub="' + subIndex + '">' + parentBit + "<em>" + escHtml(answerSubLabel(q.subStyle, subIndex + 1, sub)) + "</em><small class='sub-score'>（" + sub.score + "分）</small><div class='sub-lines'>" + partLines + "</div>" + qSubPageBar(q.no, subIndex) + "</div>";
                }
              });
            } else if (q.showLines !== false) {
              for (var i = compact ? 1 : 0; i < lines; i++) lineHtml += "<i></i>";
            }
            var noStyle = q.qType === "解答题" ? parentNoStyleName(q, compact) : "另开";
            var hideNo = noStyle === "隐藏" || !!q.hideQuestion; var continuedNo = isContinuedQuestion(q) && noStyle !== "隐藏";
            var parallelNo = q.qType === "解答题" && noStyle === "并行" && !isContinuedQuestion(q);
            if (!subs.length && (compact || parallelNo || isContinuedQuestion(q)) && q.qType === "解答题") {
              html += '<div class="sub-item answer' + (parallelNo ? " no-parallel" : "") + '" data-no="' + q.no + '"><div class="sub-first">' + (hideNo ? "" : '<b class="' + (isContinuedQuestion(q) ? 'q-no is-continued' : 'q-no') + '">' + continuedNoHtml(q) + '</b>' + "<small class='sub-score'>(" + (Number(q.score) || 0) + "分)</small>") + (q.showLines !== false && compact ? "<i></i>" : "") + "</div>" +
                qHoverBar(q.no) +
                "<div class='sub-lines'>" + lineHtml + "</div></div>";
            } else {
              html += '<div class="sub-item' + ((q.qType || "").indexOf("作文") >= 0 ? " essay" : "") + (q.qType === "解答题" ? " answer" : "") + (parallelNo && subs.length ? " no-parallel" : "") + '" data-no="' + q.no + '">' + (hideNo || (parallelNo && subs.length) ? "" : (q.qType === '解答题' ? ('<b class="' + (isContinuedQuestion(q) ? 'q-no is-continued' : 'q-no') + '">' + continuedNoHtml(q) + '</b>') : ('<b>' + q.no + '</b>'))) +
                qHoverBar(q.no, !subs.length) +
                (subs.length ? lineHtml : "<div class='sub-lines'>" + lineHtml + "</div>") + "</div>";
            }
            html += insertAnchorHtml(q, "after");
          });
          html += "</div>";
        }
        return { choice: choiceSec, html: html + "</div>" };
      });
      var zones = [];
      var pending = "";
      var pendingChoice = "";
      function flushAnswerZone() {
        if (!pending) return;
        zones.push('<div class="asheet-answer"><div class="asheet-qframe">' + pending + "</div></div>");
        pending = "";
      }
      function flushChoiceZone() {
        if (!pendingChoice) return;
        zones.push('<div class="asheet-answer choice-answer"><div class="asheet-qframe">' + pendingChoice + "</div></div>");
        pendingChoice = "";
      }
      sections.forEach(function (sec) {
        if (sec.choice) {
          flushAnswerZone();
          pendingChoice += sec.html;
        } else {
          flushChoiceZone();
          pending += sec.html;
        }
      });
      flushChoiceZone();
      flushAnswerZone();
      bodyHtml = zones.join("");
    }
    var tipHtml = '<p class="asheet-foot-tip">请在各题目的答题区域内作答，超出黑色矩形边框限定区域的答案无效！</p>';
    var plusHtml = pageIndex === pageCount - 1 && !sheetDoneOn(sheet.sheetDone)
      ? '<div class="sheet-add-wrap"><button type="button" class="sheet-add-plus" id="btn-sheet-plus" title="添加题目">+</button></div>'
      : "";
    if (!questions.length) {
      bodyHtml = '<div class="asheet-answer">' + tipHtml + '<div class="asheet-qframe"><div class="asheet-blank"></div>' + plusHtml + "</div>" + tipHtml + "</div>";
    } else {
      bodyHtml = bodyHtml.replace(/<div class="asheet-answer( choice-answer)?">/g, function (m, cls) {
        return '<div class="asheet-answer' + (cls || "") + '">' + tipHtml;
      });
      var closeAt = bodyHtml.lastIndexOf("</div></div>");
      bodyHtml = bodyHtml.slice(0, closeAt) + plusHtml + bodyHtml.slice(closeAt);
      var endAt = bodyHtml.lastIndexOf("</div></div>");
      if (endAt >= 0) bodyHtml = bodyHtml.slice(0, endAt + 6) + tipHtml + bodyHtml.slice(endAt + 6);
    }
    bodyHtml = '<div class="asheet-answers">' + bodyHtml + "</div>";
    var seal = "";
    var headHtml = pageIndex === 0 ? sheetHeadHtml(sheet, fill, barcode) : "";
    var footHtml = '<div class="asheet-foot"><p class="asheet-foot-page">' + escHtml(sheet.subjectName || "") + " 第" + (pageIndex + 1) + "页（共" + pageCount + "页）</p></div>";
    var pageHtml = '<div class="asheet-page">' +
      '<div class="asheet' + (sheetColorName(sheet.sheetColor) === "白色" ? " white" : "") + (sheet.redCard ? " red" : "") + (answerLineStyle(sheet.answerLineStyle) === "紧凑" ? " line-compact" : "") + (sheetFillStyle(sheet) === "方块" ? " fill-square" : "") + (sheetHeaderStyle(sheet) === "左中右" ? " head-lcr" : "") + (sheetHeaderStyle(sheet) === "手写条码" ? " head-hand" : "") + (sheetHeaderStyle(sheet) === "样例条码" ? " head-sample" : "") + (pageIndex > 0 ? " asheet-next" : "") + (spec.width < 600 ? " paper-narrow" : "") + (sheet.layoutPlan && sheet.layoutPlan.gapPx ? " has-balance-layout" : "") + '" style="--answer-line-gap:' + (typeof SheetBalanceLayout!=="undefined"&&SheetBalanceLayout.sheetDisplayLineGapPx?SheetBalanceLayout.sheetDisplayLineGapPx(sheet):clampNum(sheet.answerLineGap,12,40,18)) + 'px;--sheet-page-w:' + spec.width + 'px;--sheet-page-h:' + spec.height + 'px;--sheet-pad-top:' + spec.padTop + 'px;--sheet-pad-x:' + spec.padX + 'px;--sheet-pad-bottom:' + spec.padBottom + 'px">' +
      seal +
      '<div class="asheet-main">' +
        headHtml +
        bodyHtml +
        footHtml +
      "</div>" +
    "</div></div>";
    return applyFreeOffsetsHtml(applySheetInsertsHtml(pageHtml, sheet), sheet, dragTag == null ? pageIndex : dragTag);
  }

  var sheetView = null;

  function sheetViewCount(mode) {
    if (mode === "三页") return 3;
    if (mode === "双页") return 2;
    return 1;
  }

  function sheetViewState(id, pageCount) {
    pageCount = Math.max(1, pageCount || 1);
    if (!sheetView || sheetView.id !== id) sheetView = { id: id, mode: "双页", start: 0 };
    if (sheetView.mode !== "单页" && sheetView.mode !== "双页" && sheetView.mode !== "三页") sheetView.mode = "双页";
    var count = sheetViewCount(sheetView.mode);
    if (pageCount <= 1) {
      sheetView.start = 0;
    } else {
      var maxStart = Math.max(0, Math.floor((pageCount - 1) / count) * count);
      sheetView.start = Math.max(0, Math.min(Math.floor((Number(sheetView.start) || 0) / count) * count, maxStart));
    }
    return sheetView;
  }

    function sheetExportHtml(sheet) {
    var spec = applySheetPageMetrics(sheet);
    var pages = sheetQuestionPages(sheet.questions || [], sheet);
    var panels = Math.max(1, spec.panels || 1);
    var pageGap = clampNum(sheet.pageGap, 0, 200, 16);
    var html = "";
    for (var s = 0; s < Math.max(pages.length, 1); s += panels) {
      var sidePages = "";
      for (var p = 0; p < panels; p++) {
        var idx = s + p;
        if (idx < pages.length) sidePages += sheetPageHtml(sheet, pages[idx], idx, pages.length);
        else sidePages += sheetBlankPanelHtml(sheet);
      }
      html += '<div class="asheet-side"><div class="asheet-side-pages">' + sidePages + "</div>" + cornerMarkHtml(sheet) + "</div>";
    }
    return '<div class="asheet-spread" data-page-fill="' + (sheetPageFill(sheet.pageFill) ? "1" : "0") + '"><div class="asheet-pages multi" style="gap:' + pageGap + 'px;--sheet-page-gap:' + pageGap + 'px;--sheet-margin-h:' + spec.padX + 'px">' + html + "</div></div>";
  }

  function designerPdfFileName(sheet) {
    return String((sheet && sheet.name) || "答题卡").replace(/[\\/:*?"<>|]/g, "_").replace(/\.pdf$/i, "") + ".pdf";
  }

  function downloadDesignerPdfBlob(blob, filename) {
    var done = function () {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    };
    if (typeof SheetStudio !== "undefined" && SheetStudio.choosePdf && SheetStudio.savePdf) {
      return SheetStudio.choosePdf(filename).then(function (handle) {
        return SheetStudio.savePdf(blob, filename, handle);
      }).catch(function (e) {
        if (e && e.name === "AbortError") return;
        done();
      });
    }
    done();
    return Promise.resolve();
  }

  function showDesignerPdfPreview(blob, filename) {
    var url = URL.createObjectURL(blob);
    var modal = document.getElementById("designer-pdf-modal");
    if (!modal) {
      modal = document.createElement("dialog");
      modal.id = "designer-pdf-modal";
      modal.className = "designer-pdf-modal";
      document.body.appendChild(modal);
    }
    modal.innerHTML = '<div class="designer-pdf-modal-bar"><b>PDF 预览</b><span class="muted">' + escHtml(filename) + '</span>' +
      '<button type="button" class="btn btn-pri btn-sm" id="designer-pdf-save">另存为 PDF</button>' +
      '<button type="button" class="btn btn-default btn-sm" id="designer-pdf-close">关闭</button></div>' +
      '<iframe title="PDF 预览" class="designer-pdf-frame"></iframe>';
    modal.querySelector("iframe").src = url;
    function closeModal() {
      if (modal.open) modal.close();
      URL.revokeObjectURL(url);
      modal.innerHTML = "";
    }
    modal.querySelector("#designer-pdf-close").onclick = closeModal;
    modal.querySelector("#designer-pdf-save").onclick = function () {
      downloadDesignerPdfBlob(blob, filename).catch(function (e) {
        if (!(e && e.name === "AbortError")) toast((e && e.message) || "保存失败", "error");
      });
    };
    modal.addEventListener("close", function onClose() {
      modal.removeEventListener("close", onClose);
      URL.revokeObjectURL(url);
      modal.innerHTML = "";
    }, { once: true });
    if (typeof modal.showModal === "function") modal.showModal();
    else {
      modal.setAttribute("open", "open");
      modal.style.display = "block";
    }
  }


        function stripCssPrintBlocks(cssText) {
    var css = String(cssText || "");
    var out = "";
    var i = 0;
    while (i < css.length) {
      var at = css.indexOf("@media", i);
      if (at < 0) { out += css.slice(i); break; }
      var brace = css.indexOf("{", at);
      if (brace < 0) { out += css.slice(i); break; }
      var header = css.slice(at, brace);
      if (!/\bprint\b/.test(header)) {
        out += css.slice(i, brace + 1);
        i = brace + 1;
        continue;
      }
      out += css.slice(i, at);
      var depth = 0;
      var j = brace;
      for (; j < css.length; j++) {
        if (css[j] === "{") depth++;
        else if (css[j] === "}") {
          depth--;
          if (depth === 0) { j++; break; }
        }
      }
      i = j;
    }
    return out;
  }

  function sanitizeDesignerCssForPdf(cssText) {
    return stripCssPrintBlocks(cssText);
  }

  function buildDesignerPdfHtml(sheet, cssText, captured) {
    cssText = sanitizeDesignerCssForPdf(cssText);
    var pagesHtml = captured.sides.map(function (side) {
      return '<div class="export-page">' +
        '<div class="export-scale" style="width:' + side.naturalW + "px;height:" + side.naturalH + "px;transform:scale(" + side.scale + ')">' +
        side.html +
        "</div></div>";
    }).join("");
    return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>" + escHtml(sheet.name || "答题卡") + "</title><style>\n" +
      cssText + "\n" +
      "@page { size: " + captured.mmW + "mm " + captured.mmH + "mm; margin: 0; }\n" +
      "html, body { margin: 0; padding: 0; background: #fff; }\n" +
      "body { font-family: \"Microsoft YaHei\", \"宋体\", Tahoma, Helvetica, Arial, sans-serif; }\n" +
      ".export-page { width: " + captured.mmW + "mm; height: " + captured.mmH + "mm; margin: 0; padding: 0; overflow: hidden; page-break-after: always; box-sizing: border-box; position: relative; }\n" +
      ".export-page:last-child { page-break-after: auto; }\n" +
      ".export-scale { transform-origin: top left; }\n" +
      ".asheet-side { box-shadow: none !important; }\n" +
      ".asheet-side .asheet, .export-page .asheet { border: 0 !important; }\n" +
      ".sheet-insert-tools, .q-hover-bar, .sheet-add-wrap, .sec-title-eye, .sec-title-input { display: none !important; }\n" +
      "</style></head><body>" + pagesHtml + "</body></html>";
  }

  var designerCssCache = null;
  function loadDesignerCssText() {
    if (designerCssCache) return Promise.resolve(designerCssCache);
    var hrefs = [];
    Array.prototype.forEach.call(document.querySelectorAll('link[rel="stylesheet"]'), function (link) {
      var href = link.getAttribute("href");
      if (href) hrefs.push(href);
    });
    if (!hrefs.length) hrefs = ["/vendor/bootstrap.min.css", "/css/app.css", "/css/studio.css", "/css/designer.css"];
    return Promise.all(hrefs.map(function (href) {
      return fetch(href, { credentials: "same-origin" }).then(function (res) {
        if (!res.ok) throw new Error("无法加载样式");
        return res.text();
      });
    })).then(function (parts) {
      designerCssCache = parts.join("\n");
      return designerCssCache;
    });
  }

function sheetPreviewHtml(sheet) {
    var spec = applySheetPageMetrics(sheet);
    var pages = sheetQuestionPages(sheet.questions || [], sheet);
    var view = sheetViewState(sheet.id, pages.length);
    var count = sheetViewCount(view.mode);
    var panels = Math.max(1, spec.panels || 1);
    var pageGap = clampNum(sheet.pageGap, 0, 200, 16);
    var start = view.start;
    var end = start + count;
    var html = "";
    for (var s = Math.floor(start / panels) * panels; s < end; s += panels) {
      var sidePages = "";
      var shown = 0;
      for (var p = 0; p < panels; p++) {
        var idx = s + p;
        if (idx < start || idx >= end) continue;
        if (idx < pages.length) sidePages += sheetPageHtml(sheet, pages[idx], idx, pages.length);
        else sidePages += sheetBlankPanelHtml(sheet);
        shown++;
      }
      if (!shown) continue;
      var fullSide = start <= s && s + panels <= end;
      html += '<div class="asheet-side"><div class="asheet-side-pages">' + sidePages + "</div>" + (fullSide ? cornerMarkHtml(sheet) : "") + "</div>";
    }
    return '<div class="asheet-spread" data-page-fill="' + (sheetPageFill(sheet.pageFill) ? "1" : "0") + '"><div class="asheet-pages' + (count > 1 && pages.length > 1 ? " multi" : "") + '" style="gap:' + pageGap + 'px;--sheet-page-gap:' + pageGap + 'px;--sheet-margin-h:' + spec.padX + 'px">' + html + "</div></div>";
  }

  function sheetViewBarHtml() {
    return '<div class="sheet-view-bar" id="sheet-view-bar">' +
      '<div class="sheet-view-modes">' +
        '<button type="button" class="btn-view-mode" data-mode="单页" title="单页"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="4" y="1.5" width="8" height="13" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M6 4.2h4M6 6.4h4M6 8.6h4M6 10.8h3" stroke="currentColor" stroke-width="1.1"/></svg></button>' +
        '<button type="button" class="btn-view-mode" data-mode="双页" title="双页"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.4" y="2.2" width="6" height="11.4" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="8.6" y="2.2" width="6" height="11.4" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></button>' +
        '<button type="button" class="btn-view-mode" data-mode="三页" title="三页"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="0.7" y="2.8" width="4.2" height="10.4" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1"/><rect x="5.9" y="2.8" width="4.2" height="10.4" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1"/><rect x="11.1" y="2.8" width="4.2" height="10.4" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.1"/></svg></button>' +
      "</div>" +
      '<div class="sheet-view-nav">' +
        '<button type="button" class="btn btn-default btn-xs" id="btn-sheet-prev">首页</button>' +
        '<span id="sheet-page-label">1</span>' +
        '<button type="button" class="btn btn-default btn-xs" id="btn-sheet-next">下一页</button>' +
      "</div>" +
    "</div>";
  }

  function syncSheetViewBar(sheet) {
    var pages = sheetQuestionPages((sheet && sheet.questions) || [], sheet);
    var view = sheetViewState(sheet && sheet.id, pages.length);
    var count = sheetViewCount(view.mode);
    var last = Math.min(pages.length, view.start + count);
    var label = last > view.start + 1 ? (view.start + 1) + "-" + last : String(view.start + 1);
    $("#sheet-page-label").text(label);
    $(".btn-view-mode").removeClass("active");
    $('.btn-view-mode[data-mode="' + view.mode + '"]').addClass("active");
    var canPrev = view.start > 0;
    var canNext = view.start + count < pages.length;
    $("#btn-sheet-prev").text(canPrev ? "上一页" : "首页").prop("disabled", !canPrev);
    $("#btn-sheet-next").prop("disabled", !canNext);
    $("#sheet-view-bar").toggle(pages.length > 1);
  }

  function sheetPageBox(page) {
    var box = page.getBoundingClientRect();
    var scale = page.offsetWidth ? box.width / page.offsetWidth : 1;
    return { top: box.top, scale: scale || 1 };
  }

  function sheetContentBottom(page) {
    var main = page.querySelector(".asheet-main");
    var box = sheetPageBox(page);
    var bottom = box.top;
    if (!main) return 0;
    Array.prototype.forEach.call(main.querySelectorAll(".asheet-sec, .choice-item, .blank-item, .sub-item, .sub-lines i, .sub-first i, .fill-blank, .fill-extra, .cn-essay-row, .cn-essay-gap, .sheet-add-wrap"), function (child) {
      var rect = child.getBoundingClientRect();
      var margin = (parseFloat(window.getComputedStyle(child).marginBottom) || 0) * box.scale;
      if (rect.bottom + margin > bottom) bottom = rect.bottom + margin;
    });
    return (bottom - box.top) / box.scale;
  }

  function setPageLineGap(page, gap) {
    var value = gap + "px";
    page.style.setProperty("--answer-line-gap", value);
    Array.prototype.forEach.call(page.querySelectorAll(".sub-grid"), function (grid) {
      grid.style.setProperty("--answer-line-gap", value);
    });
    Array.prototype.forEach.call(page.querySelectorAll(".sub-item.essay .sub-lines i"), function (line) {
      line.style.height = value;
    });
  }

  function sheetFillTarget(page) {
    var box = sheetPageBox(page);
    var frames = page.querySelectorAll(".asheet-qframe");
    var frame = frames.length ? frames[frames.length - 1] : null;
    var pad = parseFloat(window.getComputedStyle(page).paddingBottom) || 68;
    var target = page.offsetHeight - pad;
    if (frame) {
      var style = window.getComputedStyle(frame);
      var inset = (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderBottomWidth) || 0) + 6;
      target = (frame.getBoundingClientRect().bottom - box.top) / box.scale - inset;
    }
    var plus = page.querySelector(".sheet-add-wrap");
    if (plus) {
      var plusTop = (plus.getBoundingClientRect().top - box.top) / box.scale - 4;
      if (plusTop < target) target = plusTop;
    }
    return target;
  }

  function applyPageAdapt(page, extra, baseGap) {
    if (page.querySelector(".cn-essay")) return; // essay template fixed
    var api = typeof SheetBalanceLayout !== "undefined" ? SheetBalanceLayout : null;
    var capped = api && api.clampAdaptGap ? api.clampAdaptGap(baseGap, extra) : { gap: baseGap + Math.max(0, extra || 0), extra: Math.max(0, extra || 0) };
    setPageLineGap(page, capped.gap);
    var fillMax = api ? api.FILL_ITEM_GAP_MAX_PX : 22;
    Array.prototype.forEach.call(page.querySelectorAll(".blank-item, .fill-custom-item"), function (item, index, list) {
      // cap spacing between fill-in items; prefixes/joiners unchanged
      if (index < list.length - 1) {
        var cur = parseFloat(item.style.marginBottom) || 0;
        var add = Math.min(capped.extra, Math.max(0, fillMax - cur));
        item.style.marginBottom = add > 0 ? add + "px" : item.style.marginBottom;
      }
    });
    Array.prototype.forEach.call(page.querySelectorAll(".choice-col"), function (col) {
      // choice area: do not stretch
    });
  }

  function fillChineseEssayPage(page) {
    var essay = page.querySelector(".cn-essay");
    if (!essay) return;
    var rows = essay.querySelectorAll(".cn-essay-row");
    if (!rows.length) return;
    Array.prototype.forEach.call(rows, function (row) {
      row.style.height = "";
      Array.prototype.forEach.call(row.querySelectorAll("i"), function (cell) {
        cell.style.height = "";
        cell.style.aspectRatio = "";
      });
    });
    var word = chineseEssayWordSpec();
    if (word) {
      essay.classList.add("cn-essay-word");
      essay.style.setProperty("--essay-table-w", word.tableW + "px");
      var sep = essay.querySelectorAll(".cn-essay-gap, .cn-essay-mark");
      var box = sheetPageBox(page);
      var limit = page.querySelector(".sheet-add-wrap");
      var frames = page.querySelectorAll(".asheet-qframe");
      var frame = frames.length ? frames[frames.length - 1] : null;
      var target = limit
        ? (limit.getBoundingClientRect().top - box.top) / box.scale - 6
        : frame
          ? (frame.getBoundingClientRect().bottom - box.top) / box.scale - 4
          : page.offsetHeight - 4;
      essay.style.setProperty("--essay-row-h", word.rowH + "px");
      essay.style.setProperty("--essay-gap", word.gap + "px");
      Array.prototype.forEach.call(rows, function (row) {
        row.style.height = word.rowH + "px";
        Array.prototype.forEach.call(row.querySelectorAll("i"), function (cell) {
          cell.style.height = word.rowH + "px";
          cell.style.aspectRatio = "auto";
        });
      });
      Array.prototype.forEach.call(sep, function (gap) { gap.style.height = word.gap + "px"; });
      var last = essay.lastElementChild;
      var extra = target - (last.getBoundingClientRect().bottom - box.top) / box.scale;
      if (extra > 0) {
        var baseTotal = rows.length * word.rowH + sep.length * word.gap;
        var scale = baseTotal > 0 ? (baseTotal + extra) / baseTotal : 1;
        var rowH = word.rowH * scale;
        var gapH = word.gap * scale;
        essay.style.setProperty("--essay-row-h", rowH + "px");
        essay.style.setProperty("--essay-gap", gapH + "px");
        Array.prototype.forEach.call(rows, function (row) {
          row.style.height = rowH + "px";
          Array.prototype.forEach.call(row.querySelectorAll("i"), function (cell) {
            cell.style.height = rowH + "px";
          });
        });
        Array.prototype.forEach.call(sep, function (gap) { gap.style.height = gapH + "px"; });
      }
      essay.style.setProperty("--essay-cols", String(rows[0].querySelectorAll("i").length || 1));
      return;
    }
    var box = sheetPageBox(page);
    var limit = page.querySelector(".sheet-add-wrap");
    var frames = page.querySelectorAll(".asheet-qframe");
    var frame = frames.length ? frames[frames.length - 1] : null;
    var target = limit
      ? (limit.getBoundingClientRect().top - box.top) / box.scale - 6
      : frame
        ? (frame.getBoundingClientRect().bottom - box.top) / box.scale - 8
        : page.offsetHeight - 8;
    var last = rows[rows.length - 1];
    var extra = target - (last.getBoundingClientRect().bottom - box.top) / box.scale;
    if (extra >= 2) {
      var add = extra / rows.length;
      Array.prototype.forEach.call(rows, function (row) {
        var h = row.offsetHeight + add;
        row.style.height = h + "px";
        Array.prototype.forEach.call(row.querySelectorAll("i"), function (cell) {
          cell.style.height = h + "px";
          cell.style.aspectRatio = "auto";
        });
      });
    }
    essay.style.setProperty("--essay-cols", String(rows[0].querySelectorAll("i").length || 1));
    essay.style.setProperty("--essay-row-h", rows[0].offsetHeight + "px");
  }

  function fillChineseEssayPages() {
    var host = document.getElementById("sheet-live");
    if (!host) return;
    Array.prototype.forEach.call(host.querySelectorAll(".asheet"), fillChineseEssayPage);
    var sample = host.querySelector(".cn-essay-row i");
    if (sample && sample.offsetWidth && sample.offsetHeight) {
      Array.prototype.forEach.call(host.querySelectorAll(".asheet"), function (page) {
        page.style.setProperty("--essay-cell-w", sample.offsetWidth + "px");
        page.style.setProperty("--essay-cell-h", sample.offsetHeight + "px");
      });
    }
  }

  function alignAnswerFrameBottoms(root) {
    root = root || document.getElementById("sheet-live");
    if (!root) return;
    var fillOn = false;
    try {
      var spread = root.querySelector(".asheet-spread");
      fillOn = !!(spread && spread.getAttribute("data-page-fill") === "1");
    } catch (eFill) {}

    function pageNoOf(page) {
      var t = ((page.querySelector(".asheet-foot-page") || {}).textContent || "");
      var m = t.match(/第(\d+)页/);
      return m ? Number(m[1]) : 0;
    }
    function panelsOf() {
      try {
        if (typeof sheet !== "undefined" && sheet) {
          var spec = applySheetPageMetrics(sheet);
          return Math.max(1, spec.panels || 1);
        }
      } catch (eP) {}
      return 3;
    }
    function isEssayPage(page) {
      return !!page.querySelector(".cn-essay");
    }
    function isBlankPage(page) {
      return page.classList.contains("asheet-blank-panel") || page.classList.contains("paper-blank") || !!page.querySelector(".paper-blank");
    }
    function lastAnswer(page) {
      var answers = Array.prototype.filter.call(page.querySelectorAll(".asheet-answer"), function (a) {
        return !a.classList.contains("choice-answer");
      });
      return answers.length ? answers[answers.length - 1] : null;
    }
    function resetFrame(ans) {
      ans.style.height = "";
      ans.style.minHeight = "";
      var q = ans.querySelector(".asheet-qframe");
      if (q) { q.style.height = ""; q.style.minHeight = ""; q.style.flex = ""; }
    }
    function scaleOf(page) {
      var r = page.getBoundingClientRect();
      var h = page.offsetHeight || 1;
      return (r.height > 0 && h > 0) ? (r.height / h) : 1;
    }
    function collectItems(scope) {
      var pages = Array.prototype.filter.call(scope.querySelectorAll(".asheet"), function (page) {
        if (isEssayPage(page) || isBlankPage(page)) return false;
        return !!lastAnswer(page);
      });
      var items = [];
      pages.forEach(function (page) {
        var ans = lastAnswer(page);
        if (!ans) return;
        items.push({ page: page, ans: ans, foot: page.querySelector(".asheet-foot"), no: pageNoOf(page) });
      });
      return items;
    }
    function measureSideTargets(items, panels) {
      var groups = {};
      items.forEach(function (it) {
        resetFrame(it.ans);
      });
      items.forEach(function (it) {
        var side = it.no > 0 ? Math.floor((it.no - 1) / panels) : 0;
        if (!groups[side]) groups[side] = [];
        groups[side].push(it);
      });
      var targets = {};
      Object.keys(groups).forEach(function (side) {
        var list = groups[side];
        var natural = -Infinity;
        var limit = Infinity;
        list.forEach(function (it) {
          var scale = scaleOf(it.page) || 1;
          var pr = it.page.getBoundingClientRect();
          var b = (it.ans.getBoundingClientRect().bottom - pr.top) / scale;
          if (b > natural) natural = b;
          if (it.foot) {
            var ft = it.foot.getBoundingClientRect();
            var sr = it.page.getBoundingClientRect();
            if (ft.top > sr.top + sr.height * 0.55) {
              var lim = (ft.top - pr.top) / scale - 2 / scale;
              if (lim < limit) limit = lim;
            }
          }
        });
        if (!isFinite(natural)) return;
        var shared = natural;
        // Non-essay frames share the footer line of their side, including when
        // the editor mounts only part of that side. pageFill on uses the same
        // footer line; line spacing is left unchanged.
        if (isFinite(limit)) shared = limit;
        else shared = natural;
        targets[side] = shared;
      });
      return targets;
    }
    function applyTargets(items, targets, panels) {
      items.forEach(function (it) {
        var side = it.no > 0 ? Math.floor((it.no - 1) / panels) : 0;
        var shared = targets[side];
        if (!isFinite(shared)) return;
        var scale = scaleOf(it.page) || 1;
        var pr = it.page.getBoundingClientRect();
        var desired = pr.top + shared * scale;
        var r = it.ans.getBoundingClientRect();
        var ansScale = (it.ans.offsetHeight > 0 && r.height > 0) ? (r.height / it.ans.offsetHeight) : scale;
        if (!ansScale) ansScale = 1;
        var extra = (desired - r.bottom) / ansScale;
        if (extra <= 0.5) return;
        var h = it.ans.offsetHeight + extra;
        it.ans.style.boxSizing = "border-box";
        it.ans.style.height = h + "px";
        it.ans.style.minHeight = h + "px";
        it.ans.style.display = "flex";
        it.ans.style.flexDirection = "column";
        var q = it.ans.querySelector(".asheet-qframe");
        if (q) {
          q.style.flex = "1 1 auto";
          q.style.minHeight = "0";
        }
      });
    }

    var panels = panelsOf();
    var visible = collectItems(root);
    if (!visible.length) return;

    var targets = null;
    var probe = null;
    var needProbe = false;
    try {
      needProbe = typeof sheet !== "undefined" && sheet && typeof sheetExportHtml === "function" && root.id === "sheet-live";
    } catch (eN) {}
    if (needProbe) {
      try {
        probe = document.createElement("div");
        probe.style.cssText = "position:fixed;left:-100000px;top:0;width:5000px;height:auto;opacity:0;pointer-events:none;z-index:-1;";
        probe.innerHTML = sheetExportHtml(sheet);
        document.body.appendChild(probe);
        var probeItems = collectItems(probe);
        if (probeItems.length) targets = measureSideTargets(probeItems, panels);
      } catch (eProbe) {
        targets = null;
      } finally {
        if (probe && probe.parentNode) probe.parentNode.removeChild(probe);
      }
    }
    if (!targets) targets = measureSideTargets(visible, panels);
    else visible.forEach(function (it) { resetFrame(it.ans); });
    applyTargets(visible, targets, panels);
  }
  function fillSheetPage(page) {
    if (page.querySelector(".cn-essay")) return;
    var locked = page.offsetHeight;
    page.style.height = locked + "px";
    page.classList.add("page-fit");
    var api = typeof SheetBalanceLayout !== "undefined" ? SheetBalanceLayout : null;
    // fillSheetPage 在 SheetDesigner 顶层，拿不到 renderSheetEdit 闭包里的 sheet。
    var live = (typeof window !== "undefined" && window.__yyjSheet) ? window.__yyjSheet : null;
    var sideGap = (live && Number(live.answerLineGap) > 0) ? Number(live.answerLineGap) : null;
    var hasPlan = !!(live && live.layoutPlan && live.layoutPlan.gapPx);
    var planned = sideGap || (hasPlan ? live.layoutPlan.gapPx : null);
    var baseGap = sideGap || parseFloat(page.style.getPropertyValue("--answer-line-gap")) || planned || (api ? api.LINE_GAP_TARGET_PX : 29);
    // 自适应可以从底稿的紧凑行距（如 18px）向上拉开，只受上限约束；不因低于 6mm 而先抬高或拒绝。
    // 右侧栏手动改过行距后，显示行距锁定为该值，自适应不再拉开。
    var manualGap = !!(live && live.answerLineGapManual);
    if (api) baseGap = Math.min(api.LINE_GAP_MAX_PX, Math.max(12, baseGap));
    var target = sheetFillTarget(page);
    setPageLineGap(page, baseGap);
    if (manualGap) return;
    if (sheetContentBottom(page) >= target - 2) return;
    var lo = 0;
    var maxExtra = api ? Math.max(0, api.LINE_GAP_MAX_PX - baseGap) : 4;
    var hi = Math.min(maxExtra, Math.max(0, target - sheetContentBottom(page)));
    for (var i = 0; i < 12; i++) {
      var mid = (lo + hi) / 2;
      applyPageAdapt(page, mid, baseGap);
      if (sheetContentBottom(page) < target - 1) lo = mid;
      else hi = mid;
    }
    applyPageAdapt(page, lo, baseGap);
  }

  function applyPageFill() {
    var host = document.getElementById("sheet-live");
    var spread = host && host.querySelector(".asheet-spread");
    if (!spread || spread.getAttribute("data-page-fill") !== "1") return;
    Array.prototype.forEach.call(spread.querySelectorAll(".asheet"), fillSheetPage);
  }


  var designerZoomPercent = 100;
  function designerPreviewZoom() {
    var input = document.getElementById("designer-zoom");
    var value = input ? Number(input.value) : designerZoomPercent;
    if (!isFinite(value) || value <= 0) value = 100;
    designerZoomPercent = value;
    return value / 100;
  }
  function applyDesignerProofZoom() {
    var host = document.getElementById("sheet-live");
    if (!host) return;
    var zoom = designerPreviewZoom();
    Array.prototype.forEach.call(host.querySelectorAll(".designer-proof img"), function (img) {
      img.style.width = "calc(min(100%, 1100px) * " + zoom + ")";
      img.style.maxWidth = "none";
    });
  }

  function fitSheetSpread() {
    var host = document.getElementById("sheet-live");
    if (!host) return;
    var spread = host.querySelector(".asheet-spread");
    var pages = host.querySelector(".asheet-pages");
    if (!spread || !pages) return;
    pages.style.transform = "none";
    pages.style.left = "0";
    spread.style.height = "auto";
    try { alignAnswerFrameBottoms(host); } catch (eAlign) {}
    applyPageFill();
    fillChineseEssayPages();
    var cs = window.getComputedStyle(host);
    var availW = Math.max(160, host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
    var availH = Math.max(160, host.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
    var naturalW = pages.offsetWidth;
    var naturalH = pages.offsetHeight;
    var multi = pages.querySelectorAll(".asheet").length > 1;
    var scale = Math.min(1, availW / 760);
    if (multi) {
      if (naturalW > availW) scale = Math.min(scale, availW / naturalW);
      if (naturalH * scale > availH) scale = Math.min(scale, availH / naturalH);
    }
    scale = Math.max(0.28, Math.min(1, scale));
    var userZoom = designerPreviewZoom();
    scale = scale * userZoom;
    pages.style.transformOrigin = "top left";
    pages.style.transform = "scale(" + scale + ")";
    pages.style.left = Math.max(0, (availW - naturalW * scale) / 2) + "px";
    spread.style.width = Math.max(availW, Math.ceil(naturalW * scale)) + "px";
    spread.style.height = Math.ceil(naturalH * scale) + "px";
    host.setAttribute("data-spread-scale", String(Math.round(scale * 1000) / 1000));
    applyDesignerProofZoom();
  }

  var sheetUndo = null;
  $(document).off("keydown.yyjUndo").on("keydown.yyjUndo", function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if (String(e.key || "").toLowerCase() !== "z") return;
    if (!$(".designer-page").length || !sheetUndo || !sheetUndo.undo) return;
    var el = e.target;
    var tag = String(el && el.tagName || "").toLowerCase();
    var type = String(el && el.type || "").toLowerCase();
    if (tag === "textarea" || (el && el.isContentEditable)) return;
    if (tag === "input" && type !== "radio" && type !== "checkbox" && type !== "button" && type !== "submit") return;
    e.preventDefault();
    sheetUndo.undo();
  });

  function questionRowHtml(q) {
    normalizeQuestionMajor(q);
    return "<tr>" +
      "<td><input class='form-control input-sm q-no' value='" + q.no + "'></td>" +
      "<td><select class='form-control input-sm q-type'><option" + (q.type === "客观题" ? " selected" : "") + ">客观题</option><option" + (q.type === "主观题" ? " selected" : "") + ">主观题</option></select></td>" +
      "<td><input class='form-control input-sm q-qtype' value='" + escAttr(questionKindLabel(q)) + "' readonly>" +
        "<input type='hidden' class='q-qtype-raw' value='" + escAttr(q.qType || "") + "'>" +
        "<input type='hidden' class='q-choice-mode' value='" + escAttr(q.choiceMode || "") + "'>" +
        "<input type='hidden' class='q-opt-count' value='" + escAttr(q.optionCount || 4) + "'>" +
        "<input type='hidden' class='q-opt-style' value='" + escAttr(q.optionStyle || "大写字母") + "'>" +
        "<input type='hidden' class='q-section' value='" + escAttr(q.sectionTitle || "") + "'>" +
        "<input type='hidden' class='q-hide-section-title' value='" + (q.hideSectionTitle ? "1" : "0") + "'>" +
        "<input type='hidden' class='q-hide-question' value='" + (q.hideQuestion ? "1" : "0") + "'>" +
        "<input type='hidden' class='q-layout' value='" + escAttr(q.layout || "") + "'>" +
        "<input type='hidden' class='q-lines' value='" + escAttr(q.lineCount || "") + "'>" +
        "<input type='hidden' class='q-show-lines' value='" + (q.showLines === false ? "0" : "1") + "'>" +
        "<input type='hidden' class='q-parent-no-style' value='" + escAttr(storedParentNoStyle(q)) + "'>" +
        "<input type='hidden' class='q-hide-parent-no' value='" + (storedParentNoStyle(q) === "隐藏" ? "1" : "0") + "'>" +
        "<input type='hidden' class='q-blank-count' value='" + escAttr(q.blankCount || "") + "'>" +
        "<input type='hidden' class='q-blank-rows' value='" + escAttr(q.blankRows || "") + "'>" +
        "<input type='hidden' class='q-blanks-per-row' value='" + escAttr(q.blanksPerRow || "") + "'>" +
        "<input type='hidden' class='q-lines-per-blank' value='" + escAttr(q.linesPerBlank || "") + "'>" +
        "<input type='hidden' class='q-fill-custom' value='" + (q.fillCustom ? "1" : "0") + "'>" +
        "<input type='hidden' class='q-fill-parts' value='" + escAttr(JSON.stringify(fillParts(q, fillPartFallbackScore(q)))) + "'>" +
        "<input type='hidden' class='q-item-cols' value='" + escAttr(q.itemCols || "") + "'>" +
        "<input type='hidden' class='q-essay-page-cols' value='" + escAttr(JSON.stringify(String(q.qType || "").indexOf("作文") >= 0 ? chineseEssayPageColsList(q) : (q.essayPageCols || []))) + "'>" +
        "<input type='hidden' class='q-sub-count' value='" + escAttr(q.subCount || 0) + "'>" +
        "<input type='hidden' class='q-sub-style' value='" + escAttr(subStyleName(q.subStyle) === "(1)" ? "(1)" : "1.") + "'>" +
        "<input type='hidden' class='q-subs' value='" + escAttr(JSON.stringify(answerSubs(q))) + "'>" +
        "<input type='hidden' class='q-page-break' value='" + (q.pageBreak ? "1" : "0") + "'>" +
        "<input type='hidden' class='q-essay-start' value='" + (Number(q.essayStartPage) || 0) + "'>" +
        "<input type='hidden' class='q-choice-direction' value='" + escAttr(choiceDirectionName(q.choiceDirection)) + "'>" +
        "<input type='hidden' class='q-choice-align' value='" + escAttr(choiceAlignName(q.choiceAlign)) + "'>" +
        "<input type='hidden' class='q-choice-left-gap' value='" + (choiceLeftGapValue(q.choiceLeftGap) === null ? "" : choiceLeftGapValue(q.choiceLeftGap)) + "'>" +
        "<input type='hidden' class='q-independent' value='" + (q.independent ? "1" : "0") + "'>" +
        "<input type='hidden' class='q-independent-gap' value='" + independentGapPx(q.independentGap) + "'></td>" +
      "<td><input class='form-control input-sm q-score' value='" + q.score + "'></td>" +
      "<td><textarea class='form-control input-sm q-answer' rows='" + (q.type === "客观题" ? 1 : 3) + "'>" + escHtml(q.answer || "") + "</textarea></td>" +
      "<td><input class='form-control input-sm q-know' value='" + escAttr(q.knowledge || "") + "'></td>" +
      "<td><a class='col-del btn-del-q'>删除</a></td></tr>";
  }

  function collectSheetQuestions(sheet) {
    var questions = [];
    $("#q-table tbody tr").each(function (i) {
      questions.push({
        id: (sheet.questions[i] && sheet.questions[i].id) || ("q_" + Date.now() + "_" + i),
        no: Number($(this).find(".q-no").val()),
        type: $(this).find(".q-type").val(),
        qType: $(this).find(".q-qtype-raw").val() || String($(this).find(".q-qtype").val() || "").replace(/（.*$/, ""),
        score: Number($(this).find(".q-score").val()),
        answer: $.trim($(this).find(".q-answer").val() || ""),
        options: $(this).find(".q-type").val() === "客观题" && String($(this).find(".q-qtype-raw").val() || $(this).find(".q-qtype").val() || "").indexOf("填空") < 0 ? optionLetters({ qType: $(this).find(".q-qtype-raw").val(), optionCount: $(this).find(".q-opt-count").val(), optionStyle: $(this).find(".q-opt-style").val() }).join(",") : "",
        choiceMode: $(this).find(".q-choice-mode").val() || "",
        optionCount: Number($(this).find(".q-opt-count").val()) || 4,
        optionStyle: $(this).find(".q-opt-style").val() || "大写字母",
        sectionTitle: $(this).find(".q-section").val() || "",
        hideSectionTitle: $(this).find(".q-hide-section-title").val() === "1",
        hideQuestion: $(this).find(".q-hide-question").val() === "1",
        layout: $(this).find(".q-layout").val() || "",
        lineCount: Number($(this).find(".q-lines").val()) || 0,
        showLines: $(this).find(".q-show-lines").val() !== "0",
        hideParentNo: $(this).find(".q-parent-no-style").val() === "隐藏" || $(this).find(".q-hide-parent-no").val() === "1",
        parentNoStyle: storedParentNoStyle({ parentNoStyle: $(this).find(".q-parent-no-style").val(), hideParentNo: $(this).find(".q-hide-parent-no").val() === "1" }),
        blankCount: Number($(this).find(".q-blank-count").val()) || 0,
        blankRows: Number($(this).find(".q-blank-rows").val()) || 0,
        blanksPerRow: Number($(this).find(".q-blanks-per-row").val()) || 0,
        linesPerBlank: Number($(this).find(".q-lines-per-blank").val()) || 0,
        fillCustom: $(this).find(".q-fill-custom").val() === "1",
        fillParts: parseFillParts($(this).find(".q-fill-parts").val()),
        itemCols: Number($(this).find(".q-item-cols").val()) || 0,
        essayPageCols: parseEssayPageCols($(this).find(".q-essay-page-cols").val()),
        subCount: Number($(this).find(".q-sub-count").val()) || 0,
        subStyle: subStyleName($(this).find(".q-sub-style").val()),
        subs: parseAnswerSubs($(this).find(".q-subs").val()),
        pageBreak: $(this).find(".q-page-break").val() === "1",
        essayStartPage: Number($(this).find(".q-essay-start").val()) || 0,
        choiceDirection: choiceDirectionName($(this).find(".q-choice-direction").val()),
        choiceAlign: choiceAlignName($(this).find(".q-choice-align").val()),
        choiceLeftGap: choiceLeftGapValue($(this).find(".q-choice-left-gap").val()),
        independent: $(this).find(".q-independent").val() === "1",
        independentGap: independentGapPx($(this).find(".q-independent-gap").val()),
        knowledge: $(this).find(".q-know").val()
      });
      var last = questions[questions.length - 1];
      var prev = sheet.questions && sheet.questions[i];
      if (prev && Array.isArray(prev.lineSpans) && prev.lineSpans.length) last.lineSpans = prev.lineSpans;
      if (prev && prev.parentLineCount) last.parentLineCount = prev.parentLineCount;
      normalizeQuestionMajor(last);
      if (last.qType === "解答题" && last.subCount) {
        last.subs = answerSubs(last);
        if (prev && Array.isArray(prev.subs)) {
          last.subs.forEach(function (sub, si) {
            if (prev.subs[si] && Array.isArray(prev.subs[si].lineSpans) && prev.subs[si].lineSpans.length) sub.lineSpans = prev.subs[si].lineSpans;
            if (prev.subs[si] && prev.subs[si].pageBreak) sub.pageBreak = true;
          });
        }
        last.score = answerSubScoreTotal(last.subs);
      }
    });
    return questions;
  }

// Rebuild an imported answer-sheet PDF as editable designer content.
function reconstructDesignerFromPdf(pages, meta, sheet) {
  var compact = function (t) { return String(t || "").replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[（]/g, "(").replace(/[）]/g, ")").replace(/\s+/g, ""); };
  pages = Array.isArray(pages) ? pages : [];
  meta = Array.isArray(meta) ? meta : [];
  if (!pages.length) return null;
  var panels = [];
  var allText = [];
  function detectPageColumns(p, mi) {
    var cols = Number((mi && mi.columns) || p.columns) || 0;
    if (cols >= 1 && cols <= 3) return cols;
    var tall = (p.boxes || []).filter(function (b) { return b[3] > 0.45 && b[2] > 0.18; })
      .sort(function (a, b) { return a[0] - b[0]; });
    if (tall.length >= 2 && tall.length <= 3) return tall.length;
    var xs = (p.lines || []).map(function (l) { return l[1] + l[3] / 2; }).filter(function (x) { return x > 0.02 && x < 0.98; }).sort(function (a, b) { return a - b; });
    if (xs.length >= 8) {
      var gaps = [];
      for (var gi = 1; gi < xs.length; gi++) if (xs[gi] - xs[gi - 1] > 0.12) gaps.push((xs[gi] + xs[gi - 1]) / 2);
      if (gaps.length === 1) return 2;
      if (gaps.length >= 2) return 3;
    }
    return 1;
  }
  pages.forEach(function (p, pi) {
    var cols = detectPageColumns(p, meta[pi]);
    if (cols < 1 || cols > 3) cols = 1;
    var rawLines = (p.lines || []).slice();
    // Choice numbers are sometimes separate text items from their "[A] [B]" options.
    var merged = [];
    rawLines.forEach(function (l) {
      var t = compact(l[0]);
      if (/^\[A\]\[B\]/.test(t)) {
        var num = rawLines.filter(function (o) {
          return /^\d{1,3}$/.test(compact(o[0])) && o[1] + o[3] <= l[1] + 0.004 && l[1] - (o[1] + o[3]) < 0.03 && Math.abs((o[2] + o[4] / 2) - (l[2] + l[4] / 2)) < 0.012;
        }).sort(function (a, b) { return b[1] - a[1]; })[0];
        if (num) {
          merged.push([compact(num[0]) + " " + l[0], num[1], Math.min(num[2], l[2]), l[1] + l[3] - num[1], Math.max(num[4], l[4])]);
          num._used = true;
          return;
        }
      }
      merged.push(l);
    });
    rawLines = merged.filter(function (l) { return !l._used; });
    var lines = rawLines.map(function (l) {
      return { text: compact(l[0]), raw: String(l[0] || ""), x: l[1], y: l[2], w: l[3], h: l[4], cx: l[1] + l[3] / 2 };
    });
    lines.forEach(function (l) { allText.push(l); });
    for (var c = 0; c < cols; c++) {
      var x0 = c / cols, x1 = (c + 1) / cols;
      var inPanel = function (x) { return x >= x0 - 0.001 && x < x1 + 0.001; };
      panels.push({
        page: pi, col: c, cols: cols, x0: x0, x1: x1,
        lines: lines.filter(function (l) { return inPanel(l.cx); }).sort(function (a, b) { return a.y - b.y || a.x - b.x; }),
        rules: (p.rules || []).filter(function (r) { return inPanel(r[0] + r[2] / 2); }),
        fills: (p.fills || []).filter(function (f) { return inPanel(f[0] + f[2] / 2); })
      });
    }
  });
  var uidSeq = 0;
  var newId = function () { uidSeq++; return "q_pdf_" + Date.now().toString(36) + "_" + uidSeq; };
  var scoreOf = function (t) {
    var m = t.match(/[（(](\d+(?:\.\d+)?)分[)）]/);
    return m ? Number(m[1]) : null;
  };
  var questions = [];
  var inserts = [];
  var section = "";
  var sectionSeen = false;
  var lastQuestion = null;
  var panelFirstQuestion = [];
  var choiceColsGuess = 0;
  var essayPanels = 0;

  function rulesBetween(panel, y0, y1) {
    var ys = [];
    panel.rules.forEach(function (r) {
      var y = r[1];
      if (y > y0 + 0.004 && y < y1 - 0.002) {
        if (!ys.some(function (v) { return Math.abs(v - y) < 0.004; })) ys.push(y);
      }
    });
    return ys.length;
  }
  function panelBottom(panel) { return 0.9; }

  panels.forEach(function (panel, panelIndex) {
    var lines = panel.lines;
    var choiceHead = lines.filter(function (l) { return /选择题/.test(l.text) && l.text.length < 30; })[0];
    if (choiceHead) {
      var bare = lines.filter(function (l) { return /^\d{1,3}$/.test(l.text) && l.y > choiceHead.y; });
      if (bare.length >= 3) {
        var bx0 = Math.min.apply(null, bare.map(function (l) { return l.x; }));
        var by0 = Math.min.apply(null, bare.map(function (l) { return l.y; }));
        var by1 = Math.max.apply(null, bare.map(function (l) { return l.y + l.h; }));
        panel.choiceBox = [bx0 - 0.02, by0 - 0.01, Math.max(0.28, Math.max.apply(null, bare.map(function (l) { return l.x + l.w; })) - bx0 + 0.04), by1 - by0 + 0.02];
        var per = choiceHead.text.match(/每题(\d+(?:\.\d+)?)分/);
        if (per) panel.choiceScore = Number(per[1]);
      }
    }
    var marks = [];
    lines.forEach(function (l, i) {
      var t = l.text;
      if (/^\d{1,3}\[A\]\[B\]/.test(t)) { marks.push({ kind: "choice", line: l, i: i }); return; }
      if (/^\d{1,3}$/.test(t) && panel.choiceBox && l.cx >= panel.choiceBox[0] && l.cx <= panel.choiceBox[0] + panel.choiceBox[2] && l.y >= panel.choiceBox[1] - 0.005 && l.y <= panel.choiceBox[1] + panel.choiceBox[3] + 0.005) {
        marks.push({ kind: "choice", line: l, i: i, bare: true }); return;
      }
      if (/^[一二三四五六七八九十]+[、.．]/.test(t) && !/^\d/.test(t) && t.length <= 30) { marks.push({ kind: "section", line: l, i: i }); return; }
      if (/^第[ⅠⅡⅢIVX一二三]+卷/.test(t) || (/^非选择题/.test(t) && t.length < 12) || (/^选择题[（(]/.test(t) && t.length < 30)) { marks.push({ kind: "banner", line: l, i: i }); return; }
      var qm = t.match(/^(\d{1,3})[.、．]/) || t.match(/^(\d{1,3})[（(]\d+(?:\.\d+)?分/);
      if (qm && !/^\d+[.、．]\D*答题前/.test(t)) {
        // numbered instructions in 注意事项 are long sentences; question labels are short or carry a score
        var rest = t.slice(qm[0].length);
        if (scoreOf(t) != null || rest.length <= 12) { marks.push({ kind: "question", no: Number(qm[1]), line: l, i: i }); return; }
      }
      var sm = t.match(/^[（(](\d{1,2})[)）]/);
      if (sm && scoreOf(t) != null) { marks.push({ kind: "sub", line: l, i: i }); return; }
      if (/^题目[:：]/.test(t)) { marks.push({ kind: "essaytitle", line: l, i: i }); return; }
    });
    var isEssayPanel = marks.some(function (m) { return m.kind === "essaytitle"; }) && !marks.some(function (m) { return m.kind === "choice"; });
    marks.forEach(function (m, mi) {
      var l = m.line;
      var nextY = panelBottom(panel);
      for (var k = mi + 1; k < marks.length; k++) {
        if (marks[k].kind === "banner") continue;
        nextY = marks[k].line.y;
        break;
      }
      if (m.kind === "section") {
        section = l.text.replace(/[（(]共\d+(?:\.\d+)?分[)）]$/, "");
        sectionSeen = true;
        m.sectionTitle = section;
        var laterQuestion = marks.slice(mi + 1).some(function (o) { return o.kind === "question"; });
        var essayHere = /写作|作文/.test(l.text) && !laterQuestion && (isEssayPanel || lines.some(function (o) { return /^题目[:：]/.test(o.text); }));
        if (!essayHere) return;
        var nextNo = questions.reduce(function (mx, q) { return Math.max(mx, q.no); }, 0) + 1;
        var es = scoreOf(l.text) || Number((l.text.match(/(\d+(?:\.\d+)?)分/) || [])[1]) || 60;
        var eq = { id: newId(), no: nextNo, type: "主观题", qType: "作文题", score: es, answer: "", knowledge: "", options: "",
          sectionTitle: section, hideSectionTitle: false, layout: "每行一题", lineCount: 71, showLines: true,
          itemCols: 17, essayPageCols: [17, 16, 16], subCount: 0, subs: [], pageBreak: false };
        eq._panel = panelIndex; eq._y = l.y; eq._x = l.x;
        questions.push(eq);
        lastQuestion = eq;
        return;
      }
      if (m.kind === "banner") { m.banner = true; return; }
      if (m.kind === "choice") {
        var cm = l.text.match(/^(\d{1,3})((?:\[[A-H]\])*)/);
        var n = m.bare ? 4 : cm[2].split("[").length - 1;
        if (n < 2) n = 4;
        var q = {
          id: newId(), no: Number(cm[1]), type: "客观题", qType: "选择题", score: panel.choiceScore || 3, answer: "", knowledge: "",
          options: "ABCDEFGH".slice(0, n).split("").join(","), choiceMode: n > 4 ? "多选" : "单选", optionCount: n, optionStyle: "大写字母",
          sectionTitle: "", hideSectionTitle: true, layout: "每行两题", lineCount: 6, showLines: true, itemCols: 2,
          subCount: 0, subs: [], pageBreak: false, _panel: panelIndex, _y: l.y, _x: l.x
        };
        if (questions.some(function (o) { return o.no === q.no; })) return;
        questions.push(q);
        lastQuestion = q;
        return;
      }
      if (m.kind === "sub") {
        if (!lastQuestion || lastQuestion.qType !== "解答题") return;
        var subScore = scoreOf(l.text) || 0;
        var cnt = rulesBetween(panel, l.y, nextY);
        lastQuestion.subs.push({ no: "(" + (lastQuestion.subs.length + 1) + ")", lineCount: Math.max(1, cnt), score: subScore, pageBreak: false });
        lastQuestion.subCount = lastQuestion.subs.length;
        lastQuestion.subStyle = "(1)";
        lastQuestion.parentNoStyle = "并行";
        if (subScore) lastQuestion.score = lastQuestion.subs.reduce(function (s, x) { return s + (Number(x.score) || 0); }, 0);
        return;
      }
      if (m.kind === "question") {
        if (questions.some(function (o) { return o.no === m.no; })) return;
        var score = scoreOf(l.text);
        var span = lines.filter(function (o) { return o.y >= l.y - 0.003 && o.y < nextY - 0.002; });
        var spanText = span.map(function (o) { return o.text; }).join("|");
        var essay = score != null && score >= 30 || /作文|写作/.test(section) || (isEssayPanel && /题目[:：]/.test(spanText));
        var q2;
        if (essay) {
          q2 = { id: newId(), no: m.no, type: "主观题", qType: "作文题", score: score || 60, answer: "", knowledge: "", options: "",
            sectionTitle: "主观题 · 作文题", hideSectionTitle: true, layout: "每行一题", lineCount: 71, showLines: true,
            itemCols: 17, essayPageCols: [17, 16, 16], subCount: 0, subs: [], pageBreak: false };
        } else {
          var fillLike = /改为|含义[:：]|_{2,}/.test(spanText) || span.some(function (o) { return /^[①②③④⑤⑥⑦⑧⑨⑩]$/.test(o.text) || /^序号$/.test(o.text); });
          if (fillLike) {
            q2 = { id: newId(), no: m.no, type: "主观题", qType: "填空题", score: score || 3, answer: "", knowledge: "", options: "",
              sectionTitle: section, hideSectionTitle: false, layout: "每行两题", lineCount: 6, showLines: true, itemCols: 2,
              fillCustom: true, fillParts: [], blankCount: 0, subCount: 0, subs: [], pageBreak: false };
            // group span lines into rows
            var rows = [];
            span.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; }).forEach(function (o) {
              var row = rows.length && Math.abs(rows[rows.length - 1].y - o.y) < 0.008 ? rows[rows.length - 1] : null;
              if (!row) { row = { y: o.y, items: [] }; rows.push(row); }
              row.items.push(o);
            });
            rows.forEach(function (row, ri) {
              var txt = row.items.map(function (o) { return o.text; }).join("");
              if (ri === 0) txt = txt.replace(new RegExp("^" + m.no + "[.、．]?"), "").replace(/^[（(]\d+(?:\.\d+)?分[)）]/, "");
              var joiner = /改为/.test(txt) ? "改为" : "";
              var prefix = txt.replace(/改为/g, "").replace(/[_]+/g, "");
              var blanks = joiner ? 2 : 1;
              var extra = 0;
              var yEnd = ri + 1 < rows.length ? rows[ri + 1].y : nextY;
              var rl = rulesBetween(panel, row.y, yEnd);
              if (!joiner) extra = Math.max(0, rl - 1);
              q2.fillParts.push({ prefix: prefix, blanks: blanks, scores: [], joiner: joiner, extraLines: extra });
            });
            if (!q2.fillParts.length) q2.fillParts.push({ prefix: "", blanks: 1, scores: [], joiner: "", extraLines: 0 });
            var total = q2.score;
            var slots = q2.fillParts.reduce(function (s, p) { return s + p.blanks; }, 0) || 1;
            q2.fillParts.forEach(function (p) { for (var b = 0; b < p.blanks; b++) p.scores.push(Math.round(total / slots * 10) / 10); });
            q2.blankCount = slots;
          } else {
            var lc = rulesBetween(panel, l.y, nextY);
            var inlineSub = /[.、．][（(]1[)）]/.test(l.text);
            q2 = { id: newId(), no: m.no, type: "主观题", qType: "解答题", score: score || 5, answer: "", knowledge: "", options: "",
              sectionTitle: section, hideSectionTitle: false, layout: "每行一题", lineCount: Math.max(1, Math.min(30, lc || 6)), showLines: true,
              parentNoStyle: "另开", subCount: 0, subs: [], pageBreak: false };
            if (inlineSub) {
              q2.subs = [{ no: "(1)", lineCount: Math.max(1, lc), score: score || 0, pageBreak: false }];
              q2.subCount = 1;
              q2.subStyle = "(1)";
              q2.parentNoStyle = "并行";
            }
          }
        }
        q2._panel = panelIndex; q2._y = l.y; q2._x = l.x;
        questions.push(q2);
        lastQuestion = q2;
        return;
      }
    });
    // banners become inserts anchored to the next question in reading order
    marks.forEach(function (m, mi) {
      if (m.kind !== "banner") return;
      var text = m.line.raw.replace(/\s+/g, " ").trim();
      var anchor = null, place = "above";
      for (var k = mi + 1; k < marks.length && !anchor; k++) {
        if (marks[k].kind === "choice" || marks[k].kind === "question") anchor = marks[k];
      }
      var target = null;
      if (anchor) {
        var ano = anchor.kind === "choice" ? Number(anchor.line.text.match(/^\d+/)[0]) : anchor.no;
        target = questions.filter(function (q) { return q.no === ano; })[0];
      }
      if (!target) {
        var before = questions.filter(function (q) { return q._panel < panelIndex || (q._panel === panelIndex && q._y < m.line.y); });
        target = before[before.length - 1];
        place = "below";
      }
      if (!target) return;
      var pink = /卷/.test(text);
      inserts.push({
        id: "ins_pdf_" + Date.now().toString(36) + "_" + inserts.length,
        anchorNo: target.no, place: place,
        layout: /第\s*[ⅠI一1]\s*卷/.test(text) ? "粉红圈外" : "黑色答题区线框内",
        text: text, fontSize: 14, align: "center", color: "#f20202", border: /第\s*[ⅠI一1]\s*卷/.test(text), borderColor: "#ff0000", bold: false,
        gapTop: pink ? 0 : 2, gapBottom: pink ? 0 : 8,
        _panel: panelIndex, _y: m.line.y
      });
    });
  });
  if (!questions.length) return null;

  // reading order: choices first within a panel ordered column-major, others by position
  questions.sort(function (a, b) {
    if (a._panel !== b._panel) return a._panel - b._panel;
    var ac = a.qType === "选择题", bc = b.qType === "选择题";
    if (ac && bc) return a._x - b._x > 0.03 ? 1 : b._x - a._x > 0.03 ? -1 : a._y - b._y;
    return a._y - b._y;
  });
  var seenPanel = {};
  questions.forEach(function (q, i) {
    if (i > 0 && !seenPanel[q._panel]) q.pageBreak = true;
    seenPanel[q._panel] = true;
  });
  // a banner printed above the first question of a later panel belongs above that question
  inserts.forEach(function (ins) {
    var q = questions.filter(function (o) { return o.no === ins.anchorNo; })[0];
    if (q && ins.place === "below" && ins._panel === q._panel && ins._y < q._y) ins.place = "above";
  });

  var out = {};
  var titleLine = null;
  (panels[0] ? panels[0].lines : []).forEach(function (l) {
    if (l.y < 0.12 && /答题卡|答题纸/.test(l.text) && (!titleLine || l.h > titleLine.h)) titleLine = l;
  });
  if (!titleLine) allText.forEach(function (l) { if (!titleLine && /答题卡|答题纸/.test(l.text) && l.text.length <= 40) titleLine = l; });
  if (titleLine) out.sheetTitle = titleLine.raw.replace(/\s+/g, "").slice(0, 60);
  var joined = allText.map(function (l) { return l.text; }).join("|");
  if (/填涂样例/.test(joined) && /条形码|条码/.test(joined)) { out.headerStyle = "样例条码"; out.examNoMode = "填涂"; }
  else if (/条形码|条码/.test(joined) && !/准考证号/.test(joined)) { out.headerStyle = "手写条码"; }
  else if (/条形码|条码/.test(joined)) { out.headerStyle = "左右"; out.examNoMode = "两者"; }
  var cols0 = panels.length ? panels[0].cols : 1;
  out.layout = cols0 === 3 ? "三栏" : cols0 === 2 ? "两栏" : "单栏";
  var mm = String((meta[0] && meta[0].mm) || "").match(/([\d.]+)mm\s+([\d.]+)mm/);
  if (mm) {
    var w = Number(mm[1]), h = Number(mm[2]);
    var long = Math.max(w, h), short = Math.min(w, h);
    var cands = { A3: [420, 297], A4: [297, 210], B4: [364, 257], B5: [257, 182], "8K": [390, 270] };
    var best = null;
    Object.keys(cands).forEach(function (k) {
      var d = Math.abs(cands[k][0] - long) + Math.abs(cands[k][1] - short);
      if (!best || d < best.d) best = { k: k, d: d };
    });
    if (best && best.d < 30) out.paperSize = best.k;
    out.landscape = w > h;
  }
  var pageAspect = pages.map(function (p, pi) {
    var mm = String((meta[pi] && meta[pi].mm) || "").match(/([\d.]+)mm\s+([\d.]+)mm/);
    if (mm) return Number(mm[1]) / Number(mm[2]);
    return (Number(p.width) || 1) / (Number(p.height) || 1);
  });
  var cornerFills = [];
  panels.forEach(function (panel) {
    panel.fills.forEach(function (f) {
      var aspect = (f[2] * pageAspect[panel.page]) / f[3];
      var wide = aspect >= 0.95, tall = aspect < 0.95;
      if ((f[1] < 0.06 || f[1] > 0.92) && (wide || tall)) cornerFills.push(wide ? "横块" : "竖块");
    });
  });
  if (cornerFills.length) {
    out.cornerMark = cornerFills.filter(function (k) { return k === "横块"; }).length >= cornerFills.length / 2 ? "横块" : "竖块";
    var firstSide = panels.filter(function (p) { return p.page === 0; });
    var cnt = 0;
    firstSide.forEach(function (p) { p.fills.forEach(function (f) { if (f[1] < 0.06 || f[1] > 0.92) cnt++; }); });
    if (cnt) out.cornerMarkCount = cnt;
  }
  out.answerLineStyle = "紧凑";
  out.redCard = true;
  out.sheetColor = out.sheetColor || "白色";
  out.fillStyle = out.fillStyle || "括号";
  out.verticalObj = true;
  out.pageFill = true;
  if (out.headerStyle === "样例条码" || out.headerStyle === "左中右") {
    if (!(Number(out.examNoDigits) > 0)) out.examNoDigits = 11;
  } else if (!(Number(out.examNoDigits) > 0)) {
    out.examNoDigits = 8;
  }
  if (sheet) {
    if (sheet.pageGap != null) out.pageGap = sheet.pageGap;
    if (sheet.pageMargin != null) out.pageMargin = sheet.pageMargin;
    if (sheet.pageMarginH != null) out.pageMarginH = sheet.pageMarginH;
    if (sheet.pageMarginV != null) out.pageMarginV = sheet.pageMarginV;
    if (sheet.pageMarginAxis) out.pageMarginAxis = sheet.pageMarginAxis;
    if (Number(sheet.examNoDigits) > 0) out.examNoDigits = Number(sheet.examNoDigits);
  }
  if (out.pageGap == null) out.pageGap = out.layout === "三栏" ? 8 : 16;
  if (out.pageMargin == null && out.layout === "三栏") { out.pageMargin = 40; out.pageMarginH = 40; }
  var choiceList = questions.filter(function (q) { return q.qType === "选择题"; }).sort(function (a, b) { return a.no - b.no; });
  if (choiceList.length && choiceList[0].no > 1 && choiceList[0].no <= 20) {
    var tpl = choiceList[0];
    var firstPanel = tpl._panel, firstY = tpl._y, firstX = tpl._x;
    for (var miss = 1; miss < choiceList[0].no; miss++) {
      if (questions.some(function (q) { return q.no === miss; })) continue;
      questions.push({
        id: newId(), no: miss, type: "客观题", qType: "选择题", score: tpl.score || 3, answer: "", knowledge: "",
        options: tpl.options || "A,B,C,D", choiceMode: tpl.choiceMode || "单选", optionCount: tpl.optionCount || 4, optionStyle: "大写字母",
        sectionTitle: "", hideSectionTitle: true, layout: "每行两题", lineCount: 6, showLines: true, itemCols: 2,
        subCount: 0, subs: [], pageBreak: false, _panel: firstPanel, _y: firstY - (choiceList[0].no - miss) * 0.012, _x: firstX
      });
    }
    questions.sort(function (a, b) {
      if (a._panel !== b._panel) return a._panel - b._panel;
      var ac = a.qType === "选择题", bc = b.qType === "选择题";
      if (ac && bc) return a._x - b._x > 0.03 ? 1 : b._x - a._x > 0.03 ? -1 : a._y - b._y;
      return a._y - b._y;
    });
    var seenPanel2 = {};
    questions.forEach(function (q, i) {
      q.pageBreak = false;
      if (i > 0 && !seenPanel2[q._panel]) q.pageBreak = true;
      seenPanel2[q._panel] = true;
    });
  }
  if (sheet && Array.isArray(sheet.questions)) {
    var oldByNo = {};
    sheet.questions.forEach(function (q) { if (q && q.no != null) oldByNo[Number(q.no)] = q; });
    questions.forEach(function (q) {
      var old = oldByNo[Number(q.no)];
      if (!old) return;
      if (Number(old.score) > 0) q.score = Number(old.score);
      if (old.options) q.options = old.options;
      if (old.choiceMode) q.choiceMode = old.choiceMode;
      if (old.optionCount) q.optionCount = old.optionCount;
      if (old.qType === "单选题" || old.qType === "多选题") {
        q.choiceMode = old.qType === "多选题" || old.choiceMode === "多选" ? "多选" : "单选";
      }
      if (Number(old.lineCount) > 0 && q.qType === "解答题") q.lineCount = Number(old.lineCount);
      else if (Number(old.lines) > 0 && q.qType === "解答题") q.lineCount = Number(old.lines);
    });
  }
  questions.forEach(function (q) { delete q._panel; delete q._y; delete q._x; });
  inserts.forEach(function (q) { delete q._panel; delete q._y; });
  out.questions = questions;
  out.inserts = inserts;
  out.designerMode = true;
  out.background = null;
  out.proof = null;
  out.autoFill = false;
  out.fillId = null;
  return out;
}


  function pdfDocKind(pages) {
    return !!(pages && pages.length && pages[0] && pages[0].kind !== "docx");
  }
  // Sheets imported from a PDF before this change still show the locked page image.
  function importedPdfDocumentId(sheet) {
    if (!sheet || sheet.designerMode) return null;
    if (sheet.proof && pdfDocKind(sheet.proofPages || sheet.pages)) return sheet.proof;
    if (sheet.background && pdfDocKind(sheet.pages)) return sheet.background;
    if (sheet.source && pdfDocKind(sheet.sourcePages)) return sheet.source;
    return null;
  }
  function applyReconstruction(sheet, rebuilt) {
    if (!rebuilt) return sheet;
    if (sheet.proof && !sheet._archiveProof) sheet._archiveProof = sheet.proof;
    if (sheet.background && !sheet._archiveBackground) sheet._archiveBackground = sheet.background;
    Object.keys(rebuilt).forEach(function (k) { sheet[k] = rebuilt[k]; });
    sheet.designerMode = true;
    sheet.background = null;
    sheet.proof = null;
    sheet.proofPages = null;
    sheet.pages = null;
    sheet.autoFill = false;
    sheet.fillId = null;
    sheet.reconstructedFromPdf = true;
    return sheet;
  }
  function prepareImportedPdfSheet(sheet) {
    var docId = importedPdfDocumentId(sheet);
    if (!docId) return Promise.resolve(sheet);
    return api("/api/documents/" + docId + "/analysis").then(function (r) {
      if (!r || !r.ok || !r.data) return sheet;
      var meta = r.data.meta || (docId === sheet.proof ? sheet.proofPages : null) || sheet.pages || sheet.sourcePages || [];
      var rebuilt = reconstructDesignerFromPdf(r.data.pages, meta, sheet);
      if (!rebuilt) return sheet;
      return applyReconstruction(sheet, rebuilt);
    }).catch(function () { return sheet; });
  }

  function renderSheetEdit(id, sheetArg, bootArg) {
    Promise.resolve(sheetArg ? { data: sheetArg } : api("/api/sheets/" + id)).then(function (res) {
      return prepareImportedPdfSheet(res.data);
    }).then(function (sheet) {
      if (!sheet) return toast("答题卡不存在", "error");
      // 已保存的右侧栏行距在重新打开后继续优先；手动标记还会禁止自适应拉开。
      if (sheet.answerLineGapManual || Number(sheet.answerLineGap) > 0) sheet._honorLineGap = true;
      var qRows = (sheet.questions || []).map(questionRowHtml).join("");
      var nextNo = (sheet.questions || []).reduce(function (n, q) { return Math.max(n, Number(q.no) || 0); }, 0) + 1;
      var sheetColor = sheetColorName(sheet.sheetColor);
      var fillStyle = sheetFillStyle(sheet);
      var headerStyle = sheetHeaderStyle(sheet);
      var examNoMode = examNoModeName(sheet.examNoMode);
      var fillAreaStyle = fillAreaStyleValue(sheet);
      var cornerMark = cornerMarkName(sheet.cornerMark);
      var pageGap = clampNum(sheet.pageGap, 0, 200, 16);
      var pageMarginAxis = sheet.pageMarginAxis === "垂直" ? "垂直" : "水平";
      var pageMargin = pageMarginValue(sheet, pageMarginAxis);
      $("#app").html(
        '<div class="designer-page">' +
          '<div class="designer-bar"><div><a href="#/sheets">返回列表页</a>　<b>' + sheet.examName + " / " + sheet.subjectName + "</b>　<span class=\"muted\" id=\"sheet-paper-label\">" + sheetPaperName(sheet.paperSize) + " · " + sheetLayoutLabel(sheet.layout) + "</span></div>" +
          '<div class="acts"><label class="designer-zoom" title="缩放左边内容"><span class="designer-zoom-value" id="designer-zoom-value">100%</span><input id="designer-zoom" type="range" min="80" max="240" step="10" value="100" aria-label="缩放"><button type="button" class="btn btn-default btn-sm" id="designer-zoom-reset">默认</button></label><button class="btn btn-default btn-sm" id="btn-import-card">导入答题卡</button><button class="btn btn-default btn-sm" id="btn-import-source">导入试卷和答题卡</button><button type="button" class="btn btn-pri btn-sm" id="btn-generate-sheet" title="上传试卷和答案后，点击生成答题卡">生成答题卡</button><button class="btn btn-default btn-sm" id="btn-export-sheet">导出 PDF</button><button class="btn btn-default btn-sm" id="btn-preview-sheet">预览打印</button><button class="btn btn-default btn-sm" id="btn-draft-sheet">保存草稿</button><button type="button" class="btn btn-default btn-sm" id="btn-draft-manage" title="选择右侧草稿方案可恢复该草稿">草稿管理</button><select class="form-control input-sm designer-draft-select" id="designer-draft-select" aria-label="草稿方案" title="选择草稿方案后恢复到该草稿"></select><button class="btn btn-pri btn-sm" id="btn-save-sheet">保存答题卡</button><input type="file" hidden accept=".doc,.docx,.pdf" id="designer-file"></div></div>' +
          '<div class="designer-body"><div class="designer-preview" id="sheet-live">' + sheetPreviewHtml(sheet) + "</div>" +
          '<div class="designer-side-wrap">' +
          '<button type="button" class="designer-side-toggle" id="btn-side-toggle" title="收起侧栏">&gt;</button>' +
          '<div class="designer-side">' +
            sheetViewBarHtml() +
            "<h5>纸张</h5>" +
            '<div class="form-group"><label>纸张大小</label><select class="form-control input-sm" id="f-sheet-paper">' +
              ["A3", "A4", "B4", "B5", "8K"].map(function (name) { return "<option" + (sheetPaperName(sheet.paperSize) === name ? " selected" : "") + ">" + name + "</option>"; }).join("") +
            "</select></div>" +
            '<div class="form-group"><label>页面布局</label>' +
              '<label class="side-check"><input type="radio" name="sheetCardLayout" value="两栏"' + (sheetCardLayout(sheet.layout) !== "三栏" ? " checked" : "") + "> 一面两页</label>" +
              '<label class="side-check"><input type="radio" name="sheetCardLayout" value="三栏"' + (sheetCardLayout(sheet.layout) === "三栏" ? " checked" : "") + "> 一面三页</label>" +
            "</div>" +
            "<h5>填涂区样式</h5>" +
            '<div class="form-group"><select class="form-control input-sm" id="f-fill-area-style">' +
            [["填涂", "单准考证号"], ["粘贴", "单条码"], ["填涂与粘贴", "准考证号+条码"], ["左中右", "学号+条码"], ["手写条码", "手写准考证号+条码"], ["样例条码", "准考证号框+条码"]].map(function (item) {
              return '<option value="' + item[0] + '"' + (fillAreaStyle === item[0] ? " selected" : "") + ">" + item[1] + "</option>";
            }).join("") +
            "</select></div>" +
            "<h5>模板</h5>" +
            '<div class="form-group"><select class="form-control input-sm" id="f-style-template" title="选择后把该模板的版式外观套用到当前答题卡，题目内容不变">' + styleTemplateSelectHtml(sheet) + "</select></div>" +
            '<details class="designer-advanced" id="designer-advanced"' + (window.__yyjAdvancedOpen ? " open" : "") + "><summary>高级设置</summary>" +
            '<div class="form-group"><label>页间距离（px）</label><input class="form-control input-sm" id="f-page-gap" type="number" min="0" max="200" step="1" value="' + pageGap + '"></div>' +
            '<div class="form-group"><label>页边距离（px）</label><div class="designer-inline-row">' +
              '<select class="form-control input-sm" id="f-page-margin-axis" aria-label="页边距离方向">' +
                '<option value="水平"' + (pageMarginAxis === "水平" ? " selected" : "") + '>水平</option>' +
                '<option value="垂直"' + (pageMarginAxis === "垂直" ? " selected" : "") + '>垂直</option>' +
              '</select>' +
              '<input class="form-control input-sm" id="f-page-margin" type="number" min="0" max="200" step="1" value="' + pageMargin + '" aria-label="页边距离数值">' +
              '<button type="button" class="btn btn-pri btn-sm" id="btn-save-page-margin">保存</button>' +
            '</div></div>' +
            "<h5>四角对齐样式</h5>" +
            '<div class="form-group"><select class="form-control input-sm" id="f-corner-mark">' +
            [["竖块", "四角黑色竖块"], ["横块", "四角黑色横块"], ["无", "无"]].map(function (item) {
              return '<option value="' + item[0] + '"' + (cornerMark === item[0] ? " selected" : "") + ">" + item[1] + "</option>";
            }).join("") +
            "</select></div>" +
            '<div class="form-group"><label>四角黑块数量</label><input class="form-control input-sm" id="f-corner-count" value="' + cornerMarkCount(sheet) + '"></div>' +
            '<div class="form-group"><label>考号位数</label><input class="form-control input-sm" id="f-digits" value="' + (sheet.examNoDigits || 8) + '"></div>' +
            '<div class="form-group"><label>填涂样式</label>' +
              '<label class="side-check"><input type="radio" name="fillStyle" value="括号"' + (fillStyle !== "方块" ? " checked" : "") + "> 括号</label>" +
              '<label class="side-check"><input type="radio" name="fillStyle" value="方块"' + (fillStyle === "方块" ? " checked" : "") + "> 方块</label>" +
            "</div>" +
            '<div class="form-group"><label>答题卡颜色</label>' +
              '<label class="side-check"><input type="radio" name="sheetColor" value="白色"' + (sheetColor === "白色" ? " checked" : "") + "> 白色</label>" +
              '<label class="side-check"><input type="radio" name="sheetColor" value="粉红"' + (sheetColor === "粉红" ? " checked" : "") + "> 粉红</label>" +
            "</div>" +
            '<label class="side-check"><input type="checkbox" id="f-red"' + (sheet.redCard ? " checked" : "") + "> 红色答题卡</label>" +
            '<label class="side-check"><input type="checkbox" id="f-vert"' + (sheet.verticalObj !== false ? " checked" : "") + "> 客观题竖排</label>" +
            '<label class="side-check"><input type="checkbox" id="f-ab"' + (sheet.abPaper ? " checked" : "") + "> AB卷</label>" +
            '<div id="f-choice-gap-wrap"' + ((sheet.questions || []).some(function (q) { return q.qType === "选择题" || q.qType === "判断题"; }) ? "" : ' style="display:none"') + '>' +
              '<div class="form-group"><label>选择题-选项水平间距</label><input class="form-control input-sm" id="f-choice-gap" value="' + choiceGapPx(sheet.choiceGap) + '"></div>' +
              '<div class="form-group"><label>选择题-选项垂直间距</label><input class="form-control input-sm" id="f-choice-option-vgap" value="' + freeNum(sheet.choiceOptionVGap, 0) + '"></div>' +
              '<div class="form-group"><label>选择题-题间水平间距</label><input class="form-control input-sm" id="f-choice-item-gap" value="' + choiceItemPos(sheet.choiceItemGap) + '"></div>' +
              '<div class="form-group"><label>选择题-题间垂直间距</label><input class="form-control input-sm" id="f-choice-item-vgap" value="' + freeNum(sheet.choiceItemVGap, 0) + '"></div>' +
            "</div>" +
            '<div id="f-answer-gap-wrap"' + ((sheet.questions || []).some(function (q) { return q.qType === "解答题" || q.qType === "填空题"; }) ? "" : ' style="display:none"') + '>' +
              '<div class="form-group"><label>行间距</label><input class="form-control input-sm" id="f-answer-line-gap" value="' + (typeof SheetBalanceLayout!=="undefined"&&SheetBalanceLayout.sheetDisplayLineGapPx?SheetBalanceLayout.sheetDisplayLineGapPx(sheet):clampNum(sheet.answerLineGap,12,40,18)) + '"></div>' +
              '<div class="form-group"><label>行样式</label><select class="form-control input-sm" id="f-answer-line-style"><option' + (answerLineStyle(sheet.answerLineStyle) !== "紧凑" ? " selected" : "") + '>开放</option><option' + (answerLineStyle(sheet.answerLineStyle) === "紧凑" ? " selected" : "") + '>紧凑</option></select></div>' +
            "</div>" +
            "</details>" +
            '<div class="sheet-drag-bar"><span>页面自适应</span>' +
              '<button type="button" class="drag-switch' + (sheetPageFill(sheet.pageFill) ? " on" : "") + '" id="btn-page-fill" aria-pressed="' + (sheetPageFill(sheet.pageFill) ? "true" : "false") + '" title="开启后不改行数和题目，让每页题目自适应铺满页面。"><span class="drag-switch-knob"></span></button>' +
            "</div>" +
            '<div class="sheet-drag-bar"><span>拖拽模式</span>' +
              '<button type="button" class="drag-switch" id="btn-drag-mode" aria-pressed="false" title="开启后可拖动调整位置；按住 Ctrl 可多选，右击已选项可按基准对齐。"><span class="drag-switch-knob"></span></button>' +
            "</div>" +
            '<div class="sheet-drag-bar"><span>答题卡制作完成</span>' +
              '<button type="button" class="drag-switch' + (sheetDoneOn(sheet.sheetDone) ? " on" : "") + '" id="btn-sheet-done" aria-pressed="' + (sheetDoneOn(sheet.sheetDone) ? "true" : "false") + '" title="开启后隐藏添加题目按钮。"><span class="drag-switch-knob"></span></button>' +
            "</div>" +
            '<div class="designer-insert-actions"><button type="button" class="btn btn-default btn-sm" id="btn-insert-content">插入内容</button></div>' +
            '<div id="designer-insert-list" class="designer-insert-list"></div>' +
            "<h5>题目设置</h5>" +
            '<div class="designer-q-actions"><button type="button" class="btn btn-pri btn-sm" id="btn-add-new-question">添加新题目</button></div>' +
            '<div id="designer-q-summary" class="designer-q-summary"></div>' +
            '<table class="none" id="q-table"><tbody>' + qRows + "</tbody></table>" +
          "</div></div></div></div>" +
          '<div class="modal fade" id="m-q-gen" tabindex="-1"><div class="modal-dialog q-gen-dialog"><div class="modal-content">' +
            '<div class="modal-header"><button type="button" class="close" data-dismiss="modal">×</button><h4 class="modal-title">题型设置</h4></div>' +
            '<div class="modal-body">' +
              '<div class="q-gen-form" id="q-gen-form">' +
                '<div class="q-gen-line"><label>题目大类</label><select id="add-major" class="form-control input-sm"><option>客观题</option><option>主观题</option></select>' +
                  '<label>题型</label><select id="add-kind" class="form-control input-sm"></select></div>' +
                '<div class="q-gen-line"><label>题名</label><input id="add-title" class="form-control input-sm q-gen-title" placeholder="例如：一、选择题"><label class="side-check"><input type="checkbox" id="add-hide-title"> 隐藏题名</label></div>' +
                '<div class="q-gen-line" id="q-gen-head">' +
                  '<label>起止题号</label><input id="add-from" class="form-control input-sm q-gen-no" value="' + nextNo + '"><span>-</span><input id="add-to" class="form-control input-sm q-gen-no" value="' + nextNo + '">' +
                  '<label class="side-check"><input type="checkbox" id="add-independent"> 是否独立</label>' +
                  '<span id="add-independent-gap-wrap" class="q-gen-independent-gap" style="display:none"><label>距上一题</label><input id="add-independent-gap" class="form-control input-sm q-gen-no" value="0"><span>px</span></span>' +
                  '<span class="q-gen-batch" id="q-gen-batch"></span>' +
                "</div>" +
                '<div id="q-gen-rows" class="q-gen-rows"></div>' +
              "</div>" +
            "</div>" +
            '<div class="modal-footer"><button class="btn btn-default" data-dismiss="modal">取消</button><button class="btn btn-pri" id="btn-add-confirm-foot">确定</button></div>' +
          "</div></div></div>" +
          '<div class="modal fade" id="m-insert-content" tabindex="-1"><div class="modal-dialog insert-content-dialog"><div class="modal-content">' +
            '<div class="modal-header"><button type="button" class="close" data-dismiss="modal">×</button><h4 class="modal-title" id="insert-content-title">插入内容</h4></div>' +
            '<div class="modal-body"><div class="insert-content-form">' +
              '<div class="insert-form-line"><label>位置</label><select id="ins-anchor" class="form-control input-sm"></select>' +
                '<label class="side-check"><input type="radio" name="insPlace" value="above" checked> 上面</label>' +
                '<label class="side-check"><input type="radio" name="insPlace" value="below"> 下面</label></div>' +
              '<div class="insert-form-line insert-form-top"><label>内容</label><textarea id="ins-text" class="form-control input-sm" rows="2"></textarea></div>' +
              '<div class="insert-form-line"><label>样式</label>' +
                '<label>字号</label><input id="ins-size" class="form-control input-sm ins-num" type="number" min="8" max="36" value="14">' +
                '<label>对齐</label><select id="ins-align" class="form-control input-sm"><option value="left">左对齐</option><option value="center" selected>居中</option><option value="right">右对齐</option></select>' +
                '<label>文字颜色</label><input id="ins-color" class="ins-color" type="color" value="#333333">' +
                '<label class="side-check"><input type="checkbox" id="ins-bold"> 加粗</label></div>' +
              '<div class="insert-form-line"><label>边框</label>' +
                '<label class="side-check"><input type="checkbox" id="ins-border" checked> 显示边框</label>' +
                '<label>边框颜色</label><input id="ins-border-color" class="ins-color" type="color" value="#ff0000"></div>' +
              '<div class="insert-form-line insert-gap-line"><label>上下间距</label>' +
                '<label>上间距</label><input id="ins-gap-top" class="form-control input-sm ins-num" type="number" min="0" max="100" step="1" value="4"><span>px</span>' +
                '<label>下间距</label><input id="ins-gap-bottom" class="form-control input-sm ins-num" type="number" min="0" max="100" step="1" value="4"><span>px</span></div>' +
              '<div class="insert-form-line"><label>布局</label>' +
                '<label class="side-check"><input type="radio" name="insLayout" value="粉红圈外"> 粉红色圈外</label>' +
                '<label class="side-check"><input type="radio" name="insLayout" value="粉红线圈内"> 粉红线圈内</label>' +
                '<label class="side-check"><input type="radio" name="insLayout" value="黑色答题区线框内" checked> 黑色答题区线框内</label></div>' +
              '<p class="insert-form-hint">粉红色圈外：放在红色圆角线圈外面、页面答题区域内。粉红线圈内：放在红色圆角线圈内、黑色答题区线框外。黑色答题区线框内：放在黑色答题区线框内（同时在粉红线圈内），按题号位置插入，例如放在「一、现代文阅读」上方。</p>' +
            "</div></div>" +
            '<div class="modal-footer insert-footer"><button type="button" class="btn btn-default" data-dismiss="modal">取消</button>' +
            '<span class="insert-footer-right"><button type="button" class="btn btn-danger" id="btn-insert-delete" style="display:none">删除</button>' +
            '<button type="button" class="btn btn-pri" id="btn-insert-save">确定</button></span></div>' +
          "</div></div></div>" +
          '<div class="modal fade" id="m-q-edit" tabindex="-1"><div class="modal-dialog q-edit-dialog"><div class="modal-content">' +
            '<div class="modal-header"><button type="button" class="close" data-dismiss="modal">×</button><h4 class="modal-title" id="q-edit-title">小题设置</h4>' + hideTitleCheckHtml(false) + hideQuestionCheckHtml(false) + '</div>' +
            '<div class="modal-body"><div class="q-edit-form" id="q-edit-form"></div></div>' +
            '<div class="modal-footer"><button class="btn btn-default" data-dismiss="modal">取消</button><button class="btn btn-pri" id="btn-q-edit-save">确定</button></div>' +
          "</div></div></div>"
      );
      function liveSheet() {
        sheet.paperSize = sheetPaperName($("#f-sheet-paper").val() || sheet.paperSize);
        sheet.layout = sheetCardLayout($("input[name=sheetCardLayout]:checked").val() || sheet.layout);
        $("#sheet-paper-label").text(sheet.paperSize + " · " + sheetLayoutLabel(sheet.layout));
        var fillAreaStyle = $("#f-fill-area-style").val() || "填涂";
        if (fillAreaStyle === "左中右" || fillAreaStyle === "手写条码" || fillAreaStyle === "样例条码") sheet.headerStyle = fillAreaStyle;
        else {
          sheet.examNoMode = examNoModeName(fillAreaStyle);
          sheet.headerStyle = "左右";
        }
        sheet.cornerMark = cornerMarkName($("#f-corner-mark").val());
        if ($("#f-corner-count").length) sheet.cornerMarkCount = cornerMarkCount({ cornerMark: sheet.cornerMark, cornerMarkCount: $("#f-corner-count").val() });
        sheet.examNoDigits = Number($("#f-digits").val()) || 8;
        sheet.redCard = $("#f-red").is(":checked");
        sheet.verticalObj = $("#f-vert").is(":checked");
        sheet.abPaper = $("#f-ab").is(":checked");
        sheet.sheetColor = sheetColorName($("input[name=sheetColor]:checked").val());
        sheet.fillStyle = fillStyleName($("input[name=fillStyle]:checked").val());
        sheet.choiceGap = choiceGapPx($("#f-choice-gap").val());
        sheet.choiceOptionVGap = freeNum($("#f-choice-option-vgap").val(), 0);
        sheet.choiceItemGap = choiceItemPos($("#f-choice-item-gap").val());
        sheet.choiceItemVGap = freeNum($("#f-choice-item-vgap").val(), 0);
        sheet.answerLineGap = clampNum($("#f-answer-line-gap").val(), 12, 40, 18);
        sheet.answerLineStyle = answerLineStyle($("#f-answer-line-style").val());
        sheet.pageGap = clampNum($("#f-page-gap").val(), 0, 200, 16);
        sheet.pageMarginAxis = $("#f-page-margin-axis").val() === "垂直" ? "垂直" : "水平";
        sheet.pageFill = sheetPageFill(sheet.pageFill);
        sheet.questions = collectSheetQuestions(sheet);
        // 先读入右侧栏当前值，再按需要重新分页，手动行距当次即生效。
        if (sheet && sheet.layoutPlan && (sheet.layoutPlan.invalid || sheet._needsRebalance)) {
          sheet._needsRebalance = false;
          rebalanceSheetLayout({ force: true });
        } else if (sheet && sheet._needsRebalance && (sheet.layoutPlan || sheet.designerMode)) {
          sheet._needsRebalance = false;
          rebalanceSheetLayout({ force: true });
        }
        if (sheet && sheet._honorLineGap && sheet.layoutPlan && !sheet.layoutPlan.invalid && Number(sheet.answerLineGap) > 0 && Number(sheet.layoutPlan.gapPx) !== Number(sheet.answerLineGap)) {
          sheet.layoutPlan.gapPx = Number(sheet.answerLineGap);
        }
        $("#f-choice-gap-wrap").toggle((sheet.questions || []).some(function (q) { return q.qType === "选择题" || q.qType === "判断题"; }));
        $("#f-answer-gap-wrap").toggle((sheet.questions || []).some(function (q) { return q.qType === "解答题"; }));
        $("#sheet-live").html(sheetPreviewHtml(sheet));
        paintImportedProof(sheet);
        syncQuestionSummary(sheet);
        if (typeof refreshInsertList === "function") refreshInsertList();
        fitSheetSpread();
        applyDesignerProofZoom();
        syncSheetViewBar(sheet);
        $("#btn-page-fill").toggleClass("on", !!sheet.pageFill).attr("aria-pressed", sheet.pageFill ? "true" : "false");
        $("#btn-sheet-done").toggleClass("on", sheetDoneOn(sheet.sheetDone)).attr("aria-pressed", sheetDoneOn(sheet.sheetDone) ? "true" : "false");
        applySheetDragUi();
      }

      var summaryCollapsed = {};
      var summaryExpandChoice = {};
      function syncQuestionSummary(sheet) {
        var qs = sheet.questions || [];
        var total = qs.reduce(function (n, q) { return n + (Number(q.score) || 0); }, 0);
        var html = '<div class="designer-q-count">共 ' + qs.length + ' 题　总分 ' + total + '</div>';
        if (!qs.length) {
          html += '<div class="muted">添加题目，或从上方导入 Word、PDF</div>';
        } else {
          var groups = [];
          var groupMap = {};
          qs.forEach(function (q) {
            var name = String(q.sectionTitle || "").trim() || questionKindLabel(q);
            if (!groupMap[name]) {
              groupMap[name] = { name: name, total: 0, items: [] };
              groups.push(groupMap[name]);
            }
            groupMap[name].total += Number(q.score) || 0;
            groupMap[name].items.push(q);
          });
          html += groups.map(function (g) {
            var collapsed = summaryExpandChoice[g.name] ? !!summaryCollapsed[g.name] : true;
            return '<div class="designer-q-group' + (collapsed ? " collapsed" : "") + '" data-name="' + escAttr(g.name) + '">' +
              '<div class="designer-q-group-head" role="button" tabindex="0" aria-expanded="' + (collapsed ? "false" : "true") + '" title="点击折叠/展开">' +
              '<span class="designer-q-group-name">' + escHtml(g.name) + '</span>' +
              '<span class="designer-q-group-total">' + g.total + ' 分</span></div>' +
              '<div class="designer-q-group-body">' +
              g.items.map(function (q) {
                return '<div class="designer-q-item">' + q.no + ' · ' + escHtml(questionKindLabel(q)) + '　' + (Number(q.score) || 0) + ' 分</div>';
              }).join('') +
              '</div></div>';
          }).join('');
        }
        $("#designer-q-summary").html(html);
      }
      $("#designer-q-summary").on("click", ".designer-q-group-head", function () {
        var $group = $(this).closest(".designer-q-group");
        var name = String($group.attr("data-name") || "");
        var collapsed = !$group.hasClass("collapsed");
        summaryExpandChoice[name] = true;
        summaryCollapsed[name] = collapsed;
        $group.toggleClass("collapsed", collapsed);
        $(this).attr("aria-expanded", collapsed ? "false" : "true");
      }).on("keydown", ".designer-q-group-head", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $(this).trigger("click"); }
      });
      function importedProofPages(sheet) {
        if (!sheet || sheet.designerMode) return null;
        if (!(sheet.background || sheet.proof)) return null;
        var pages = sheet.proofPages || sheet.pages;
        if (!pages || !pages.length) return null;
        return pages;
      }
      function paintImportedProof(sheet) {
        var pages = importedProofPages(sheet);
        if (!pages) return;
        var id = sheet.proof || sheet.background;
        var html = '<div class="designer-proof">' + pages.map(function (_, i) {
          return '<img alt="定稿第' + (i + 1) + '页" src="/api/documents/' + id + '/' + i + '">';
        }).join('') + '</div>';
        $("#sheet-live").html(html);
      }
      var sheetDrag = { on: false, key: "", selected: [], armed: false, dragging: false, startX: 0, startY: 0, baseX: 0, baseY: 0, lastX: 0, lastY: 0, items: [], ignoreClick: false };
      function applySheetDragUi() {
        $(".designer-page").toggleClass("drag-mode", !!sheetDrag.on);
        $("#btn-drag-mode").toggleClass("on", !!sheetDrag.on).attr("aria-pressed", sheetDrag.on ? "true" : "false");
        $("#sheet-live .drag-unit, #sheet-live [data-drag-key]").removeClass("drag-selected drag-source drag-over");
        if (!sheetDrag.on) return;
        var selected = sheetDrag.selected && sheetDrag.selected.length ? sheetDrag.selected : (sheetDrag.key ? [sheetDrag.key] : []);
        if (selected.length) {
          $("#sheet-live [data-drag-key]").filter(function () {
            return selected.indexOf(String($(this).attr("data-drag-key") || "")) >= 0;
          }).addClass("drag-selected");
        }
      }
      function rewriteSheetQuestions(questions) {
        sheet.questions = questions;
        $("#q-table tbody").html((sheet.questions || []).map(questionRowHtml).join(""));
        window.__yyjSheet = sheet;
      window.__yyjRebalance = rebalanceSheetLayout;
      window.__yyjLiveSheet = liveSheet;
      liveSheet();
        commitSheetUndo();
      }
      function clearSheetDragMarks() {
        $("#sheet-live .drag-unit, #sheet-live [data-drag-key]").removeClass("drag-over drag-source");
      }
      function sheetLiveScale() {
        var host = document.getElementById("sheet-live");
        if (!host) return 1;
        var raw = Number(host.getAttribute("data-spread-scale"));
        if (raw > 0.01) return raw;
        var pages = host.querySelector(".asheet-pages");
        if (!pages) return 1;
        var t = window.getComputedStyle(pages).transform;
        if (!t || t === "none") return 1;
        var m = t.match(/matrix\(([^,]+)/);
        if (m) return Math.abs(parseFloat(m[1])) || 1;
        return 1;
      }
      function sheetDragUnitFromEvent(e) {
        var $t = $(e.target);
        if ($t.closest(".sheet-insert-tools, .q-hover-bar, .sec-title-eye, .sheet-add-wrap, button, input, textarea, select, .sec-title-input").length) return null;
        var $unit = $t.closest("[data-drag-key]");
        if (!$unit.length || !$unit.closest("#sheet-live").length) return null;
        return $unit;
      }
      function applyDragOffsetToEl($el, x, y) {
        if (!$el || !$el.length) return;
        $el.css({ position: "relative", left: x + "px", top: y + "px" });
      }
      function setSheetFreeOffset(key, x, y) {
        if (!key) return;
        sheet.freeOffsets = sheetFreeOffsets(sheet);
        x = Math.round(Number(x) || 0);
        y = Math.round(Number(y) || 0);
        if (!x && !y) delete sheet.freeOffsets[key];
        else sheet.freeOffsets[key] = { x: x, y: y };
      }
      $(window).off("resize.sheetSpread").on("resize.sheetSpread", fitSheetSpread);
      $(".designer-side").on("change input", "input,select,textarea", function () {
        if (restoringSheet) return;
        if (this.id === "f-style-template") {
          var tplKey = $(this).val() || "";
          if (tplKey && applyStyleTemplateChoice(tplKey)) toast("已套用模板外观，题目内容不变");
          else sheet.styleTemplateKey = "";
        }
        if (this.id === "f-answer-line-gap" && sheet) {
          sheet._honorLineGap = true;
          sheet.answerLineGapManual = true;
          sheet._needsRebalance = true;
        }
        if (this.id === "f-page-margin-axis") {
          var axis = $(this).val() === "垂直" ? "垂直" : "水平";
          $("#f-page-margin").val(pageMarginValue(sheet, axis));
        }
        liveSheet();
      });
      $(".designer-side").on("click", "#btn-save-page-margin", function () {
        var axis = $("#f-page-margin-axis").val() === "垂直" ? "垂直" : "水平";
        var value = clampNum($("#f-page-margin").val(), 0, 200, 6);
        if (axis === "垂直") sheet.pageMarginV = value;
        else sheet.pageMarginH = value;
        sheet.pageMarginAxis = axis;
        $("#f-page-margin").val(value);
        liveSheet();
        commitSheetUndo();
        toast("页边距离已保存");
      });
      $(".designer-side").on("change", "input,select,textarea", function () {
        commitSheetUndo();
      });
      $(".designer-side").on("toggle", "#designer-advanced", function () {
        window.__yyjAdvancedOpen = !!this.open;
      });
      $(".designer-side").on("blur", "#f-digits", function () {
        commitSheetUndo();
      });
      function syncBlankLayout(fromNM) {
        var blanks = clampNum($("#add-blank-count").val(), 1, 20, 1);
        var rows = clampNum($("#add-blank-rows").val(), 1, 24, 1);
        $("#add-blank-count").val(blanks);
        $("#add-blank-rows").val(rows);
        if (fromNM) {
          $("#add-blanks-per-row").val(rows <= blanks ? Math.ceil(blanks / rows) : 1);
        } else {
          var perRow = clampNum($("#add-blanks-per-row").val(), 1, 8, 1);
          $("#add-blanks-per-row").val(perRow);
          $("#add-blank-rows").val(Math.ceil(blanks / perRow));
        }
        $("#add-lines-per-blank").val(1);
      }
      var qGenDraft = [];
      var qGenClosed = {};
      var qGenRemoved = {};
      function genItemHeadHtml(item) {
        return "<b>" + item.no + "</b>" + genItemSummary(item) +
          '<a class="q-gen-del" data-no="' + item.no + '" title="删除">×</a>' +
          '<i class="q-gen-caret"></i>';
      }
      function headerGenItem(no) {
        var major = $("#add-major").val();
        var kind = $("#add-kind").val();
        var isBlank = kind === "填空题";
        if (isBlank && !$("#add-fill-custom").is(":checked")) syncBlankLayout(false);
        var fillCustom = isBlank && $("#add-fill-custom").is(":checked");
        var headerParts = fillCustom ? readFillParts($("#q-gen-batch")) : [];
        var blankCount = isBlank ? (fillCustom ? Math.max(1, fillPartBlankTotal(headerParts)) : clampNum($("#add-blank-count").val(), 1, 20, 1)) : 0;
        var headerIndependent = $("#add-independent").is(":checked");
        var headerAlign = kind === "选择题" ? choiceAlignName($("#add-choice-align").val()) : "";
        return {
          no: no,
          choiceMode: major === "客观题" && kind === "选择题" ? ($("#add-choice-mode").val() || "单选") : "",
          choiceDirection: kind === "选择题" ? choiceDirectionName($("#add-choice-direction").val()) : "",
          choiceAlign: headerAlign,
          choiceLeftGap: kind === "选择题" && headerAlign === "左对齐" ? choiceLeftGapValue($("#add-choice-left-gap").val()) : null,
          independent: headerIndependent,
          independentGap: headerIndependent ? independentGapPx($("#add-independent-gap").val()) : 0,
          score: (function () {
            if (fillCustom) return fillPartScoreTotal(headerParts);
            if (kind === "解答题") {
              var headerSubs = answerSubs({
                subCount: clampNum($("#add-sub-count").val(), 0, 12, 0),
                lineCount: Number($("#add-lines").val()) || 6,
                subs: readAnswerSubs($("#q-gen-batch"), "q-add-sub-lines")
              });
              if (headerSubs.length) return answerSubScoreTotal(headerSubs);
            }
            return Number($("#add-score").val()) || (kind === "作文题" ? 60 : 3);
          })(),
          optionCount: kind === "判断题" ? 2 : (Number($("#add-opt-count").val()) || 4),
          optionStyle: kind === "判断题" ? ($("#add-opt-style").val() || "√×") : ($("#add-opt-style").val() || "大写字母"),
          layout: kind === "解答题" || kind === "作文题" ? "每行一题" : (kind === "选择题" ? choiceLayoutName($("#add-choice-cols").val()) : ($("#add-layout").val() || (isBlank ? "每行两题" : "每行一题"))),
          itemCols: kind === "选择题" ? clampNum($("#add-choice-cols").val(), 1, 5, 2) : (kind === "作文题" && sheet.subjectName === "语文" ? (readEssayPageCols($("#q-gen-batch"), "add-essay-page-col", { lineCount: Number($("#add-lines").val()) || 71, itemCols: 17 })[0] || 17) : 0),
          essayPageCols: kind === "作文题" && sheet.subjectName === "语文" ? readEssayPageCols($("#q-gen-batch"), "add-essay-page-col", { lineCount: Number($("#add-lines").val()) || 71, itemCols: 17 }) : [],
          lineCount: Number($("#add-lines").val()) || 6,
          blankCount: blankCount,
          blankRows: isBlank ? clampNum($("#add-blank-rows").val(), 1, 24, 1) : 0,
          blanksPerRow: isBlank ? clampNum($("#add-blanks-per-row").val(), 1, 8, 1) : 0,
          linesPerBlank: isBlank ? 1 : 0,
          fillCustom: fillCustom,
          fillParts: headerParts,
          showLines: $("#add-show-lines").is(":checkbox") ? $("#add-show-lines").is(":checked") : $("#add-show-lines").val() !== "0",
          parentNoStyle: parentNoStyleName({ parentNoStyle: $("#add-parent-no-style").val() }, false),
          hideParentNo: $("#add-parent-no-style").val() === "隐藏",
          subCount: kind === "解答题" ? clampNum($("#add-sub-count").val(), 0, 12, 0) : 0,
          subStyle: subStyleName($("#add-sub-style").val()),
          subs: kind === "解答题" ? readAnswerSubs($("#q-gen-batch"), "q-add-sub-lines") : []
        };
      }
      function genItemSummary(item) {
        var kind = $("#add-kind").val();
        var major = $("#add-major").val();
        if (major === "客观题" && kind === "选择题") {
          return "<span>" + (item.choiceMode || "单选") + "</span><span>每题 " + item.score + " 分</span><span>每题 " + item.optionCount + " 个选项，选项类型 " + item.optionStyle + "</span><span>每行 " + choiceItemCols(item) + " 题</span><span>排列方向 " + choiceDirectionName(item.choiceDirection) + "</span><span>对齐方式 " + choiceAlignName(item.choiceAlign) + "</span>" +
            (choiceAlignName(item.choiceAlign) === "左对齐" && choiceLeftGapValue(item.choiceLeftGap) !== null ? "<span>题间水平距离 " + choiceLeftGapValue(item.choiceLeftGap) + " px</span>" : "");
        }
        if (kind === "判断题") {
          return "<span>判断题</span><span>每题 " + item.score + " 分</span><span>选项 " + optionLetters({ qType: "判断题", optionStyle: item.optionStyle }).join(" ") + "</span>";
        }
        if (kind === "填空题") {
          return item.fillCustom
            ? "<span>自定义格式 " + fillParts(item).length + " 行</span><span>总分 " + fillPartScoreTotal(fillParts(item)) + " 分</span>"
            : "<span>每题 " + item.blankCount + " 空</span><span>每空 " + item.score + " 分，共 " + (item.blankCount * item.score) + " 分</span><span>" + item.blankRows + " 行 " + item.blankCount + " 空，每行 " + item.blanksPerRow + " 空</span>";
        }
        if (kind === "解答题") {
          var subs = answerSubs(item);
          return "<span>解答题</span><span>每题 " + (subs.length ? answerSubScoreTotal(subs) : item.score) + " 分</span>" +
            (subs.length ? "<span>" + subs.length + " 小题，编号样式 " + (subStyleName(item.subStyle) === "(1)" ? "(1)" : "1.") + "</span><span>" + subs.map(function (sub, i) { return answerSubLabel(item.subStyle, i + 1, sub) + sub.score + "分/" + sub.lineCount + "行"; }).join(" ") + "</span>" : "<span>每题 " + item.lineCount + " 行</span>") +
            (item.showLines === false ? "<span>无横线</span>" : "") +
            (item.parentNoStyle && item.parentNoStyle !== "另开" ? "<span>大题题号" + item.parentNoStyle + "</span>" : "");
        }
        return "<span>" + kind + "</span><span>每题 " + item.score + " 分</span><span>" + (kind === "作文题" ? (sheet.subjectName === "语文" ? chineseEssayPageColsList(item).map(function (n, i) { return "第" + (i + 1) + "页每行" + n + "格"; }).join("，") + "，" : "") + item.lineCount + " 行" : (item.layout || "每行一题") + "，" + item.lineCount + " 行") + "</span>" + (item.showLines === false ? "<span>无横线</span>" : "");
      }
      function fillBlankEditorHtml(item, ids) {
        var layout = item.layout || "每行两题";
        var custom = !!item.fillCustom;
        var parts = custom ? fillParts(item, fillPartFallbackScore(item)) : [];
        var total = custom ? fillPartScoreTotal(parts.length ? parts : fillParts({ fillParts: [{ blanks: item.blankCount || 1 }] }, Number(item.score) || 5)) : 0;
        var scoreRow = custom
          ? '<div class="q-fill-row"><label>总分</label><input class="form-control input-sm q-gen-no q-fill-total ' + (ids.scoreClass || "") + '" ' + (ids.scoreId ? 'id="' + ids.scoreId + '"' : "") + ' value="' + total + '" readonly><span>分</span>' +
            '<input type="hidden" class="' + (ids.blankCountClass || "") + '" ' + (ids.blankCountId ? 'id="' + ids.blankCountId + '"' : "") + ' value="' + (item.blankCount || fillPartBlankTotal(parts) || 1) + '">' +
            (ids.apply ? '<button type="button" class="btn btn-pri btn-sm" id="btn-apply-all">一键应用</button>' : "") + "</div>"
          : '<div class="q-fill-row"><label>每题</label><input class="form-control input-sm q-gen-no ' + (ids.blankCountClass || "") + '" ' + (ids.blankCountId ? 'id="' + ids.blankCountId + '"' : "") + ' value="' + item.blankCount + '"><span>空</span>' +
            '<label>每空</label><input class="form-control input-sm q-gen-no ' + (ids.scoreClass || "") + '" ' + (ids.scoreId ? 'id="' + ids.scoreId + '"' : "") + ' value="' + item.score + '"><span>分</span>' +
            (ids.apply ? '<button type="button" class="btn btn-pri btn-sm" id="btn-apply-all">一键应用</button>' : "") + "</div>";
        var customCheck = '<label class="side-check"><input type="checkbox" class="q-fill-custom-check"' + (ids.customId ? ' id="' + ids.customId + '"' : "") + (item.fillCustom ? " checked" : "") + "> 自定义格式</label>";
        var layoutRow = custom
          ? '<div class="q-fill-row">' +
            '<input type="hidden" class="' + (ids.layoutClass || "") + '" ' + (ids.layoutId ? 'id="' + ids.layoutId + '"' : "") + ' value="' + escAttr(layout) + '">' +
            '<input type="hidden" class="' + (ids.rowsClass || "") + '" ' + (ids.rowsId ? 'id="' + ids.rowsId + '"' : "") + ' value="' + (item.blankRows || 1) + '">' +
            '<input type="hidden" class="' + (ids.perRowClass || "") + '" ' + (ids.perRowId ? 'id="' + ids.perRowId + '"' : "") + ' value="' + (item.blanksPerRow || 1) + '">' +
            customCheck + "</div>"
          : '<div class="q-fill-row"><label>布局</label><select class="form-control input-sm ' + (ids.layoutClass || "") + '" ' + (ids.layoutId ? 'id="' + ids.layoutId + '"' : "") + '><option' + (layout === "每行两题" ? " selected" : "") + '>每行两题</option><option' + (layout === "每行一题" ? " selected" : "") + '>每行一题</option><option' + (layout === "每行三题" ? " selected" : "") + '>每行三题</option><option' + (layout === "每行四题" ? " selected" : "") + '>每行四题</option><option' + (layout === "每行五题" ? " selected" : "") + '>每行五题</option></select>' +
            '<label>行数</label><input class="form-control input-sm q-gen-no ' + (ids.rowsClass || "") + '" ' + (ids.rowsId ? 'id="' + ids.rowsId + '"' : "") + ' value="' + item.blankRows + '">' +
            '<label>每行</label><input class="form-control input-sm q-gen-no ' + (ids.perRowClass || "") + '" ' + (ids.perRowId ? 'id="' + ids.perRowId + '"' : "") + ' value="' + item.blanksPerRow + '"><span>空</span>' +
            customCheck + "</div>";
        return '<div class="q-fill-block">' +
          scoreRow +
          layoutRow +
          fillPartsEditorHtml(item) +
        "</div>";
      }
      function genItemEditor(item) {
        var kind = $("#add-kind").val();
        var major = $("#add-major").val();
        var html = '<div class="q-gen-item-edit">';
        if (major === "客观题" && kind === "选择题") {
          html += '<select class="form-control input-sm q-row-mode"><option' + (item.choiceMode !== "多选" ? " selected" : "") + '>单选</option><option' + (item.choiceMode === "多选" ? " selected" : "") + '>多选</option></select>' +
            '<label>每题</label><input class="form-control input-sm q-gen-no q-row-score" value="' + item.score + '"><span>分</span>' +
            '<label>每题</label><input class="form-control input-sm q-gen-no q-row-opt-count" value="' + item.optionCount + '"><span>个选项，选项类型</span>' +
            '<select class="form-control input-sm q-row-opt-style"><option' + (item.optionStyle !== "小写字母" ? " selected" : "") + '>大写字母</option><option' + (item.optionStyle === "小写字母" ? " selected" : "") + '>小写字母</option></select>' +
            '<label>每行</label><input class="form-control input-sm q-gen-no q-row-choice-cols" value="' + choiceItemCols(item) + '"><span>题</span>';
        } else if (kind === "判断题") {
          html += '<label>每题</label><input class="form-control input-sm q-gen-no q-row-score" value="' + item.score + '"><span>分</span>' +
            '<label>选项类型</label><select class="form-control input-sm q-row-opt-style"><option' + (item.optionStyle !== "对错" && item.optionStyle !== "TF" && item.optionStyle !== "AB" ? " selected" : "") + ' value="√×">√ ×</option><option' + (item.optionStyle === "对错" ? " selected" : "") + '>对错</option><option' + (item.optionStyle === "TF" ? " selected" : "") + ' value="TF">T F</option><option' + (item.optionStyle === "AB" ? " selected" : "") + ' value="AB">A B</option></select>';
        } else if (kind === "填空题") {
          html += fillBlankEditorHtml(item, {
            blankCountClass: "q-row-blank-count",
            scoreClass: "q-row-score",
            layoutClass: "q-row-layout",
            rowsClass: "q-row-blank-rows",
            perRowClass: "q-row-blanks-per-row"
          });
        } else if (kind === "解答题") {
          html += '<div class="q-fill-block q-answer-block"><div class="q-fill-row">' +
            (answerSubs(item).length ? "" : '<label>每题</label><input class="form-control input-sm q-gen-no q-row-score" value="' + item.score + '"><span>分</span>') +
            '<label>小题数量</label><input class="form-control input-sm q-gen-no q-row-sub-count" value="' + clampNum(item.subCount, 0, 12, 0) + '">' +
            '<label>编号样式</label><select class="form-control input-sm q-row-sub-style"><option' + (subStyleName(item.subStyle) !== "(1)" ? " selected" : "") + '>1.</option><option' + (subStyleName(item.subStyle) === "(1)" ? " selected" : "") + '>(1)</option></select>' +
            (answerSubs(item).length ? "" : '<label>每题</label><input class="form-control input-sm q-gen-no q-row-lines" value="' + item.lineCount + '"><span>行</span>') +
            '<label class="side-check"><input type="checkbox" class="q-row-show-lines"' + (item.showLines === false ? "" : " checked") + "> 生成横线</label>" +
            parentNoStyleSelect(parentNoStyleName(item, false), "q-row-parent-no-style") + "</div>" +
            answerSubLinesHtml(item, "q-row-sub-lines") + "</div>";
        } else {
          html += '<label>每题</label><input class="form-control input-sm q-gen-no q-row-score" value="' + item.score + '"><span>分</span>' +
            (kind === "作文题" ? (sheet.subjectName === "语文" ? essayPageColsHtml(item, "q-row-essay-page-col") : "") : '<label>布局</label><select class="form-control input-sm q-row-layout"><option' + (item.layout !== "每行两题" && item.layout !== "每行三题" ? " selected" : "") + '>每行一题</option><option' + (item.layout === "每行两题" ? " selected" : "") + '>每行两题</option><option' + (item.layout === "每行三题" ? " selected" : "") + '>每行三题</option></select>') +
            '<label>行数</label><input class="form-control input-sm q-gen-no q-row-lines" value="' + item.lineCount + '">' +
            '<label class="side-check"><input type="checkbox" class="q-row-show-lines"' + (item.showLines === false ? "" : " checked") + "> 生成横线</label>";
        }
        return html + "</div>";
      }
      function readGenItem($item) {
        var no = Number($item.data("no"));
        var item = headerGenItem(no);
        if ($item.find(".q-row-mode").length) item.choiceMode = $item.find(".q-row-mode").val() || "单选";
        if ($item.find(".q-row-score").length) item.score = Number($item.find(".q-row-score").val()) || item.score;
        if ($item.find(".q-row-opt-count").length) item.optionCount = clampNum($item.find(".q-row-opt-count").val(), 2, 8, 4);
        if ($item.find(".q-row-opt-style").length) item.optionStyle = $item.find(".q-row-opt-style").val() || "大写字母";
        if ($item.find(".q-row-choice-cols").length) {
          item.itemCols = clampNum($item.find(".q-row-choice-cols").val(), 1, 5, 2);
          item.layout = choiceLayoutName(item.itemCols);
        }
        if ($item.find(".q-row-layout").length) item.layout = $item.find(".q-row-layout").val() || item.layout;
        if ($item.find(".q-row-essay-page-col").length) {
          item.essayPageCols = readEssayPageCols($item, "q-row-essay-page-col", item);
          item.itemCols = item.essayPageCols[0] || 17;
        }
        if ($item.find(".q-row-lines").length) item.lineCount = clampNum($item.find(".q-row-lines").val(), 1, $("#add-kind").val() === "作文题" && sheet.subjectName === "语文" ? 120 : 30, item.lineCount);
        if ($item.find(".q-row-blank-count").length) item.blankCount = clampNum($item.find(".q-row-blank-count").val(), 1, 20, 1);
        if ($item.find(".q-row-blank-rows").length) item.blankRows = clampNum($item.find(".q-row-blank-rows").val(), 1, 24, 1);
        if ($item.find(".q-row-blanks-per-row").length) item.blanksPerRow = clampNum($item.find(".q-row-blanks-per-row").val(), 1, 8, 1);
        if ($item.find(".q-row-blank-count").length) item.linesPerBlank = 1;
        if ($item.find(".q-fill-custom-check").length) {
          var customChecked = $item.find(".q-fill-custom-check").is(":checked");
          var showingCustom = $item.find(".q-fill-total").length > 0;
          item.fillCustom = customChecked;
          if (customChecked) {
            item.fillParts = readFillParts($item);
            if (!showingCustom) {
              var perNow = Number($item.find(".q-row-score").val()) || 5;
              item.fillParts = (item.fillParts.length ? item.fillParts : [{ blanks: item.blankCount || 1 }]).map(function (part) {
                return fillParts({ fillParts: [{ prefix: part.prefix, blanks: part.blanks, joiner: part.joiner, extraLines: part.extraLines, gridCount: part.gridCount, blankStyle: part.blankStyle, prefixMode: part.prefixMode }] }, perNow)[0];
              });
            }
            item.blankCount = Math.max(1, fillPartBlankTotal(item.fillParts));
            item.score = fillPartScoreTotal(item.fillParts);
          } else {
            if (showingCustom) {
              var prevParts = readFillParts($item);
              item.score = (prevParts[0] && prevParts[0].scores && prevParts[0].scores.length) ? prevParts[0].scores[0] : 5;
            }
            item.fillParts = [];
          }
        }
        if ($item.find(".q-row-show-lines").length) item.showLines = $item.find(".q-row-show-lines").is(":checked");
        if ($item.find(".q-row-parent-no-style").length) {
          item.parentNoStyle = parentNoStyleName({ parentNoStyle: $item.find(".q-row-parent-no-style").val() }, false);
          item.hideParentNo = item.parentNoStyle === "隐藏";
        }
        if ($item.find(".q-row-sub-count").length) item.subCount = clampNum($item.find(".q-row-sub-count").val(), 0, 12, 0);
        if ($item.find(".q-row-sub-style").length) item.subStyle = subStyleName($item.find(".q-row-sub-style").val());
        if ($item.find(".q-row-sub-count").length) item.subs = readAnswerSubs($item, "q-row-sub-lines");
        if ($item.find(".q-row-sub-style").length) {
          var prevStyle = $item.attr("data-sub-style") || item.subStyle;
          if (prevStyle !== item.subStyle) item.subs = restyleSubNos(item.subs, prevStyle, item.subStyle);
        }
        if (answerSubs(item).length) item.score = answerSubScoreTotal(answerSubs(item));
        return item;
      }
      function syncGenDraft(resetAll) {
        var from = Number($("#add-from").val());
        var to = Number($("#add-to").val());
        if (!from || !to || to < from || to - from >= 60) {
          qGenDraft = [];
          return;
        }
        var old = {};
        qGenDraft.forEach(function (item) { old[item.no] = item; });
        var next = [];
        for (var n = from; n <= to; n++) {
          if (qGenRemoved[n]) continue;
          next.push(!resetAll && old[n] ? old[n] : headerGenItem(n));
        }
        qGenDraft = next;
        Object.keys(qGenClosed).forEach(function (no) {
          if (Number(no) < from || Number(no) > to) delete qGenClosed[no];
        });
        Object.keys(qGenRemoved).forEach(function (no) {
          if (Number(no) < from || Number(no) > to) delete qGenRemoved[no];
        });
      }
      function applyHeaderToDraft() {
        qGenDraft = qGenDraft.map(function (item) { return headerGenItem(item.no); });
      }
      function refreshAddRows() {
        syncGenDraft(false);
        if (!qGenDraft.length) {
          $("#q-gen-rows").empty();
          return;
        }
        $("#q-gen-rows").html(qGenDraft.map(function (item) {
          return '<div class="q-gen-item' + (qGenClosed[item.no] ? "" : " open") + '" data-no="' + item.no + '" data-sub-style="' + (subStyleName(item.subStyle) === "(1)" ? "(1)" : "1.") + '">' +
            '<div class="q-gen-item-head">' + genItemHeadHtml(item) + "</div>" +
            genItemEditor(item) + "</div>";
        }).join(""));
      }
      function renderGenBatch() {
        var major = $("#add-major").val();
        var kind = $("#add-kind").val();
        var html = "";
        if (major === "客观题" && kind === "选择题") {
          html = '<select id="add-choice-mode" class="form-control input-sm"><option>单选</option><option>多选</option></select>' +
            '<label>每题</label><input id="add-score" class="form-control input-sm q-gen-no" value="3"><span>分</span>' +
            '<label>每题</label><input id="add-opt-count" class="form-control input-sm q-gen-no" value="4"><span>个选项，选项类型</span>' +
            '<select id="add-opt-style" class="form-control input-sm"><option>大写字母</option><option>小写字母</option></select>' +
            '<label>每行</label><input id="add-choice-cols" class="form-control input-sm q-gen-no" value="2"><span>题</span>' +
            '<span class="q-gen-line-break"></span>' +
            '<label>排列方向</label><select id="add-choice-direction" class="form-control input-sm"><option>横向</option><option selected>纵向</option></select>' +
            '<label>对齐方式</label><select id="add-choice-align" class="form-control input-sm"><option>居中</option><option selected>左对齐</option><option>右对齐</option></select>' +
            '<span id="add-choice-left-gap-wrap" class="q-gen-left-gap"><label>题间水平距离</label><input id="add-choice-left-gap" class="form-control input-sm q-gen-no" placeholder="自动"><span>px</span></span>';
        } else if (kind === "判断题") {
          html = '<label>每题</label><input id="add-score" class="form-control input-sm q-gen-no" value="3"><span>分</span>' +
            '<label>选项类型</label><select id="add-opt-style" class="form-control input-sm"><option value="√×">√ ×</option><option>对错</option><option value="TF">T F</option><option value="AB">A B</option></select>';
        } else if (kind === "填空题") {
          html = fillBlankEditorHtml({ blankCount: 1, score: 5, layout: "每行两题", blankRows: 1, blanksPerRow: 1, fillCustom: false, fillParts: [] }, {
            blankCountId: "add-blank-count",
            scoreId: "add-score",
            layoutId: "add-layout",
            rowsId: "add-blank-rows",
            perRowId: "add-blanks-per-row",
            customId: "add-fill-custom",
            apply: true
          });
        } else if (kind === "解答题") {
          html = '<div class="q-fill-block q-answer-block"><div class="q-fill-row">' +
            '<span id="add-score-wrap"><label>每题</label><input id="add-score" class="form-control input-sm q-gen-no" value="10"><span>分</span></span>' +
            '<label>小题数量</label><input id="add-sub-count" class="form-control input-sm q-gen-no" value="0">' +
            '<label>编号样式</label><select id="add-sub-style" class="form-control input-sm"><option>1.</option><option>(1)</option></select>' +
            '<span id="add-lines-wrap"><label>每题</label><input id="add-lines" class="form-control input-sm q-gen-no" value="6"><span>行</span></span>' +
            '<label class="side-check"><input type="checkbox" id="add-show-lines" checked> 生成横线</label>' +
            parentNoStyleSelect("另开", "", "add-parent-no-style") +
            '<button type="button" class="btn btn-pri btn-sm" id="btn-apply-all">一键应用</button></div>' +
            '<div id="add-answer-subs"></div></div>';
        } else {
          html = '<label>每题</label><input id="add-score" class="form-control input-sm q-gen-no" value="' + (kind === "作文题" ? 60 : 10) + '"><span>分</span>' +
            (kind === "作文题" ? (sheet.subjectName === "语文" ? essayPageColsHtml({ lineCount: essayDefaultLines(sheet, kind), itemCols: 17 }, "add-essay-page-col") : "") : '<label>布局</label><select id="add-layout" class="form-control input-sm"><option>每行一题</option><option>每行两题</option><option>每行三题</option></select>') +
            '<label>行数</label><input id="add-lines" class="form-control input-sm q-gen-no" value="' + essayDefaultLines(sheet, kind) + '">' +
            '<label class="side-check"><input type="checkbox" id="add-show-lines" checked> 生成横线</label>';
        }
        if (kind !== "填空题" && kind !== "解答题") html += '<button type="button" class="btn btn-pri btn-sm" id="btn-apply-all">一键应用</button>';
        if (html.indexOf('id="add-choice-mode"') < 0) html += '<input type="hidden" id="add-choice-mode" value="单选">';
        if (html.indexOf('id="add-opt-count"') < 0) html += '<input type="hidden" id="add-opt-count" value="' + (kind === "判断题" ? 2 : 4) + '">';
        if (html.indexOf('id="add-opt-style"') < 0) html += '<input type="hidden" id="add-opt-style" value="' + (kind === "判断题" ? "√×" : "大写字母") + '">';
        if (html.indexOf('id="add-blank-count"') < 0) html += '<input type="hidden" id="add-blank-count" value="1"><input type="hidden" id="add-blank-rows" value="1"><input type="hidden" id="add-blanks-per-row" value="1">';
        html += '<input type="hidden" id="add-lines-per-blank" value="1">';
        if (html.indexOf('id="add-choice-cols"') < 0) html += '<input type="hidden" id="add-choice-cols" value="2">';
        if (html.indexOf('id="add-choice-direction"') < 0) html += '<input type="hidden" id="add-choice-direction" value="纵向">';
        if (html.indexOf('id="add-choice-align"') < 0) html += '<input type="hidden" id="add-choice-align" value="左对齐">';
        if (html.indexOf('id="add-layout"') < 0) html += '<input type="hidden" id="add-layout" value="每行一题">';
        if (html.indexOf('id="add-lines"') < 0) html += '<input type="hidden" id="add-lines" value="6">';
        if (html.indexOf('id="add-show-lines"') < 0) html += '<input type="hidden" id="add-show-lines" value="1">';
        if (html.indexOf('id="add-parent-no-style"') < 0) html += '<input type="hidden" id="add-parent-no-style" value="另开">';
        if (html.indexOf('id="add-sub-count"') < 0) html += '<input type="hidden" id="add-sub-count" value="0"><input type="hidden" id="add-sub-style" value="1.">';
        $("#q-gen-batch").toggleClass("q-fill-batch", kind === "填空题" || kind === "解答题").html(html);
      }
      function syncAnswerBatch() {
        if ($("#add-kind").val() !== "解答题" || !$("#add-sub-count").length) return;
        var item = headerGenItem(0);
        var prevStyle = $("#add-answer-subs").attr("data-sub-style") || item.subStyle;
        if (prevStyle !== item.subStyle) item.subs = restyleSubNos(item.subs, prevStyle, item.subStyle);
        $("#add-score-wrap").toggle(!item.subCount);
        $("#add-lines-wrap").toggle(!item.subCount);
        $("#add-answer-subs").attr("data-sub-style", item.subStyle).html(answerSubLinesHtml(item, "q-add-sub-lines"));
      }
      function fillAddKinds() {
        var major = $("#add-major").val();
        var kinds = major === "客观题" ? ["选择题", "判断题"] : ["填空题", "解答题"];
        if (major === "主观题" && isEssaySubject(sheet)) kinds.push("作文题");
        var current = $("#add-kind").val();
        $("#add-kind").html(kinds.map(function (k) { return "<option>" + k + "</option>"; }).join(""));
        if (kinds.indexOf(current) >= 0) $("#add-kind").val(current);
        var kind = $("#add-kind").val();
        var isBlank = kind === "填空题";
        if (!$("#add-title").val()) $("#add-title").attr("placeholder", kind === "判断题" ? "例如：二、判断题" : (isBlank ? "例如：二、填空题" : (major === "客观题" ? "例如：一、选择题" : "例如：三、解答题")));
        renderGenBatch();
        $("#add-choice-mode").val("单选");
        $("#add-score").val(kind === "作文题" ? 60 : (isBlank ? 5 : (major === "主观题" ? 10 : 3)));
        $("#add-opt-count").val(kind === "判断题" ? 2 : 4);
        $("#add-opt-style").val(kind === "判断题" ? "√×" : "大写字母");
        $("#add-blank-count, #add-blank-rows, #add-blanks-per-row, #add-lines-per-blank").val(1);
        $("#add-choice-cols").val(2);
        if ($("#add-choice-direction").length) $("#add-choice-direction").val("纵向");
        if ($("#add-choice-align").length) $("#add-choice-align").val("左对齐");
        if ($("#add-choice-left-gap").length) $("#add-choice-left-gap").val("");
        if ($("#add-choice-left-gap-wrap").length) $("#add-choice-left-gap-wrap").toggle($("#add-choice-align").val() === "左对齐");
        $("#add-independent").prop("checked", false);
        $("#add-independent-gap").val(0);
        $("#add-independent-gap-wrap").hide();
        $("#add-layout").val(isBlank ? "每行两题" : "每行一题");
        $("#add-lines").val(essayDefaultLines(sheet, kind));
        if ($("#add-show-lines").is(":checkbox")) $("#add-show-lines").prop("checked", true);
        else $("#add-show-lines").val("1");
        if ($("#add-parent-no-style").length) $("#add-parent-no-style").val("另开");
        qGenDraft = [];
        qGenClosed = {};
        qGenRemoved = {};
        refreshAddRows();
      }
      function appendQuestionRow(q) {
        $("#q-table tbody").append(questionRowHtml(q));
      }
      var restoringSheet = false;
      function sheetSnapshot() {
        liveSheet();
        return {
          questions: JSON.parse(JSON.stringify(sheet.questions || [])),
          paperSize: sheetPaperName(sheet.paperSize),
          layout: sheetCardLayout(sheet.layout),
          examNoMode: sheet.examNoMode,
          examNoDigits: sheet.examNoDigits,
          redCard: !!sheet.redCard,
          verticalObj: sheet.verticalObj !== false,
          abPaper: !!sheet.abPaper,
          sheetColor: sheetColorName(sheet.sheetColor),
          fillStyle: sheetFillStyle(sheet),
          headerStyle: sheetHeaderStyle(sheet),
          cornerMark: cornerMarkName(sheet.cornerMark),
          cornerMarkCount: cornerMarkCount(sheet),
          choiceGap: choiceGapPx(sheet.choiceGap),
          choiceOptionVGap: freeNum(sheet.choiceOptionVGap, 0),
          choiceItemGap: choiceItemPos(sheet.choiceItemGap),
          choiceItemVGap: freeNum(sheet.choiceItemVGap, 0),
          answerLineGap: (typeof SheetBalanceLayout!=="undefined"&&SheetBalanceLayout.sheetDisplayLineGapPx?SheetBalanceLayout.sheetDisplayLineGapPx(sheet):clampNum(sheet.answerLineGap,12,40,18)),
          answerLineGapManual: !!sheet.answerLineGapManual,
          answerLineStyle: answerLineStyle(sheet.answerLineStyle),
          pageGap: clampNum(sheet.pageGap, 0, 200, 16),
          pageMarginAxis: sheet.pageMarginAxis === "垂直" ? "垂直" : "水平",
          pageMarginH: pageMarginSaved(sheet, "水平"),
          pageMarginV: pageMarginSaved(sheet, "垂直"),
          pageFill: sheetPageFill(sheet.pageFill),
          sheetDone: sheetDoneOn(sheet.sheetDone),
          inserts: sheetInserts(sheet),
          freeOffsets: sheetFreeOffsets(sheet)
        };
      }
      function commitSheetUndo() {
        if (restoringSheet) return;
        var snap = sheetSnapshot();
        var key = JSON.stringify(snap);
        if (!sheetUndo.last) {
          sheetUndo.last = snap;
          return;
        }
        if (JSON.stringify(sheetUndo.last) === key) return;
        sheetUndo.stack.push(sheetUndo.last);
        if (sheetUndo.stack.length > 80) sheetUndo.stack.shift();
        sheetUndo.last = snap;
      }
      function restoreSheetSnap(snap) {
        restoringSheet = true;
        sheet.questions = JSON.parse(JSON.stringify(snap.questions || []));
        sheet.paperSize = sheetPaperName(snap.paperSize);
        sheet.layout = sheetCardLayout(snap.layout);
        sheet.examNoMode = examNoModeName(snap.examNoMode);
        sheet.examNoDigits = snap.examNoDigits || 8;
        sheet.redCard = !!snap.redCard;
        sheet.verticalObj = snap.verticalObj !== false;
        sheet.abPaper = !!snap.abPaper;
        sheet.sheetColor = sheetColorName(snap.sheetColor);
        sheet.fillStyle = sheetFillStyle(snap);
        sheet.headerStyle = sheetHeaderStyle(snap);
        sheet.cornerMark = cornerMarkName(snap.cornerMark);
        sheet.cornerMarkCount = cornerMarkCount(snap);
        sheet.choiceGap = choiceGapPx(snap.choiceGap);
        sheet.choiceOptionVGap = freeNum(snap.choiceOptionVGap, 0);
        sheet.choiceItemGap = choiceItemPos(snap.choiceItemGap);
        sheet.choiceItemVGap = freeNum(snap.choiceItemVGap, 0);
        sheet.answerLineGap = clampNum(snap.answerLineGap, 12, 40, 18);
        sheet.answerLineGapManual = !!snap.answerLineGapManual;
        sheet._honorLineGap = !!snap.answerLineGapManual || !!sheet._honorLineGap;
        sheet.answerLineStyle = answerLineStyle(snap.answerLineStyle);
        sheet.pageGap = clampNum(snap.pageGap, 0, 200, 16);
        sheet.pageMarginAxis = snap.pageMarginAxis === "垂直" ? "垂直" : "水平";
        sheet.pageMarginH = snap.pageMarginH == null ? undefined : clampMargin(snap.pageMarginH);
        sheet.pageMarginV = snap.pageMarginV == null ? undefined : clampMargin(snap.pageMarginV);
        sheet.pageFill = sheetPageFill(snap.pageFill);
        sheet.sheetDone = sheetDoneOn(snap.sheetDone);
        sheet.inserts = normalizeSheetInserts(snap.inserts);
        sheet.freeOffsets = normalizeFreeOffsets(snap.freeOffsets);
        $("#f-sheet-paper").val(sheetPaperName(sheet.paperSize));
        $("input[name=sheetCardLayout][value='" + sheetCardLayout(sheet.layout) + "']").prop("checked", true);
        $("#sheet-paper-label").text(sheetPaperName(sheet.paperSize) + " · " + sheetLayoutLabel(sheet.layout));
        $("#f-fill-area-style").val(fillAreaStyleValue(sheet));
        $("#f-corner-mark").val(cornerMarkName(sheet.cornerMark));
        $("#f-corner-count").val(cornerMarkCount(sheet));
        $("#f-choice-gap").val(sheet.choiceGap);
        $("#f-choice-option-vgap").val(sheet.choiceOptionVGap);
        $("#f-choice-item-gap").val(sheet.choiceItemGap);
        $("#f-choice-item-vgap").val(sheet.choiceItemVGap);
        $("#f-answer-line-gap").val(sheet.answerLineGap);
        $("#f-answer-line-style").val(sheet.answerLineStyle);
        $("#f-page-gap").val(sheet.pageGap);
        $("#f-page-margin-axis").val(sheet.pageMarginAxis);
        $("#f-page-margin").val(pageMarginValue(sheet, sheet.pageMarginAxis));
        $("#f-digits").val(sheet.examNoDigits);
        $("input[name=sheetColor][value='" + sheet.sheetColor + "']").prop("checked", true);
        $("input[name=fillStyle][value='" + sheetFillStyle(sheet) + "']").prop("checked", true);
        $("#f-red").prop("checked", sheet.redCard);
        $("#f-vert").prop("checked", sheet.verticalObj);
        $("#f-ab").prop("checked", sheet.abPaper);
        $("#q-table tbody").html((sheet.questions || []).map(questionRowHtml).join(""));
        $("#f-choice-gap-wrap").toggle((sheet.questions || []).some(function (q) { return q.qType === "选择题" || q.qType === "判断题"; }));
        $("#f-answer-gap-wrap").toggle((sheet.questions || []).some(function (q) { return q.qType === "解答题"; }));
        $("#sheet-live").html(sheetPreviewHtml(sheet));
        paintImportedProof(sheet);
        syncQuestionSummary(sheet);
        if (typeof refreshInsertList === "function") refreshInsertList();
        fitSheetSpread();
        syncSheetViewBar(sheet);
        $("#btn-page-fill").toggleClass("on", !!sheet.pageFill).attr("aria-pressed", sheet.pageFill ? "true" : "false");
        $("#btn-sheet-done").toggleClass("on", sheetDoneOn(sheet.sheetDone)).attr("aria-pressed", sheetDoneOn(sheet.sheetDone) ? "true" : "false");
        applySheetDragUi();
        restoringSheet = false;
      }
      function undoSheetEdit() {
        if (!sheetUndo.stack.length) return toast("没有可撤销的操作", "error");
        var snap = sheetUndo.stack.pop();
        restoreSheetSnap(snap);
        sheetUndo.last = snap;
        toast("已撤销上次操作");
      }
      if (!sheetUndo || sheetUndo.id !== id) sheetUndo = { id: id, stack: [], last: null, undo: undoSheetEdit };
      else sheetUndo.undo = undoSheetEdit;
      commitSheetUndo();
      fitSheetSpread();
      syncSheetViewBar(sheet);
      $("#btn-page-fill").on("click", function () {
        sheet.pageFill = !sheetPageFill(sheet.pageFill);
        liveSheet();
        commitSheetUndo();
      });
      $("#btn-sheet-done").on("click", function () {
        sheet.sheetDone = !sheetDoneOn(sheet.sheetDone);
        liveSheet();
        commitSheetUndo();
      });
      $("#btn-drag-mode").on("click", function () {
        sheetDrag.on = !sheetDrag.on;
        sheetDrag.key = "";
        sheetDrag.selected = [];
        sheetDrag.armed = false;
        sheetDrag.dragging = false;
        sheetDrag.items = [];
        sheetDrag.ignoreClick = false;
        hideDragAlignMenu();
        applySheetDragUi();
      });
      $("#sheet-live").on("click", "[data-drag-key]", function (e) {
        if (!sheetDrag.on) return;
        if (sheetDrag.ignoreClick) {
          sheetDrag.ignoreClick = false;
          return;
        }
        var $unit = sheetDragUnitFromEvent(e);
        if (!$unit || $unit[0] !== this) return;
        e.preventDefault();
        e.stopPropagation();
        var key = String($unit.attr("data-drag-key") || "");
        if (!key) return;
        if (e.ctrlKey || e.metaKey) {
          var list = sheetDrag.selected.slice();
          var idx = list.indexOf(key);
          if (idx >= 0) list.splice(idx, 1);
          else list.push(key);
          sheetDrag.selected = list;
          sheetDrag.key = list.length ? list[list.length - 1] : "";
        } else {
          sheetDrag.selected = [key];
          sheetDrag.key = key;
        }
        hideDragAlignMenu();
        applySheetDragUi();
      });
      $("#sheet-live").on("mousedown", "[data-drag-key]", function (e) {
        if (!sheetDrag.on || e.which !== 1) return;
        var $unit = sheetDragUnitFromEvent(e);
        if (!$unit || $unit[0] !== this) return;
        var key = String($unit.attr("data-drag-key") || "");
        if (!key) return;
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          return;
        }
        if (sheetDrag.selected.indexOf(key) < 0) {
          sheetDrag.selected = [key];
          sheetDrag.key = key;
          applySheetDragUi();
        } else if (!sheetDrag.key) {
          sheetDrag.key = key;
        }
        var offsets = sheetFreeOffsets(sheet);
        var keys = sheetDrag.selected.length ? sheetDrag.selected.slice() : [key];
        sheetDrag.items = keys.map(function (k) {
          var off = offsets[k] || { x: 0, y: 0 };
          return { key: k, x: off.x, y: off.y };
        });
        sheetDrag.armed = true;
        sheetDrag.dragging = false;
        sheetDrag.startX = e.clientX;
        sheetDrag.startY = e.clientY;
        e.preventDefault();
        e.stopPropagation();
      });
      $(document).off("mousemove.sheetDrag mouseup.sheetDrag").on("mousemove.sheetDrag", function (e) {
        if (!$("#sheet-live").length || !sheetDrag.on || !sheetDrag.armed || !sheetDrag.items.length) return;
        var scale = sheetLiveScale() || 1;
        var dx = (e.clientX - sheetDrag.startX) / scale;
        var dy = (e.clientY - sheetDrag.startY) / scale;
        if (!sheetDrag.dragging) {
          if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
          sheetDrag.dragging = true;
        }
        sheetDrag.items.forEach(function (item) {
          var nextX = Math.round(item.x + dx);
          var nextY = Math.round(item.y + dy);
          setSheetFreeOffset(item.key, nextX, nextY);
          var $el = $("#sheet-live [data-drag-key]").filter(function () {
            return String($(this).attr("data-drag-key") || "") === String(item.key);
          });
          $el.addClass("drag-source drag-selected");
          applyDragOffsetToEl($el, nextX, nextY);
        });
      }).on("mouseup.sheetDrag", function () {
        if (!sheetDrag.armed) return;
        var dragged = sheetDrag.dragging;
        sheetDrag.armed = false;
        sheetDrag.dragging = false;
        sheetDrag.items = [];
        clearSheetDragMarks();
        if (!dragged) {
          applySheetDragUi();
          return;
        }
        sheetDrag.ignoreClick = true;
        applySheetDragUi();
        commitSheetUndo();
      });
      function dragAlignMenuEl() {
        var $menu = $("#drag-align-menu");
        if ($menu.length) return $menu;
        $menu = $('<div id="drag-align-menu" class="drag-align-menu">' +
          '<button type="button" data-axis="horizontal">水平基准对齐</button>' +
          '<button type="button" data-axis="vertical">垂直基准对齐</button>' +
          "</div>").appendTo(document.body);
        $menu.on("click", "button", function (e) {
          e.preventDefault();
          e.stopPropagation();
          var axis = String($(this).attr("data-axis") || "");
          var baselineKey = String($menu.data("baseline") || "");
          hideDragAlignMenu();
          alignSelectedToBaseline(axis, baselineKey);
        });
        $menu.on("mousedown", function (e) { e.stopPropagation(); });
        return $menu;
      }
      function hideDragAlignMenu() {
        $("#drag-align-menu").hide();
      }
      function unitLocalPos($el, $host) {
        var el = $el[0];
        var page = el.closest(".asheet");
        var pr = page ? page.getBoundingClientRect() : $host[0].getBoundingClientRect();
        var scale = (page && page.offsetWidth) ? (pr.width / page.offsetWidth) : (sheetLiveScale() || 1);
        if (!(scale > 0)) scale = 1;
        var r = el.getBoundingClientRect();
        return { left: (r.left - pr.left) / scale, top: (r.top - pr.top) / scale };
      }
      function alignSelectedToBaseline(axis, baselineKey) {
        var $host = $("#sheet-live");
        var keys = (sheetDrag.selected || []).slice();
        if (!baselineKey || keys.length < 2 || keys.indexOf(baselineKey) < 0) return;
        var $all = $host.find("[data-drag-key]");
        function findUnit(key) {
          return $all.filter(function () {
            return String($(this).attr("data-drag-key") || "") === String(key);
          });
        }
        var $base = findUnit(baselineKey);
        if (!$base.length) return;
        var basePos = unitLocalPos($base, $host);
        var offsets = sheetFreeOffsets(sheet);
        var changed = false;
        keys.forEach(function (key) {
          if (String(key) === String(baselineKey)) return;
          var $target = findUnit(key);
          if (!$target.length) return;
          var pos = unitLocalPos($target, $host);
          var off = offsets[key] ? { x: offsets[key].x, y: offsets[key].y } : { x: 0, y: 0 };
          if (axis === "horizontal") off.y = Math.round(off.y + basePos.top - pos.top);
          else off.x = Math.round(off.x + basePos.left - pos.left);
          setSheetFreeOffset(key, off.x, off.y);
          applyDragOffsetToEl($target, off.x, off.y);
          changed = true;
        });
        if (changed) {
          applySheetDragUi();
          commitSheetUndo();
          toast(axis === "horizontal" ? "已按水平基准对齐" : "已按垂直基准对齐");
        }
      }
      $("#sheet-live").on("contextmenu", "[data-drag-key]", function (e) {
        if (!sheetDrag.on) return;
        var $unit = sheetDragUnitFromEvent(e);
        if (!$unit || $unit[0] !== this) return;
        var key = String($unit.attr("data-drag-key") || "");
        if (!key) return;
        e.preventDefault();
        e.stopPropagation();
        if (sheetDrag.selected.indexOf(key) < 0) {
          sheetDrag.selected = [key];
          sheetDrag.key = key;
          applySheetDragUi();
        }
        if (sheetDrag.selected.length < 2) {
          hideDragAlignMenu();
          return;
        }
        var $menu = dragAlignMenuEl();
        $menu.data("baseline", key).css({ left: e.clientX, top: e.clientY }).show();
        var mw = $menu.outerWidth() || 160;
        var mh = $menu.outerHeight() || 80;
        $menu.css({
          left: Math.max(4, Math.min(e.clientX, window.innerWidth - mw - 4)),
          top: Math.max(4, Math.min(e.clientY, window.innerHeight - mh - 4))
        });
      });
      $(document).off("mousedown.dragAlignMenu").on("mousedown.dragAlignMenu", function (e) {
        if (!$(e.target).closest("#drag-align-menu").length) hideDragAlignMenu();
      });
      $(document).off("keydown.dragAlignMenu").on("keydown.dragAlignMenu", function (e) {
        if (e.key === "Escape") hideDragAlignMenu();
      });
      $(window).off("scroll.dragAlignMenu").on("scroll.dragAlignMenu", hideDragAlignMenu);

      $("#btn-side-toggle").on("click", function () {
        var collapsed = $(".designer-side-wrap").toggleClass("collapsed").hasClass("collapsed");
        $(this).html(collapsed ? "&lt;" : "&gt;").attr("title", collapsed ? "展开侧栏" : "收起侧栏");
        fitSheetSpread();
      });
      $(".designer-side").on("click", ".btn-view-mode", function () {
        var pages = sheetQuestionPages(sheet.questions || [], sheet);
        var view = sheetViewState(id, pages.length);
        var mode = $(this).data("mode");
        view.mode = mode === "单页" || mode === "三页" ? mode : "双页";
        var shown = sheetViewCount(view.mode);
        view.start = Math.max(0, Math.floor(view.start / shown) * shown);
        liveSheet();
      });
      $(".designer-side").on("click", "#btn-sheet-prev", function () {
        if (this.disabled) return;
        var view = sheetViewState(id, sheetQuestionPages(sheet.questions || [], sheet).length);
        view.start = Math.max(0, view.start - sheetViewCount(view.mode));
        liveSheet();
      });
      $(".designer-side").on("click", "#btn-sheet-next", function () {
        if (this.disabled) return;
        var pages = sheetQuestionPages(sheet.questions || [], sheet);
        var view = sheetViewState(id, pages.length);
        var count = sheetViewCount(view.mode);
        var maxStart = Math.max(0, Math.floor((pages.length - 1) / count) * count);
        view.start = Math.min(maxStart, view.start + count);
        liveSheet();
      });
      fillAddKinds();
      $("#add-major, #add-kind").on("change", fillAddKinds);
      $("#q-gen-form").on("change input", "input,select", function () {
        var $item = $(this).closest(".q-gen-item");
        if ($item.length) {
          var item = readGenItem($item);
          if (this.className.indexOf("q-row-blank-count") >= 0 || this.className.indexOf("q-row-blank-rows") >= 0) {
            item.blanksPerRow = item.blankRows <= item.blankCount ? Math.ceil(item.blankCount / item.blankRows) : 1;
            item.linesPerBlank = 1;
            $item.find(".q-row-blanks-per-row").val(item.blanksPerRow);
          } else if (this.className.indexOf("q-row-blanks-per-row") >= 0) {
            item.blankRows = Math.ceil(item.blankCount / item.blanksPerRow);
            item.linesPerBlank = 1;
            $item.find(".q-row-blank-rows").val(item.blankRows);
          }
          qGenDraft = qGenDraft.map(function (row) { return row.no === item.no ? item : row; });
          if ($(this).hasClass("q-fill-part-blanks")) syncFillPartScores($(this).closest(".q-fill-part"));
          else if ($(this).closest(".q-fill-part").length) syncFillPartPreview($(this).closest(".q-fill-part"));
          if ($(this).hasClass("q-fill-part-blanks") || $(this).hasClass("q-fill-part-score")) {
            syncFillCustomTotal($item);
            item = readGenItem($item);
            qGenDraft = qGenDraft.map(function (row) { return row.no === item.no ? item : row; });
          }
          if (this.className.indexOf("q-row-sub-count") >= 0 || this.className.indexOf("q-row-sub-style") >= 0 || $(this).hasClass("q-fill-custom-check")) {
            refreshAddRows();
            return;
          }
          if ($(this).hasClass("q-row-lines") && $item.find(".q-row-essay-page-col").length) {
            refreshAddRows();
            return;
          }
          $item.find(".q-gen-item-head").html(genItemHeadHtml(item));
          return;
        }
        if (this.id === "add-from" || this.id === "add-to") refreshAddRows();
        if (this.id === "add-lines" && $("#add-essay-page-cols").length) {
          var addCols = [];
          $("#q-gen-batch .add-essay-page-col").each(function () { addCols.push(clampNum($(this).val(), 8, 40, 17)); });
          $("#add-essay-page-cols").replaceWith(essayPageColsHtml({ lineCount: clampNum($("#add-lines").val(), 1, 120, 71), itemCols: addCols[0] || 17, essayPageCols: addCols }, "add-essay-page-col"));
        }
        if (this.id === "add-fill-custom") {
          var customOn = $(this).is(":checked");
          var batchBlanks = clampNum($("#add-blank-count").val(), 1, 20, 1);
          var batchScore = Number($("#add-score").val()) || 5;
          var batchParts = readFillParts($("#q-gen-batch"));
          if (customOn) {
            batchParts = (batchParts.length ? batchParts : [{ prefix: "", blanks: Math.min(batchBlanks, 8), joiner: "", extraLines: 0 }]).map(function (part) {
              return fillParts({ fillParts: [{ prefix: part.prefix, blanks: part.blanks, joiner: part.joiner, extraLines: part.extraLines, gridCount: part.gridCount, blankStyle: part.blankStyle, prefixMode: part.prefixMode }] }, batchScore)[0];
            });
          }
          var batchPer = customOn ? batchScore : ((batchParts[0] && batchParts[0].scores && batchParts[0].scores[0]) || batchScore);
          $("#q-gen-batch").html(fillBlankEditorHtml({
            blankCount: customOn ? Math.max(1, fillPartBlankTotal(batchParts)) : batchBlanks,
            score: customOn ? fillPartScoreTotal(batchParts) : batchPer,
            layout: $("#add-layout").val() || "每行两题",
            blankRows: clampNum($("#add-blank-rows").val(), 1, 24, 1),
            blanksPerRow: clampNum($("#add-blanks-per-row").val(), 1, 8, 1),
            fillCustom: customOn,
            fillParts: batchParts
          }, {
            blankCountId: "add-blank-count",
            scoreId: "add-score",
            layoutId: "add-layout",
            rowsId: "add-blank-rows",
            perRowId: "add-blanks-per-row",
            customId: "add-fill-custom",
            apply: true
          }));
          return;
        }
        if ($(this).hasClass("q-fill-part-blanks")) syncFillPartScores($(this).closest(".q-fill-part"));
        else if ($(this).closest(".q-fill-part").length) syncFillPartPreview($(this).closest(".q-fill-part"));
        if ($(this).hasClass("q-fill-part-blanks") || $(this).hasClass("q-fill-part-score")) syncFillCustomTotal($("#q-gen-batch"));
        if (this.id === "add-independent") {
          $("#add-independent-gap-wrap").toggle($(this).is(":checked"));
          return;
        }
        if (this.id === "add-choice-align") {
          $("#add-choice-left-gap-wrap").toggle($(this).val() === "左对齐");
          return;
        }
        if (this.id === "add-blank-count" || this.id === "add-blank-rows") syncBlankLayout(true);
        if (this.id === "add-blanks-per-row") syncBlankLayout(false);
        if (this.id === "add-sub-count" || this.id === "add-sub-style") syncAnswerBatch();
      });
      $("#q-gen-form").on("click", "#btn-apply-all", function () {
        if (!qGenDraft.length) return toast("请先填写起止题号", "error");
        applyHeaderToDraft();
        refreshAddRows();
        toast("已应用到全部小题");
      });
      function bindFillPartButtons($root) {
        $root.on("click", ".q-fill-part-add", function (e) {
          e.preventDefault();
          var $parts = $(this).closest(".q-fill-parts");
          $parts.find(".q-fill-part-add").before(fillPartRowHtml({ prefix: "", blanks: 1, scores: [5], joiner: "", extraLines: 0 }));
          var $item = $(this).closest(".q-gen-item");
          syncFillCustomTotal($item.length ? $item : $(this).closest(".q-fill-block"));
          if ($item.find(".q-gen-item-head").length) {
            var added = readGenItem($item);
            qGenDraft = qGenDraft.map(function (row) { return row.no === added.no ? added : row; });
            $item.find(".q-gen-item-head").html(genItemHeadHtml(added));
          }
        });
        $root.on("click", ".q-fill-part-del", function (e) {
          e.preventDefault();
          var $parts = $(this).closest(".q-fill-parts");
          if ($parts.find(".q-fill-part").length <= 1) return;
          var $item = $(this).closest(".q-gen-item");
          $(this).closest(".q-fill-part").remove();
          syncFillCustomTotal($item.length ? $item : $parts.closest(".q-fill-block"));
          if ($item.find(".q-gen-item-head").length) {
            var removed = readGenItem($item);
            qGenDraft = qGenDraft.map(function (row) { return row.no === removed.no ? removed : row; });
            $item.find(".q-gen-item-head").html(genItemHeadHtml(removed));
          }
        });
      }
      bindFillPartButtons($("#q-gen-form"));
      bindFillPartButtons($("#q-edit-form"));
      $("#q-gen-rows").on("click", ".q-gen-del", function (e) {
        e.preventDefault();
        e.stopPropagation();
        var no = Number($(this).data("no"));
        qGenRemoved[no] = true;
        delete qGenClosed[no];
        qGenDraft = qGenDraft.filter(function (item) { return item.no !== no; });
        refreshAddRows();
      });
      $("#q-gen-rows").on("click", ".q-gen-item-head", function () {
        var no = Number($(this).closest(".q-gen-item").data("no"));
        if (qGenClosed[no]) delete qGenClosed[no];
        else qGenClosed[no] = true;
        refreshAddRows();
      });
      var savingSecTitle = false;
      function saveSecTitle($input) {
        if (savingSecTitle || !$input.length || !$input.closest("body").length) return;
        savingSecTitle = true;
        var nos = String($input.closest(".asheet-sec-title").attr("data-nos") || "").split(",");
        var next = $.trim($input.val() || "");
        var changed = false;
        nos.forEach(function (no) {
          var $row = findQuestionRow(Number(no));
          if ($row.length && String($row.find(".q-section").val() || "") !== next) {
            $row.find(".q-section").val(next);
            changed = true;
          }
        });
        liveSheet();
        if (changed) commitSheetUndo();
        savingSecTitle = false;
      }
      $("#sheet-live").on("click", ".sec-title-text", function (e) {
        if (sheetDrag.on) return;
        e.preventDefault();
        var $title = $(this).closest(".asheet-sec-title");
        if ($title.find(".sec-title-input").length) return;
        $(this).replaceWith('<input class="sec-title-input" value="' + escAttr($(this).text()) + '">');
        $title.addClass("is-editing");
        $title.find(".sec-title-input").focus().select();
      });
      $("#sheet-live").on("mousedown", ".sec-title-eye", function (e) {
        e.preventDefault();
        e.stopPropagation();
      });
      $("#sheet-live").on("click", ".sec-title-eye", function (e) {
        e.preventDefault();
        e.stopPropagation();
        var $eye = $(this);
        var $title = $eye.closest(".asheet-sec-title");
        var nos = String($title.attr("data-nos") || "").split(",");
        var $input = $title.find(".sec-title-input");
        if ($input.length) {
          var next = $.trim($input.val() || "");
          nos.forEach(function (no) {
            var $row = findQuestionRow(Number(no));
            if ($row.length) $row.find(".q-section").val(next);
          });
        }
        var hide = !$eye.hasClass("is-off");
        nos.forEach(function (no) {
          var $row = findQuestionRow(Number(no));
          if ($row.length) $row.find(".q-hide-section-title").val(hide ? "1" : "0");
        });
        liveSheet();
        commitSheetUndo();
      });
      $("#sheet-live").on("keydown", ".sec-title-input", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          saveSecTitle($(this));
        } else if (e.key === "Escape") {
          e.preventDefault();
          liveSheet();
        }
      });
      $("#sheet-live").on("blur", ".sec-title-input", function () {
        saveSecTitle($(this));
      });
      $("#btn-add-new-question").on("click", function () {
        $("#btn-sheet-plus").trigger("click");
        if (!$("#btn-sheet-plus").length) {
          var next = 1;
          $("#q-table tbody tr").each(function () {
            next = Math.max(next, Number($(this).find(".q-no").val()) + 1);
          });
          $("#add-from, #add-to").val(next);
          fillAddKinds();
          $("#m-q-gen").modal("show");
        }
      });
      $("#sheet-live").on("click", "#btn-sheet-plus", function () {
        var next = 1;
        $("#q-table tbody tr").each(function () {
          next = Math.max(next, Number($(this).find(".q-no").val()) + 1);
        });
        $("#add-from, #add-to").val(next);
        fillAddKinds();
        $("#m-q-gen").modal("show");
      });
      $("#sheet-live").on("click", ".btn-q-page", function (e) {
        e.preventDefault();
        e.stopPropagation();
        liveSheet();
        var no = Number($(this).data("no"));
        var subAttr = $(this).attr("data-sub");
        var subIndex = subAttr == null || subAttr === "" ? null : Number(subAttr);
        var questions = sheet.questions || [];
        var idx = -1;
        questions.forEach(function (q, i) { if (Number(q.no) === no) idx = i; });
        if (idx < 0) return;
        var $row = findQuestionRow(no);
        var on = false;
        if (subIndex != null && subIndex > 0) {
          var subs = answerSubs(questions[idx]);
          if (!subs[subIndex]) return;
          on = !!subs[subIndex].pageBreak;
          subs[subIndex].pageBreak = !on;
          $row.find(".q-subs").val(JSON.stringify(subs));
        } else {
          if (idx <= 0) return toast("第一题已在本页开头", "error");
          on = $row.find(".q-page-break").val() === "1";
          $row.find(".q-page-break").val(on ? "0" : "1");
        }
        liveSheet();
        if (!on) {
          var pages = sheetQuestionPages(sheet.questions || [], sheet);
          var pageIndex = 0;
          pages.forEach(function (items, p) {
            if (items.some(function (q) {
              if (Number(q.no) !== no) return false;
              if (subIndex == null || subIndex <= 0) return true;
              var from = q.pageFrom || 0;
              var to = q.pageTo != null ? q.pageTo : 999;
              return subIndex >= from && subIndex < to;
            })) pageIndex = p;
          });
          var view = sheetViewState(id, pages.length);
          var shown = sheetViewCount(view.mode);
          var maxStart = Math.max(0, Math.floor((pages.length - 1) / shown) * shown);
          view.start = Math.max(0, Math.min(Math.floor(pageIndex / shown) * shown, maxStart));
          liveSheet();
        }
        commitSheetUndo();
        toast(on ? "已取消换页" : "已换到新页");
      });
      $("#sheet-live").on("click", ".btn-q-del", function (e) {
        e.preventDefault();
        var no = Number($(this).data("no"));
        $("#q-table tbody tr").each(function () {
          if (Number($(this).find(".q-no").val()) === no) $(this).remove();
        });
        liveSheet();
        commitSheetUndo();
      });
      function findQuestionRow(no) {
        return $("#q-table tbody tr").filter(function () { return Number($(this).find(".q-no").val()) === no; });
      }
      function questionEditHtml(q) {
        var kind = q.qType || "";
        var html = "";
        if (q.type === "客观题" && kind === "选择题") {
          html = '<select id="edit-choice-mode" class="form-control input-sm"><option' + (q.choiceMode !== "多选" ? " selected" : "") + '>单选</option><option' + (q.choiceMode === "多选" ? " selected" : "") + '>多选</option></select>' +
            '<label>每题</label><input id="edit-score" class="form-control input-sm q-gen-no" value="' + (q.score || 3) + '"><span>分</span>' +
            '<label>每题</label><input id="edit-opt-count" class="form-control input-sm q-gen-no" value="' + (q.optionCount || 4) + '"><span>个选项，选项类型</span>' +
            '<select id="edit-opt-style" class="form-control input-sm"><option' + (q.optionStyle !== "小写字母" ? " selected" : "") + '>大写字母</option><option' + (q.optionStyle === "小写字母" ? " selected" : "") + '>小写字母</option></select>' +
            '<label>每行</label><input id="edit-choice-cols" class="form-control input-sm q-gen-no" value="' + choiceItemCols(q) + '"><span>题</span>';
        } else if (kind === "判断题") {
          html = '<label>每题</label><input id="edit-score" class="form-control input-sm q-gen-no" value="' + (q.score || 3) + '"><span>分</span>' +
            '<label>选项类型</label><select id="edit-opt-style" class="form-control input-sm"><option' + (q.optionStyle !== "对错" && q.optionStyle !== "TF" && q.optionStyle !== "AB" ? " selected" : "") + ' value="√×">√ ×</option><option' + (q.optionStyle === "对错" ? " selected" : "") + '>对错</option><option' + (q.optionStyle === "TF" ? " selected" : "") + ' value="TF">T F</option><option' + (q.optionStyle === "AB" ? " selected" : "") + ' value="AB">A B</option></select>';
        } else if (kind === "填空题") {
          var blanks = clampNum(q.blankCount, 1, 20, 1);
          var per = blanks ? (Number(q.score) || 0) / blanks : (Number(q.score) || 5);
          html = fillBlankEditorHtml({
            blankCount: blanks,
            score: q.fillCustom ? (Number(q.score) || 0) : per,
            layout: q.layout || "每行一题",
            blankRows: q.blankRows || 1,
            blanksPerRow: q.blanksPerRow || 1,
            fillCustom: !!q.fillCustom,
            fillParts: fillParts(q, per)
          }, {
            blankCountId: "edit-blank-count",
            scoreId: "edit-score",
            layoutId: "edit-layout",
            rowsId: "edit-blank-rows",
            perRowId: "edit-blanks-per-row",
            customId: "edit-fill-custom"
          });
        } else if (kind === "解答题") {
          var editSubs = answerSubs(q);
          html = '<div class="q-fill-block q-answer-block"><div class="q-fill-row">' +
            (editSubs.length ? "" : '<label>每题</label><input id="edit-score" class="form-control input-sm q-gen-no" value="' + (q.score || 10) + '"><span>分</span>') +
            '<label>小题数量</label><input id="edit-sub-count" class="form-control input-sm q-gen-no" value="' + clampNum(q.subCount, 0, 12, 0) + '">' +
            '<label>编号样式</label><select id="edit-sub-style" class="form-control input-sm"><option' + (subStyleName(q.subStyle) !== "(1)" ? " selected" : "") + '>1.</option><option' + (subStyleName(q.subStyle) === "(1)" ? " selected" : "") + '>(1)</option></select>' +
            (editSubs.length ? "" : '<label>每题</label><input id="edit-lines" class="form-control input-sm q-gen-no" value="' + (q.lineCount || 6) + '"><span>行</span>') +
            '<label class="side-check"><input type="checkbox" id="edit-show-lines"' + (q.showLines === false ? "" : " checked") + "> 生成横线</label>" +
            parentNoStyleSelect(parentNoStyleName(q, answerLineStyle(sheet.answerLineStyle) === "紧凑"), "", "edit-parent-no-style") + "</div>" +
            answerSubLinesHtml(q, "q-edit-sub-lines") + "</div>";
          $("#q-edit-form").attr("data-sub-style", subStyleName(q.subStyle) === "(1)" ? "(1)" : "1.");
        } else {
          html = '<label>每题</label><input id="edit-score" class="form-control input-sm q-gen-no" value="' + (q.score || 10) + '"><span>分</span>' +
            (String(kind).indexOf("作文") >= 0 ? (isChineseEssay(sheet, q) ? essayPageColsHtml(q, "edit-essay-page-col") : "") : '<label>布局</label><select id="edit-layout" class="form-control input-sm"><option' + (q.layout !== "每行两题" && q.layout !== "每行三题" ? " selected" : "") + '>每行一题</option><option' + (q.layout === "每行两题" ? " selected" : "") + '>每行两题</option><option' + (q.layout === "每行三题" ? " selected" : "") + '>每行三题</option></select>') +
            '<label>行数</label><input id="edit-lines" class="form-control input-sm q-gen-no" value="' + (isChineseEssay(sheet, q) ? chineseEssayRows(q) : (q.lineCount || 6)) + '">' +
            '<label class="side-check"><input type="checkbox" id="edit-show-lines"' + (q.showLines === false ? "" : " checked") + "> 生成横线</label>";
        }
        return html;
      }
      function openQuestionSettingsByNo(no) {
        no = Number(no);
        liveSheet();
        var q = (sheet.questions || []).filter(function (item) { return Number(item.no) === no; })[0];
        if (!q) return false;
        $("#q-edit-title").html('第<input id="edit-q-no" class="form-control input-sm edit-q-no" value="' + no + '">题设置');
        var sectionHidden = sectionTitleHiddenForNo(sheet, no);
        $("#q-edit-form").attr("data-no", no).attr("data-hide-title", sectionHidden ? "1" : "0").html(questionEditHtml(q));
        restoreHideTitleCheck($("#q-edit-form"));
        $("#m-q-edit .modal-header #edit-hide-title").prop("checked", sectionHidden);
        $("#m-q-edit .modal-header #edit-hide-question").prop("checked", !!q.hideQuestion);
        $("#m-q-edit").modal("show");
        return true;
      }
      $("#sheet-live").on("click", ".btn-q-edit", function (e) {
        e.preventDefault();
        e.stopPropagation();
        liveSheet();
        var no = Number($(this).data("no"));
        var q = (sheet.questions || []).filter(function (item) { return Number(item.no) === no; })[0];
        if (!q) return;
        $("#q-edit-title").html('第<input id="edit-q-no" class="form-control input-sm edit-q-no" value="' + no + '">题设置');
        var sectionHidden = sectionTitleHiddenForNo(sheet, no);
        $("#q-edit-form").attr("data-no", no).attr("data-hide-title", sectionHidden ? "1" : "0").html(questionEditHtml(q));
        restoreHideTitleCheck($("#q-edit-form"));
        $("#m-q-edit .modal-header #edit-hide-title").prop("checked", sectionHidden);
        $("#m-q-edit .modal-header #edit-hide-question").prop("checked", !!q.hideQuestion);
        $("#m-q-edit").modal("show");
      });
      $("#m-q-edit").on("change", "#edit-hide-title", function () {
        $("#q-edit-form").attr("data-hide-title", $(this).is(":checked") ? "1" : "0");
      });
      $("#q-edit-form").on("change input", "input,select", function () {
        if (this.id === "edit-hide-title") {
          $("#q-edit-form").attr("data-hide-title", $(this).is(":checked") ? "1" : "0");
        }
        if (this.id === "edit-lines" && $("#edit-essay-page-cols").length) {
          var editCols = [];
          $("#q-edit-form .edit-essay-page-col").each(function () { editCols.push(clampNum($(this).val(), 8, 40, 17)); });
          $("#edit-essay-page-cols").replaceWith(essayPageColsHtml({ lineCount: clampNum($("#edit-lines").val(), 1, 120, 71), itemCols: editCols[0] || 17, essayPageCols: editCols }, "edit-essay-page-col"));
        }
        if (this.id === "edit-fill-custom") {
          var customOn = $("#edit-fill-custom").is(":checked");
          var blanksNow = clampNum($("#edit-blank-count").val(), 1, 20, 1);
          var editParts = readFillParts($("#q-edit-form"));
          var editScore = Number($("#edit-score").val()) || 5;
          if (customOn) {
            editParts = (editParts.length ? editParts : [{ prefix: "", blanks: Math.min(blanksNow, 8), joiner: "", extraLines: 0 }]).map(function (part) {
              return fillParts({ fillParts: [{ prefix: part.prefix, blanks: part.blanks, joiner: part.joiner, extraLines: part.extraLines, gridCount: part.gridCount, blankStyle: part.blankStyle, prefixMode: part.prefixMode }] }, editScore)[0];
            });
          }
          var editPer = customOn ? editScore : ((editParts[0] && editParts[0].scores && editParts[0].scores[0]) || editScore);
          var hideBeforeFill = $("#edit-hide-title").length ? $("#edit-hide-title").is(":checked") : $("#q-edit-form").attr("data-hide-title") === "1";
          $("#q-edit-form").attr("data-hide-title", hideBeforeFill ? "1" : "0");
          $("#q-edit-form").html(questionEditHtml({
            qType: "填空题",
            blankCount: customOn ? Math.max(1, fillPartBlankTotal(editParts)) : blanksNow,
            score: customOn ? fillPartScoreTotal(editParts) : editPer * blanksNow,
            layout: $("#edit-layout").val() || "每行一题",
            blankRows: clampNum($("#edit-blank-rows").val(), 1, 24, 1),
            blanksPerRow: clampNum($("#edit-blanks-per-row").val(), 1, 8, 1),
            fillCustom: customOn,
            fillParts: editParts
          }));
          restoreHideTitleCheck($("#q-edit-form"));
          return;
        }
        if ($(this).hasClass("q-fill-part-blanks")) syncFillPartScores($(this).closest(".q-fill-part"));
        else if ($(this).closest(".q-fill-part").length) syncFillPartPreview($(this).closest(".q-fill-part"));
        if ($(this).hasClass("q-fill-part-blanks") || $(this).hasClass("q-fill-part-score")) syncFillCustomTotal($("#q-edit-form"));
        if (this.id === "edit-sub-count" || this.id === "edit-sub-style") {
          var no = Number($("#q-edit-form").attr("data-no"));
          var $row = findQuestionRow(no);
          var q = {
            score: Number($("#edit-score").val()) || Number($row.find(".q-score").val()) || 10,
            lineCount: Number($("#edit-lines").val()) || Number($row.find(".q-lines").val()) || 6,
            showLines: $("#edit-show-lines").is(":checked"),
            parentNoStyle: parentNoStyleName({ parentNoStyle: $("#edit-parent-no-style").val() }, false),
            hideParentNo: $("#edit-parent-no-style").val() === "隐藏",
            subCount: clampNum($("#edit-sub-count").val(), 0, 12, 0),
            subStyle: subStyleName($("#edit-sub-style").val()) === "(1)" ? "(1)." : "1.",
            subs: readAnswerSubs($("#q-edit-form"), "q-edit-sub-lines"),
            qType: "解答题"
          };
          var prevStyle = $("#q-edit-form").attr("data-sub-style") || q.subStyle;
          if (this.id === "edit-sub-style" && prevStyle !== q.subStyle) q.subs = restyleSubNos(q.subs, prevStyle, q.subStyle);
          var hideBeforeSub = $("#edit-hide-title").length ? $("#edit-hide-title").is(":checked") : $("#q-edit-form").attr("data-hide-title") === "1";
          $("#q-edit-form").attr("data-hide-title", hideBeforeSub ? "1" : "0");
          $("#q-edit-form").html(questionEditHtml(q));
          restoreHideTitleCheck($("#q-edit-form"));
          return;
        }
        if (!$("#edit-blank-count").length) return;
        var blanks = clampNum($("#edit-blank-count").val(), 1, 20, 1);
        var rows = clampNum($("#edit-blank-rows").val(), 1, 24, 1);
        if (this.id === "edit-blank-count" || this.id === "edit-blank-rows") {
          $("#edit-blank-count").val(blanks);
          $("#edit-blank-rows").val(rows);
          $("#edit-blanks-per-row").val(rows <= blanks ? Math.ceil(blanks / rows) : 1);
        } else if (this.id === "edit-blanks-per-row") {
          var perRow = clampNum($("#edit-blanks-per-row").val(), 1, 8, 1);
          $("#edit-blanks-per-row").val(perRow);
          $("#edit-blank-rows").val(Math.ceil(blanks / perRow));
        }
      });
      $("#btn-q-edit-save").on("click", function () {
        var no = Number($("#q-edit-form").attr("data-no"));
        var $row = findQuestionRow(no);
        if (!$row.length) return;
        var sectionGroup = sectionGroupForNo(sheet, no);
        var sectionNos = sectionGroup ? sectionNoList(sectionGroup.items).map(Number) : [no];
        var $sectionRows = $("#q-table tbody tr").filter(function () {
          return sectionNos.indexOf(Number($(this).find(".q-no").val())) >= 0;
        });
        if (!$sectionRows.length) $sectionRows = $row;
        var nextNo = Number($("#edit-q-no").val());
        if (!nextNo || nextNo < 1 || Math.floor(nextNo) !== nextNo) return toast("请填写正确的题号", "error");
        var noUsed = false;
        $("#q-table tbody tr").each(function () {
          if (this !== $row[0] && Number($(this).find(".q-no").val()) === nextNo) noUsed = true;
        });
        if (noUsed) return toast("第" + nextNo + "题已存在", "error");
        $row.find(".q-no").val(nextNo);
        var kind = $row.find(".q-qtype-raw").val();
        if ($("#edit-hide-title").length) {
          var hideTitle = $("#edit-hide-title").is(":checked") ? "1" : "0";
          $sectionRows.find(".q-hide-section-title").val(hideTitle);
        }
        if ($("#edit-hide-question").length) {
          $row.find(".q-hide-question").val($("#edit-hide-question").is(":checked") ? "1" : "0");
        }
        if ($("#edit-choice-mode").length) $row.find(".q-choice-mode").val($("#edit-choice-mode").val() || "单选");
        if ($("#edit-opt-count").length) $row.find(".q-opt-count").val(clampNum($("#edit-opt-count").val(), 2, 8, 4));
        if ($("#edit-opt-style").length) $row.find(".q-opt-style").val($("#edit-opt-style").val() || (kind === "判断题" ? "√×" : "大写字母"));
        if ($("#edit-choice-cols").length) {
          var choiceCols = clampNum($("#edit-choice-cols").val(), 1, 5, 2);
          $row.find(".q-item-cols").val(choiceCols);
          $row.find(".q-layout").val(choiceLayoutName(choiceCols));
        }
        if (kind === "解答题" || String(kind).indexOf("作文") >= 0) {
          $row.find(".q-layout").val("每行一题");
          if ($("#edit-essay-page-cols").length) {
            var editPageCols = readEssayPageCols($("#q-edit-form"), "edit-essay-page-col", { lineCount: clampNum($("#edit-lines").val(), 1, 120, 71), itemCols: 17, essayPageCols: parseEssayPageCols($row.find(".q-essay-page-cols").val()) });
            $row.find(".q-item-cols").val(editPageCols[0] || 17);
            $row.find(".q-essay-page-cols").val(JSON.stringify(editPageCols));
          }
        } else if ($("#edit-layout").length) {
          var layout = $("#edit-layout").val() || "每行一题";
          $row.find(".q-layout").val(layout);
          $row.find(".q-item-cols").val(layout === "每行五题" ? 5 : (layout === "每行四题" ? 4 : (layout === "每行三题" ? 3 : (layout === "每行两题" ? 2 : 1))));
        }
        if ($("#edit-lines").length) $row.find(".q-lines").val(clampNum($("#edit-lines").val(), 1, isChineseEssay(sheet, { qType: kind }) ? 120 : 30, 6));
        if ($("#edit-show-lines").length) $row.find(".q-show-lines").val($("#edit-show-lines").is(":checked") ? "1" : "0");
        if ($("#edit-parent-no-style").length) {
          var parentStyle = parentNoStyleName({ parentNoStyle: $("#edit-parent-no-style").val() }, false);
          $row.find(".q-parent-no-style").val(parentStyle);
          $row.find(".q-hide-parent-no").val(parentStyle === "隐藏" ? "1" : "0");
        }
        if ($("#edit-sub-count").length) {
          var prevSubs = parseAnswerSubs($row.find(".q-subs").val());
          var subs = readAnswerSubs($("#q-edit-form"), "q-edit-sub-lines").map(function (sub, i) {
            var next = Object.assign({}, sub);
            if (prevSubs[i] && prevSubs[i].pageBreak) next.pageBreak = true;
            return next;
          });
          $row.find(".q-sub-count").val(clampNum($("#edit-sub-count").val(), 0, 12, 0));
          $row.find(".q-sub-style").val(subStyleName($("#edit-sub-style").val()) === "(1)" ? "(1)." : "1.");
          $row.find(".q-subs").val(JSON.stringify(subs));
          if (subs.length) $row.find(".q-score").val(answerSubScoreTotal(answerSubs({ subCount: subs.length, subs: subs })));
        }
        if ($("#edit-blank-count").length) {
          var fillCustom = $("#edit-fill-custom").is(":checked");
          var parts = fillCustom ? readFillParts($("#q-edit-form")) : [];
          var blanks = fillCustom ? Math.max(1, fillPartBlankTotal(parts)) : clampNum($("#edit-blank-count").val(), 1, 20, 1);
          var per = Number($("#edit-score").val()) || 5;
          $row.find(".q-blank-count").val(blanks);
          $row.find(".q-blank-rows").val(clampNum($("#edit-blank-rows").val(), 1, 24, 1));
          $row.find(".q-blanks-per-row").val(clampNum($("#edit-blanks-per-row").val(), 1, 8, 1));
          $row.find(".q-lines-per-blank").val(1);
          $row.find(".q-fill-custom").val(fillCustom ? "1" : "0");
          $row.find(".q-fill-parts").val(JSON.stringify(parts));
          $row.find(".q-score").val(fillCustom ? fillPartScoreTotal(parts) : blanks * per);
        } else if ($("#edit-score").length) {
          $row.find(".q-score").val(Number($("#edit-score").val()) || 0);
        }
        $row.find(".q-qtype").val(questionKindLabel({ qType: kind, choiceMode: $row.find(".q-choice-mode").val(), type: $row.find(".q-type").val() }));
        liveSheet();
        commitSheetUndo();
        $("#m-q-edit").modal("hide");
        toast("已更新第" + nextNo + "题");
      });
      $("#btn-add-confirm-foot").on("click", function () {
        var major = $("#add-major").val();
        var kind = $("#add-kind").val();
        var from = Number($("#add-from").val());
        var to = Number($("#add-to").val());
        if (!from || !to || to < from) return toast("请填写正确的起止题号", "error");
        var used = {};
        $("#q-table tbody tr").each(function () { used[Number($(this).find(".q-no").val())] = true; });
        var isBlank = kind === "填空题";
        $("#q-gen-rows .q-gen-item").each(function () {
          var item = readGenItem($(this));
          qGenDraft = qGenDraft.map(function (row) { return row.no === item.no ? item : row; });
        });
        syncGenDraft(false);
        if (!qGenDraft.length) return toast("请至少保留一道题目", "error");
        for (var check = 0; check < qGenDraft.length; check++) {
          if (used[qGenDraft[check].no]) return toast("第" + qGenDraft[check].no + "题已存在", "error");
        }
        var title = $.trim($("#add-title").val() || "");
        for (var n = 0; n < qGenDraft.length; n++) {
          var item = qGenDraft[n];
          var layout = kind === "解答题" || kind === "作文题" ? "每行一题" : (kind === "选择题" ? choiceLayoutName(item.itemCols) : (item.layout || (isBlank ? "每行两题" : "每行一题")));
          var itemCols = kind === "选择题" ? choiceItemCols(item) : (layout === "每行五题" ? 5 : (layout === "每行四题" ? 4 : (layout === "每行三题" ? 3 : (layout === "每行两题" || layout === "每行两空" ? 2 : 1))));
          var q = {
            no: item.no,
            type: major,
            qType: kind,
            choiceMode: major === "客观题" && kind === "选择题" ? (item.choiceMode || "单选") : "",
            score: isBlank ? (item.fillCustom ? fillPartScoreTotal(fillParts(item)) : item.blankCount * item.score) : (kind === "解答题" && answerSubs(item).length ? answerSubScoreTotal(answerSubs(item)) : item.score),
            answer: "",
            optionCount: kind === "判断题" ? 2 : (item.optionCount || 4),
            optionStyle: item.optionStyle || (kind === "判断题" ? "√×" : "大写字母"),
            choiceDirection: kind === "选择题" ? choiceDirectionName(item.choiceDirection) : "",
            choiceAlign: kind === "选择题" ? choiceAlignName(item.choiceAlign) : "",
            choiceLeftGap: kind === "选择题" ? choiceLeftGapValue(item.choiceLeftGap) : null,
            independent: !!item.independent && n === 0,
            independentGap: item.independent && n === 0 ? independentGapPx(item.independentGap) : 0,
            sectionTitle: title,
            hideSectionTitle: $("#add-hide-title").is(":checked"),
            layout: layout,
            lineCount: item.lineCount || 6,
            showLines: item.showLines !== false,
            hideParentNo: kind === "解答题" && item.parentNoStyle === "隐藏",
            parentNoStyle: kind === "解答题" ? parentNoStyleName(item, false) : "",
            subCount: kind === "解答题" ? clampNum(item.subCount, 0, 12, 0) : 0,
            subStyle: subStyleName(item.subStyle) === "(1)" ? "(1)" : "1.",
            subs: kind === "解答题" ? answerSubs(item) : [],
            blankCount: isBlank ? item.blankCount : 0,
            blankRows: isBlank ? item.blankRows : 0,
            blanksPerRow: isBlank ? item.blanksPerRow : 0,
            linesPerBlank: isBlank ? item.linesPerBlank : 0,
            fillCustom: isBlank && !!item.fillCustom,
            fillParts: isBlank && item.fillCustom ? fillParts(item) : [],
            itemCols: kind === "作文题" && sheet.subjectName === "语文" ? (chineseEssayPageColsList(item)[0] || 17) : (isBlank || kind === "选择题" ? itemCols : 0),
            essayPageCols: kind === "作文题" && sheet.subjectName === "语文" ? chineseEssayPageColsList(item) : [],
            pageBreak: false
          };
          sheet.questions = sheet.questions || [];
          sheet.questions.push(q);
          appendQuestionRow(q);
        }
        sheet.designerMode = true;
        liveSheet();
        commitSheetUndo();
        $("#add-from, #add-to").val(to + 1);
        $("#m-q-gen").modal("hide");
        toast("已生成第" + qGenDraft.map(function (item) { return item.no; }).join("、") + "题");
      });
      $("#btn-preview-sheet").on("click", function () {
        liveSheet();
        toast("已刷新预览");
      });

      function designerPayload(asDraft) {
        liveSheet();
        var questions = (sheet.questions || []).map(function (q, i) {
          var copy = JSON.parse(JSON.stringify(q));
          if (!copy.id || !/^q[\w-]{1,70}$/.test(copy.id)) copy.id = "q_" + Date.now() + "_" + i;
          if (!(Number(copy.score) > 0)) copy.score = 1;
          if (copy.type === "客观题") {
            var opts = String(copy.options || "");
            if (copy.qType === "判断题" || !/^A(,[B-H]){1,7}$/.test(opts)) {
              var count = copy.qType === "判断题" ? 2 : Math.max(2, Math.min(8, Number(copy.optionCount) || 4));
              copy.options = "ABCDEFGH".slice(0, count).split("").join(",");
            }
          }
          return copy;
        });
        var body = {
          questions: questions,
          name: sheet.name,
          paperSize: sheetPaperName(sheet.paperSize),
          layout: sheetCardLayout(sheet.layout),
          examNoMode: sheet.examNoMode,
          examNoDigits: sheet.examNoDigits,
          redCard: sheet.redCard,
          sheetColor: sheet.sheetColor,
          fillStyle: sheetFillStyle(sheet),
          headerStyle: sheetHeaderStyle(sheet),
          cornerMark: cornerMarkName(sheet.cornerMark),
          cornerMarkCount: cornerMarkCount(sheet),
          verticalObj: sheet.verticalObj,
          abPaper: sheet.abPaper,
          choiceGap: sheet.choiceGap,
          choiceOptionVGap: sheet.choiceOptionVGap,
          choiceItemGap: sheet.choiceItemGap,
          choiceItemVGap: sheet.choiceItemVGap,
          answerLineGap: sheet.answerLineGap,
          answerLineGapManual: !!sheet.answerLineGapManual,
          answerLineStyle: sheet.answerLineStyle,
          pageGap: clampNum(sheet.pageGap, 0, 200, 16),
          pageMarginAxis: sheet.pageMarginAxis === "垂直" ? "垂直" : "水平",
          pageMarginH: pageMarginSaved(sheet, "水平"),
          pageMarginV: pageMarginSaved(sheet, "垂直"),
          pageMargin: pageMarginSaved(sheet, sheet.pageMarginAxis === "垂直" ? "垂直" : "水平"),
          pageFill: sheetPageFill(sheet.pageFill),
          sheetDone: sheetDoneOn(sheet.sheetDone),
          inserts: sheetInserts(sheet),
          freeOffsets: sheetFreeOffsets(sheet),
          sheetTitle: sheet.sheetTitle || "",
          designerMode: !!sheet.designerMode,
          revision: sheet.revision || 0,
          draftVersion: sheet.draftVersion || 0
        };
        if (sheet.designerMode) {
          body.background = null;
          body.proof = null;
          body.autoFill = false;
          body.fillId = null;
        }
        if (asDraft) body.saveDraft = true;
        return body;
      }
      function saveDesigner(asDraft) {
        if (!asDraft && !guardExportOrSaveLayout()) return;

        var payload = designerPayload(asDraft);
        if (asDraft) designerPayloadSnapshot = JSON.parse(JSON.stringify(payload));
        return api("/api/sheets/" + id, { method: "PUT", body: payload }).then(function (r) {
          if (r.data && r.data.revision != null) sheet.revision = r.data.revision;
          if (r.data && r.data.draftVersion != null) sheet.draftVersion = r.data.draftVersion;
          if (sheet.designerMode) {
            sheet.background = null;
            sheet.proof = null;
          }
          if (asDraft && r.data && r.data.draftNo != null) {
            if (!(sheet.drafts || []).length && sheet.draft) sheet.drafts = [{ no: 1, savedAt: "", data: sheet.draft }];
            sheet.drafts = (sheet.drafts || []).filter(function (d) { return Number(d.no) !== Number(r.data.draftNo); });
            sheet.drafts.push({ no: Number(r.data.draftNo), savedAt: "", data: designerPayloadSnapshot });
            sheet.drafts.sort(function (a, b) { return Number(a.no) - Number(b.no); });
            chineseFinalKept.forEach(function (d) {
              if (!sheet.drafts.some(isChineseFinalDraft)) sheet.drafts.unshift(d);
            });
            renderDraftSelect(r.data.draftNo);
          }
          toast(asDraft ? (r.data && r.data.draftNo != null ? "已保存为草稿" + r.data.draftNo : "已保存草稿") : "答题卡已保存");
        });
      }
      var designerPayloadSnapshot = null;
      var chineseFinalKept = (Array.isArray(sheet.drafts) ? sheet.drafts : []).filter(function (d) { return d && d.data && String(d.label || "").trim() === "语文定稿"; });
      function isChineseFinalDraft(d) {
        return !!d && String(d.label || "").trim() === "语文定稿";
      }
      function draftKey(d) { return String(d && d.no); }
      function draftEntries() {
        var list = Array.isArray(sheet.drafts) ? sheet.drafts.filter(function (d) { return d && d.data; }) : [];
        if (!list.length && sheet.draft) list = [{ no: 1, data: sheet.draft }];
        // 「语文定稿」 always comes first; the others keep their numbered order.
        return list.slice().sort(function (a, b) {
          var af = isChineseFinalDraft(a) ? 0 : 1, bf = isChineseFinalDraft(b) ? 0 : 1;
          if (af !== bf) return af - bf;
          return (Number(a.no) || 0) - (Number(b.no) || 0);
        });
      }
      function draftTitle(d) {
        return (d && d.label && String(d.label).trim()) ? String(d.label).trim() : ("草稿" + Number(d && d.no));
      }
      function renderDraftSelect(selectedNo) {
        var $sel = $("#designer-draft-select");
        if (!$sel.length) return;
        var list = draftEntries();
        var html = '<option value="">' + (list.length ? "选择草稿" : "暂无草稿") + "</option>";
        list.forEach(function (d) {
          var title = draftTitle(d);
          html += '<option value="' + escAttr(draftKey(d)) + '"' + (selectedNo != null && selectedNo !== "" && String(selectedNo) === draftKey(d) ? " selected" : "") + ">" + escHtml(title) + "</option>";
        });
        $sel.html(html);
      }
      function restoreDraftScheme(no) {
        var entry = draftEntries().filter(function (d) { return draftKey(d) === String(no); })[0];
        if (!entry) return toast("没有找到草稿" + no, "error");
        var keep = {
          id: sheet.id, examId: sheet.examId, subjectId: sheet.subjectId, examName: sheet.examName, subjectName: sheet.subjectName,
          revision: sheet.revision || 0, draftVersion: sheet.draftVersion || 0, drafts: sheet.drafts, draft: sheet.draft, locked: sheet.locked
        };
        var data = JSON.parse(JSON.stringify(entry.data));
        var next = Object.assign({}, sheet, data, keep);
        // 底稿参数完整覆盖当前状态：草稿里没有的布局状态不能残留上一状态。
        ["layoutPlan", "layoutWarning", "styleTemplateKey", "freeOffsets", "_needsRebalance", "_honorLineGap", "answerLineGapManual"].forEach(function (k) {
          if (!Object.prototype.hasOwnProperty.call(data, k)) delete next[k];
        });
        // 恢复后以底稿自己的行距为准，之后的重新分页不得改写它。
        next._honorLineGap = true;
        next._needsRebalance = false;
        if (data.designerMode) {
          next.background = null;
          next.proof = null;
          next.proofPages = null;
        }
        try { commitSheetUndo(); } catch (e) {}
        renderSheetEdit(id, next, { restoredDraft: draftKey(entry) });
        toast("已恢复" + draftTitle(entry));
      }
      renderDraftSelect(bootArg && bootArg.restoredDraft);
      $("#designer-draft-select").on("change", function () {
        var no = $(this).val();
        if (!no) return;
        restoreDraftScheme(no);
      });
      $("#btn-draft-manage").on("click", function () {
        var sel = document.getElementById("designer-draft-select");
        if (!draftEntries().length) return toast("还没有保存的草稿");
        if (!sel) return;
        sel.focus();
        if (typeof sel.showPicker === "function") { try { sel.showPicker(); } catch (e) {} }
      });
      $("#btn-save-sheet").on("click", function () { saveDesigner(false); });
      $("#btn-draft-sheet").on("click", function () { saveDesigner(true); });
      $("#btn-preview-sheet").off("click").on("click", function () {
        if (!guardExportOrSaveLayout()) return;
        exportDesignerPdf(true);
      });
      function syncDesignerZoomLabel() {
        $("#designer-zoom-value").text((Number($("#designer-zoom").val()) || 100) + "%");
      }
      $("#designer-zoom").on("input", function () {
        designerZoomPercent = Number(this.value) || 100;
        syncDesignerZoomLabel();
        fitSheetSpread();
        applyDesignerProofZoom();
      });
      $("#designer-zoom-reset").on("click", function () {
        $("#designer-zoom").val(100);
        designerZoomPercent = 100;
        syncDesignerZoomLabel();
        fitSheetSpread();
        applyDesignerProofZoom();
      });
      syncDesignerZoomLabel();
  function buildDesignerQuestionsFromExam(list, sheet) {
    var subject = (sheet && sheet.subjectName) || "";
    return (list || []).map(function (src) {
      var title = String(src.sectionTitle || "").trim();
      var opts = String(src.options || "A,B,C,D");
      var optionParts = opts.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
      var optionCount = optionParts.length || 4;
      var subs = Array.isArray(src.subs) ? src.subs.map(function (sub, i) {
        return {
          no: (sub && sub.no) || ("(" + (i + 1) + ")"),
          lineCount: Math.max(1, Number(sub && sub.lineCount) || 2),
          score: Number(sub && sub.score) || 0,
          pageBreak: !!(sub && sub.pageBreak)
        };
      }) : [];
      var isChoice = src.type === "客观题" || /单选|多选|判断|选择/.test(src.qType || "");
      var isEssay = /作文|写作/.test(src.qType || "");
      var q;
      if (isChoice) {
        q = {
          id: src.id, no: src.no, type: "客观题", qType: "选择题",
          choiceMode: /多选/.test(src.qType || "") || optionCount > 4 ? "多选" : "单选",
          score: Number(src.score) || 3, answer: "", knowledge: "",
          options: optionParts.join(","), optionCount: optionCount,
          optionStyle: /判断/.test(src.qType || "") ? "√×" : "大写字母",
          sectionTitle: title, hideSectionTitle: !title,
          layout: "每行两题", lineCount: 6, showLines: true, itemCols: 2,
          subCount: 0, subs: [], pageBreak: false
        };
      } else if (isEssay) {
        q = {
          id: src.id, no: src.no, type: "主观题", qType: "作文题",
          score: Number(src.score) || 60, answer: "", knowledge: "", options: "",
          sectionTitle: title, hideSectionTitle: !title,
          layout: "每行一题", lineCount: 71, showLines: true,
          itemCols: subject === "语文" ? 17 : 0,
          essayPageCols: subject === "语文" ? [17, 16, 16] : [],
          subCount: 0, subs: [], pageBreak: false
        };
      } else if (subs.length) {
        var subTotal = subs.reduce(function (n, sub) { return n + (Number(sub.score) || 0); }, 0);
        q = {
          id: src.id, no: src.no, type: "主观题", qType: "解答题",
          score: subTotal || Number(src.score) || 5, answer: "", knowledge: "", options: "",
          sectionTitle: title, hideSectionTitle: !title,
          layout: "每行一题", lineCount: 6, showLines: true,
          hideParentNo: false, parentNoStyle: "并行",
          subCount: subs.length, subStyle: "(1)", subs: subs, pageBreak: false
        };
      } else if (/填空/.test(src.qType || "")) {
        q = {
          id: src.id, no: src.no, type: "主观题", qType: "填空题",
          score: Number(src.score) || 3, answer: "", knowledge: "", options: "",
          sectionTitle: title, hideSectionTitle: !title,
          layout: "每行两题", lineCount: 6, showLines: true, itemCols: 2,
          blankCount: 2, blankRows: 1, blanksPerRow: 2, linesPerBlank: 1,
          fillCustom: false, fillParts: [], subCount: 0, subs: [], pageBreak: false
        };
      } else {
        var score = Number(src.score) || 5;
        q = {
          id: src.id, no: src.no, type: "主观题", qType: "解答题",
          score: score, answer: "", knowledge: "", options: "",
          sectionTitle: title, hideSectionTitle: !title,
          layout: "每行一题",
          lineCount: Math.max(3, Math.min(12, Math.round(score / 1.5) || 6)),
          showLines: true, hideParentNo: false, parentNoStyle: "并行",
          subCount: 0, subStyle: "(1)", subs: [], pageBreak: false
        };
      }
      return q;
    });
  }

      function uploadDesignerFile(file, mode) {
        if (!file) return;
        if (!/\.(docx?|pdf)$/i.test(file.name)) return toast("请选择 Word 或 PDF 文件", "error");
        var word = /\.docx?$/i.test(file.name);
        fetch("/api/documents?mode=" + mode, { method: "POST", headers: { "Content-Type": word ? "application/octet-stream" : "application/pdf" }, body: file }).then(function (res) {
          return res.json();
        }).then(function (result) {
          if (!result.ok) throw new Error(result.message || "上传失败");
          var data = result.data;
          if (!word) {
            var pdfPages = data.pages || [];
            var rebuilt = reconstructDesignerFromPdf(pdfPages, pdfPages, sheet);
            if (!rebuilt) throw new Error("没有从 PDF 中识别出可编辑的答题卡内容");
            var pdfSummary = "已从 PDF 识别 " + rebuilt.questions.length + " 题，将用编辑器还原为可编辑的答题卡。";
            if (!confirm(pdfSummary + "\n使用此文件替换当前内容？")) return;
            var pdfBody = {
              revision: sheet.revision || 0,
              draftVersion: sheet.draftVersion || 0,
              name: sheet.name,
              sheetTitle: rebuilt.sheetTitle || "",
              questions: rebuilt.questions,
              inserts: rebuilt.inserts || [],
              background: null,
              proof: null,
              autoFill: false,
              fillId: null,
              source: mode === "source" ? data.id : null,
              designerMode: true,
              paperSize: rebuilt.paperSize || sheet.paperSize,
              layout: rebuilt.layout || sheet.layout
            };
            ["headerStyle", "examNoMode", "examNoDigits", "cornerMark", "cornerMarkCount", "landscape", "answerLineStyle", "redCard", "sheetColor", "fillStyle", "verticalObj", "pageFill", "pageGap", "pageMargin", "pageMarginAxis", "pageMarginH", "pageMarginV"].forEach(function (k) {
              if (rebuilt[k] !== undefined) pdfBody[k] = rebuilt[k];
            });
            return api("/api/sheets/" + id, { method: "PUT", body: pdfBody }).then(function () {
              location.reload();
            });
          }
          var plan = SheetStudio.importPlan(data, mode);
          // 导入试卷：按试卷题目用编辑器模板生成可编辑答题卡，不使用配套定稿。
          if (mode === "source") {
            var designed = buildDesignerQuestionsFromExam(plan.questions, sheet);
            var paperSummary = [
              designed.length ? ("已按试卷生成 " + designed.length + " 题，大题名称与小题号取自试卷，可用右侧继续调整。") : "没有可识别的题号，可对照原件手动建题。"
            ].concat(plan.warnings || []).filter(Boolean).join("\n");
            if (!confirm(paperSummary + "\n使用此文件替换当前草稿？保存后生效。")) return;
            var hasEssay = designed.some(function (q) { return /作文|写作/.test(q.qType || ""); });
            var objectives = designed.filter(function (q) { return q.type === "客观题"; }).length;
            var paperBody = {
              revision: sheet.revision || 0,
              draftVersion: sheet.draftVersion || 0,
              name: sheet.name,
              questions: designed,
              inserts: [],
              background: null,
              proof: null,
              source: data.id,
              designerMode: true,
              autoFill: false,
              fillId: null,
              paperSize: sheet.paperSize,
              layout: sheet.layout,
              landscape: !!sheet.landscape,
            answerLineGap: sheet.answerLineGap,
            pageFill: sheet.pageFill !== false,
            layoutWarning: sheet.layoutWarning || "",
            layoutPlan: sheet.layoutPlan || null
          };
            if (hasEssay && objectives >= 5) {
              paperBody.paperSize = "A3";
              paperBody.layout = "三栏";
              paperBody.landscape = true;
            }
            return api("/api/sheets/" + id, { method: "PUT", body: paperBody }).then(function () {
              location.reload();
            });
          }
          var summary = [data.proof ? "已匹配配套答题卡，将使用定稿 PDF 版式。" : "", plan.questions.length ? "共 " + plan.questions.length + " 题，请复核题型、分值和题区。" : "没有可识别的题号，可对照原件手动建题。"].concat(plan.warnings || []).filter(Boolean).join("\n");
          if (!confirm(summary + "\n使用此文件替换当前草稿？保存后生效。")) return;
          var card = mode === "card" || !!data.proof;
          var body = {
            revision: sheet.revision || 0,
            draftVersion: sheet.draftVersion || 0,
            name: sheet.name,
            questions: plan.questions,
            background: card ? data.id : null,
            proof: data.proof ? data.proof.id : null,
            source: card ? (data.source && data.source.id) || null : data.id,
            designerMode: false,
            autoFill: false,
            fillId: null,
            paperSize: sheet.paperSize,
            layout: sheet.layout
          };
          if (data.proof) {
            body.paperSize = "A3";
            body.layout = "三栏";
            body.landscape = true;
          }
          return api("/api/sheets/" + id, { method: "PUT", body: body }).then(function () {
            location.reload();
          });
        }).catch(function (e) { toast(e.message || "导入失败", "error"); });
      }
      function pickDesignerFile(mode) {
        var input = document.getElementById("designer-file");
        input.value = "";
        input.onchange = function () { uploadDesignerFile(input.files[0], mode); };
        input.click();
      }
      $("#btn-import-card").on("click", function () { pickDesignerFile("card"); });

      function copyInheritedCustomProperties(source, clone) {
        var names = {};
        var node = source;
        while (node && node.nodeType === 1) {
          if (node.style) {
            for (var i = 0; i < node.style.length; i++) {
              var prop = node.style[i];
              if (prop && prop.indexOf("--") === 0) names[prop] = true;
            }
          }
          node = node.parentElement;
        }
        ["--sheet-margin-h", "--sheet-page-gap", "--sheet-page-w", "--sheet-page-h", "--sheet-pad-top", "--sheet-pad-x", "--sheet-pad-bottom", "--answer-line-gap"].forEach(function (name) {
          names[name] = true;
        });
        var cs = window.getComputedStyle(source);
        Object.keys(names).forEach(function (name) {
          var value = cs.getPropertyValue(name);
          if (value && String(value).trim()) clone.style.setProperty(name, String(value).trim());
        });
      }

      function captureDesignerExportDocument(sheetObj) {
        var live = document.getElementById("sheet-live");
        if (!live) throw new Error("预览区不存在");
        var spec = applySheetPageMetrics(sheetObj);
        var mm = { A3: [420, 297], A4: [210, 297], B4: [257, 364], B5: [182, 257], "8K": [390, 270] };
        var paper = sheetPaperName(sheetObj.paperSize);
        var size = mm[paper] || mm.B4;
        var mmW = size[0];
        var mmH = size[1];
        var host = document.createElement("div");
        host.id = "sheet-export-capture";
        host.style.cssText = "position:fixed;left:-100000px;top:0;width:5000px;height:auto;opacity:0;pointer-events:none;z-index:-1;";
        document.body.appendChild(host);
        var prevLiveId = live.id;
        try {
          host.innerHTML = sheetExportHtml(sheetObj);
          var pagesEl = host.querySelector(".asheet-pages");
          if (pagesEl) {
            pagesEl.style.transform = "none";
            pagesEl.style.left = "0";
            pagesEl.style.position = "relative";
          }
          var spread = host.querySelector(".asheet-spread");
          if (spread) {
            spread.style.width = "auto";
            spread.style.height = "auto";
          }
          live.id = "sheet-live-paused";
          host.id = "sheet-live";
          host.offsetHeight;
          try { fillChineseEssayPages(); } catch (eFill) {}
          try { alignAnswerFrameBottoms(host); } catch (eAlign2) {}
          try {
            var spread2 = host.querySelector(".asheet-spread");
            if (spread2 && spread2.getAttribute("data-page-fill") === "1") {
              Array.prototype.forEach.call(host.querySelectorAll(".asheet"), function (page) {
                try { fillSheetPage(page); } catch (ePage) {}
              });
            }
          } catch (eAdapt) {}
          host.offsetHeight;
          var sideNodes = host.querySelectorAll(".asheet-side");
          if (!sideNodes.length) throw new Error("没有可导出的页面");
          var sides = [];
          Array.prototype.forEach.call(sideNodes, function (side) {
            var clone = side.cloneNode(true);
            copyInheritedCustomProperties(side, clone);
            Array.prototype.forEach.call(clone.querySelectorAll(".drag-selected, .drag-source, .drag-over"), function (el) { el.classList.remove("drag-selected", "drag-source", "drag-over"); });
            Array.prototype.forEach.call(clone.querySelectorAll(".sheet-insert-tools, .q-hover-bar, .sheet-add-wrap, .sec-title-eye, .sec-title-input"), function (el) {
              if (el.parentNode) el.parentNode.removeChild(el);
            });
            Array.prototype.forEach.call(clone.querySelectorAll("[contenteditable]"), function (el) {
              el.removeAttribute("contenteditable");
            });
            var naturalW = Math.max(1, side.offsetWidth);
            var naturalH = Math.max(1, side.offsetHeight);
            var cssW = mmW * 96 / 25.4;
            var scale = cssW / naturalW;
            sides.push({
              html: clone.outerHTML,
              naturalW: naturalW,
              naturalH: naturalH,
              scale: scale
            });
          });
          return { sides: sides, paper: paper, mmW: mmW, mmH: mmH, pageGap: clampNum(sheetObj.pageGap, 0, 200, 16), padX: spec.padX };
        } finally {
          try {
            host.id = "sheet-export-capture";
            live.id = prevLiveId || "sheet-live";
            if (host.parentNode) host.parentNode.removeChild(host);
          } catch (eClean) {
            try { live.id = "sheet-live"; } catch (_) {}
          }
        }
      }

      function exportProofPdf(sheetObj, preview) {
        var filename = designerPdfFileName(sheetObj);
        return fetch("/api/sheet-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: sheetObj.name, background: sheetObj.background, proof: sheetObj.proof, autoFill: sheetObj.autoFill, fillId: sheetObj.fillId,
            originalSize: sheetObj.originalSize, landscape: sheetObj.landscape, paperSize: sheetObj.paperSize, layout: sheetObj.layout,
            secretLine: sheetObj.secretLine, questions: sheetObj.questions
          })
        }).then(function (res) {
          if (!res.ok) return res.json().then(function (j) { throw new Error(j.message || "导出失败"); });
          return res.blob();
        }).then(function (blob) {
          if (preview) showDesignerPdfPreview(blob, filename);
          else return downloadDesignerPdfBlob(blob, filename);
        });
      }

      function exportDesignerPdf(preview) {
        liveSheet();
        if ((sheet.proof || sheet.background) && !sheet.designerMode) {
          return exportProofPdf(sheet, preview).catch(function (e) {
            toast((e && e.message) || "导出失败", "error");
          });
        }
        var filename = designerPdfFileName(sheet);
        var btnExport = document.getElementById("btn-export-sheet");
        var btnPreview = document.getElementById("btn-preview-sheet");
        if (btnExport) btnExport.disabled = true;
        if (btnPreview) btnPreview.disabled = true;
        toast(preview ? "正在生成预览…" : "正在导出 PDF…");
        return loadDesignerCssText().then(function (cssText) {
          var captured = captureDesignerExportDocument(sheet);
          var html = buildDesignerPdfHtml(sheet, cssText, captured);
          return fetch("/api/designer-pdf", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ html: html, paperSize: captured.paper, name: sheet.name || "答题卡" })
          }).then(function (res) {
            if (!res.ok) return res.json().then(function (j) { throw new Error(j.message || "导出失败"); });
            return res.blob();
          }).then(function (blob) {
            if (preview) showDesignerPdfPreview(blob, filename);
            else return downloadDesignerPdfBlob(blob, filename).then(function () {
              toast("PDF 已导出");
            });
          });
        }).catch(function (e) {
          toast((e && e.message) || "导出失败", "error");
        }).then(function () {
          if (btnExport) btnExport.disabled = false;
          if (btnPreview) btnPreview.disabled = false;
        });
      }



    $(document).off("change.yyjRebalanceOnEdit").on("change.yyjRebalanceOnEdit", "#f-sheet-paper, input[name=sheetCardLayout], .q-row-lines, .q-lines, .q-add-sub-lines, .q-edit-sub-lines, #f-answer-line-gap", function () {
      if (!sheet) return;
      sheet._needsRebalance = true;
    });
$("#btn-export-sheet").on("click", function () {
      if (!guardExportOrSaveLayout()) return;
        exportDesignerPdf(false);
      });

      var insertEditId = null;
      function refreshInsertList() {
        var list = sheetInserts(sheet);
        sheet.inserts = list;
        if (!$("#designer-insert-list").length) return;
        if (!list.length) {
          $("#designer-insert-list").html("");
          return;
        }
        var nos = {};
        (sheet.questions || []).forEach(function (q) { nos[String(q.no)] = true; });
        $("#designer-insert-list").html(list.map(function (item) {
          var where = "第" + item.anchorNo + "题" + (item.place === "below" ? "下面" : "上面");
          if (!nos[String(item.anchorNo)]) where += "（题目已不在）";
          var preview = String(item.text || "").replace(/\s+/g, " ");
          if (preview.length > 18) preview = preview.slice(0, 18) + "…";
          return '<div class="designer-insert-item" data-id="' + escAttr(item.id) + '">' +
            '<span class="designer-insert-text" title="' + escAttr(item.text || "") + '">' + escHtml(preview || "（空）") + "</span>" +
            '<span class="designer-insert-meta">' + escHtml(where + " · " + item.layout) + "</span>" +
            '<button type="button" class="btn btn-default btn-xs btn-insert-edit" data-id="' + escAttr(item.id) + '">编辑</button>' +
            '<button type="button" class="btn btn-default btn-xs btn-insert-del" data-id="' + escAttr(item.id) + '">删除</button>' +
            "</div>";
        }).join(""));
      }
      function fillInsertAnchorOptions(selected) {
        var qs = sheet.questions || [];
        var html = qs.map(function (q) {
          return '<option value="' + escAttr(q.no) + '">第 ' + escHtml(q.no) + " 题 · " + escHtml(questionKindLabel(q)) + "</option>";
        }).join("");
        $("#ins-anchor").html(html || '<option value="">没有题目</option>');
        if (selected != null && $("#ins-anchor option[value='" + selected + "']").length) $("#ins-anchor").val(String(selected));
      }
      function defaultInsertAnchor() {
        var qs = sheet.questions || [];
        var choice = qs.filter(function (q) { return q.qType === "选择题" || q.qType === "判断题" || (q.type === "客观题" && q.qType !== "填空题"); });
        return (choice[0] || qs[0] || {}).no;
      }
      function openInsertForm(id) {
        if (!(sheet.questions || []).length) return toast("请先添加题目，再插入内容", "error");
        insertEditId = id || null;
        var item = null;
        if (insertEditId) {
          sheetInserts(sheet).forEach(function (row) { if (row.id === insertEditId) item = row; });
        }
        $("#insert-content-title").text(item ? "编辑插入内容" : "插入内容");
        fillInsertAnchorOptions(item ? item.anchorNo : defaultInsertAnchor());
        var place = item ? item.place : "above";
        $("input[name=insPlace][value='" + place + "']").prop("checked", true);
        $("#ins-text").val(item ? item.text : "第Ⅰ卷共 33 分（请用 2B 铅笔填涂）");
        $("#ins-size").val(item ? item.fontSize : 14);
        $("#ins-align").val(item ? item.align : "center");
        $("#ins-color").val(item ? item.color : "#333333");
        $("#ins-bold").prop("checked", item ? !!item.bold : false);
        $("#ins-border").prop("checked", item ? item.border !== false : true);
        $("#ins-border-color").val(item ? item.borderColor : "#ff0000");
        $("#ins-gap-top").val(item ? insertGapValue(item, "gapTop") : 4);
        $("#ins-gap-bottom").val(item ? insertGapValue(item, "gapBottom") : 4);
        var layout = item ? item.layout : "黑色答题区线框内";
        $("input[name=insLayout][value='" + layout + "']").prop("checked", true);
        $("#btn-insert-delete").toggle(!!item);
        $("#m-insert-content").modal("show");
      }
      function readInsertForm() {
        return {
          anchorNo: Number($("#ins-anchor").val()) || 0,
          place: $("input[name=insPlace]:checked").val() === "below" ? "below" : "above",
          layout: (function () {
            var v = $("input[name=insLayout]:checked").val();
            return v === "粉红线圈内" || v === "粉红圈外" ? v : "黑色答题区线框内";
          })(),
          text: $("#ins-text").val() || "",
          fontSize: clampNum($("#ins-size").val(), 8, 36, 14),
          align: $("#ins-align").val() === "left" || $("#ins-align").val() === "right" ? $("#ins-align").val() : "center",
          color: safeInsertColor($("#ins-color").val(), "#333333"),
          border: $("#ins-border").is(":checked"),
          borderColor: safeInsertColor($("#ins-border-color").val(), "#ff0000"),
          bold: $("#ins-bold").is(":checked"),
          gapTop: clampNum($("#ins-gap-top").val(), 0, 100, 4),
          gapBottom: clampNum($("#ins-gap-bottom").val(), 0, 100, 4)
        };
      }
      function deleteSheetInsert(id) {
        var before = sheetInserts(sheet);
        var next = before.filter(function (item) { return item.id !== id; });
        if (next.length === before.length) return;
        sheet.inserts = next;
        liveSheet();
        commitSheetUndo();
        refreshInsertList();
        toast("已删除插入内容");
      }
      $("#btn-insert-content").on("click", function () { openInsertForm(null); });
      $("#btn-insert-save").on("click", function () {
        var data = readInsertForm();
        if (!data.anchorNo) return toast("请选择插入位置的题目", "error");
        if (!String(data.text || "").trim()) return toast("请填写插入内容", "error");
        var list = sheetInserts(sheet);
        if (insertEditId) {
          var found = false;
          list = list.map(function (item) {
            if (item.id !== insertEditId) return item;
            found = true;
            return Object.assign({}, item, data);
          });
          if (!found) list.push(Object.assign({ id: insertEditId }, data));
        } else {
          data.id = "ins_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          list.push(data);
        }
        sheet.inserts = list;
        $("#m-insert-content").modal("hide");
        liveSheet();
        commitSheetUndo();
        refreshInsertList();
        toast(insertEditId ? "已更新插入内容" : "已插入内容");
      });
      $("#btn-insert-delete").on("click", function () {
        if (!insertEditId) return;
        var id = insertEditId;
        $("#m-insert-content").modal("hide");
        deleteSheetInsert(id);
      });
      $(document).off("click.yyjInsert").on("click.yyjInsert", ".btn-insert-edit", function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!$(".designer-page").length) return;
        openInsertForm(String($(this).attr("data-id") || ""));
      });
      $(document).off("click.yyjInsertDel").on("click.yyjInsertDel", ".btn-insert-del", function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!$(".designer-page").length) return;
        deleteSheetInsert(String($(this).attr("data-id") || ""));
      });
      refreshInsertList();


      // ===== 导入试卷和答题卡：试卷 + 答案 -> 生成答题卡 =====
      var pairState = null;
      function pairKey() { return "yyj-paper-answer-" + id; }
      function savePairState() {
        try {
          if (pairState) sessionStorage.setItem(pairKey(), JSON.stringify(pairState));
          else sessionStorage.removeItem(pairKey());
        } catch (e) {}
      }
      function loadPairState() {
        try { return JSON.parse(sessionStorage.getItem(pairKey()) || "null"); } catch (e) { return null; }
      }
      function docPageCount(doc) {
        if (!doc) return 0;
        if (doc.pageCount) return doc.pageCount;
        return Array.isArray(doc.pages) ? doc.pages.length : 0;
      }
      function sourcePanePagesHtml(doc, label) {
        if (!doc) return '<div class="designer-source-missing">尚未上传' + label + "</div>";
        var html = "";
        var n = docPageCount(doc);
        for (var i = 0; i < n; i++) html += '<img alt="' + label + "第" + (i + 1) + '页" src="/api/documents/' + doc.id + "/" + i + '">';
        return html || '<div class="designer-source-missing">' + label + "没有可显示的页面</div>";
      }
      function renderSourcePane() {
        var body = $(".designer-body");
        if (!body.length) return;
        if (!pairState || (!pairState.paper && !pairState.answer)) {
          body.removeClass("with-source source-collapsed");
          $("#designer-source-pane").remove();
          $("#btn-source-expand").remove();
          fitSheetSpread();
          return;
        }
        var collapsed = !!pairState.collapsed;
        var pane = $("#designer-source-pane");
        if (!pane.length) {
          $("#sheet-live").before('<div class="designer-source-pane" id="designer-source-pane"></div>');
          pane = $("#designer-source-pane");
        }
        pane.html(
          '<div class="designer-source-head"><b>试卷和答案</b><span class="muted">' +
            (pairState.generated ? "已生成答题卡" : "点击右上方「生成答题卡」生成") + "</span>" +
            '<button type="button" class="btn btn-default btn-xs" id="btn-source-collapse" title="收缩试卷和答案">收缩</button></div>' +
          '<div class="designer-source-scroll">' +
            '<div class="designer-source-label">试卷' + (pairState.paper && pairState.paper.name ? "：" + escHtml(pairState.paper.name) : "") + "</div>" +
            sourcePanePagesHtml(pairState.paper, "试卷") +
            '<div class="designer-source-label">答案' + (pairState.answer && pairState.answer.name ? "：" + escHtml(pairState.answer.name) : "") + "</div>" +
            sourcePanePagesHtml(pairState.answer, "答案") +
          "</div>"
        );
        body.addClass("with-source").toggleClass("source-collapsed", collapsed);
        $("#btn-source-expand").remove();
        if (collapsed) body.append('<button type="button" class="designer-source-expand" id="btn-source-expand" title="展开试卷和答案">展开试卷和答案</button>');
        pane.toggle(!collapsed);
        fitSheetSpread();
      }
      function uploadPairFile(file) {
        var word = /\.docx?$/i.test(file.name);
        return fetch("/api/documents?mode=source", { method: "POST", headers: { "Content-Type": word ? "application/octet-stream" : "application/pdf" }, body: file }).then(function (res) {
          return res.json();
        }).then(function (result) {
          if (!result.ok) throw new Error(result.message || "上传失败");
          var data = result.data;
          return { id: data.id, name: file.name, pageCount: (data.pages || []).length, pages: data.pages || [] };
        });
      }
      function openPairDialog() {
        $("#m-pair-import").remove();
        var paperName = pairState && pairState.paper ? pairState.paper.name : "";
        var answerName = pairState && pairState.answer ? pairState.answer.name : "";
        $("body").append(
          '<div class="pair-import-mask" id="m-pair-import"><div class="pair-import-dialog">' +
            "<h4>导入试卷和答题卡</h4>" +
            '<p class="muted">上传试卷需要配合答案一起上传，之后点击「生成答题卡」才会生成答题卡。</p>' +
            '<div class="pair-import-row"><label>试卷</label><input type="file" id="pair-paper-file" accept=".doc,.docx,.pdf"><span class="pair-file-name" id="pair-paper-name">' + escHtml(paperName || "未选择") + "</span></div>" +
            '<div class="pair-import-row"><label>答案</label><input type="file" id="pair-answer-file" accept=".doc,.docx,.pdf"><span class="pair-file-name" id="pair-answer-name">' + escHtml(answerName || "未选择") + "</span></div>" +
            '<div class="pair-import-msg" id="pair-import-msg"></div>' +
            '<div class="pair-import-acts"><button type="button" class="btn btn-default btn-sm" id="pair-import-cancel">取消</button><button type="button" class="btn btn-pri btn-sm" id="pair-import-ok">上传</button></div>' +
          "</div></div>"
        );
        $("#pair-paper-file").on("change", function () { if (this.files[0]) $("#pair-paper-name").text(this.files[0].name); });
        $("#pair-answer-file").on("change", function () { if (this.files[0]) $("#pair-answer-name").text(this.files[0].name); });
        $("#pair-import-cancel").on("click", function () { $("#m-pair-import").remove(); });
        $("#pair-import-ok").on("click", function () {
          var paperFile = $("#pair-paper-file")[0].files[0];
          var answerFile = $("#pair-answer-file")[0].files[0];
          var havePaper = !!paperFile || !!(pairState && pairState.paper);
          var haveAnswer = !!answerFile || !!(pairState && pairState.answer);
          if (!havePaper && !haveAnswer) return $("#pair-import-msg").text("请选择试卷和答案文件。");
          [paperFile, answerFile].forEach(function () {});
          if ((paperFile && !/\.(docx?|pdf)$/i.test(paperFile.name)) || (answerFile && !/\.(docx?|pdf)$/i.test(answerFile.name)))
            return $("#pair-import-msg").text("请选择 Word 或 PDF 文件。");
          var btn = $(this).prop("disabled", true);
          $("#pair-import-msg").text("正在上传并识别…");
          var next = pairState ? JSON.parse(JSON.stringify({ paper: pairState.paper, answer: pairState.answer, collapsed: pairState.collapsed })) : {};
          var chain = Promise.resolve();
          if (paperFile) chain = chain.then(function () { return uploadPairFile(paperFile).then(function (d) { next.paper = d; }); });
          if (answerFile) chain = chain.then(function () { return uploadPairFile(answerFile).then(function (d) { next.answer = d; }); });
          chain.then(function () {
            next.generated = false;
            pairState = next;
            savePairState();
            $("#m-pair-import").remove();
            renderSourcePane();
            if (!next.paper) toast("已上传答案，请再上传试卷", "error");
            else if (!next.answer) toast("已上传试卷，请配合上传答案后才能生成答题卡", "error");
            else toast("已上传试卷和答案，请点击「生成答题卡」");
          }).catch(function (e) {
            btn.prop("disabled", false);
            $("#pair-import-msg").text(e.message || "上传失败");
          });
        });
      }

      function pairDocLines(pages) {
        var out = [];
        (pages || []).forEach(function (p) {
          var items = (p.lines || []).map(function (l) { return { text: String(l[0] || ""), x: Number(l[1]) || 0, y: Number(l[2]) || 0 }; });
          var cols = Number(p.columns) || 1;
          items.sort(function (a, b) {
            if (cols > 1) {
              var ca = Math.min(cols - 1, Math.floor(a.x * cols)), cb = Math.min(cols - 1, Math.floor(b.x * cols));
              if (ca !== cb) return ca - cb;
            }
            return a.y - b.y || a.x - b.x;
          });
          items.forEach(function (it) { out.push(it.text); });
        });
        return out;
      }
      function splitAnswerBlocks(lines) {
        var blocks = {};
        var cur = 0;
        var expected = 1;
        (lines || []).forEach(function (raw) {
          var text = String(raw || "").replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/．/g, ".").trim();
          if (!text) return;
          // 同一行里可能有两道题，如 “19.C【解析】…。20.C【解析】…”
          var pieces = text.replace(/([。；;！!】\s])(\d{1,3})\s*[.．、](?=\s*(?:[A-H](?:[^A-Za-z]|$)|参考|【|\(|（))/g, "$1\n$2.").split("\n");
          pieces.forEach(function (piece) {
            var m = piece.match(/^(\d{1,3})\s*[.．、]\s*(.*)$/);
            if (m && Number(m[1]) >= expected && Number(m[1]) <= expected + 2) {
              cur = Number(m[1]);
              expected = cur + 1;
              blocks[cur] = blocks[cur] || [];
              blocks[cur].push(m[2]);
            } else if (cur) {
              blocks[cur].push(piece);
            }
          });
        });
        return blocks;
      }
      function answerContentLines(lines) {
        var out = [];
        for (var i = 0; i < (lines || []).length; i++) {
          var t = String(lines[i] || "").trim();
          if (/^(评分说明|【解析】|【参考译文】|【补充注释】|【简析】|【题目解读】|【评分标准】|【扣分标准】|参考译文)/.test(t)) break;
          if (/^【/.test(t) && !/^【参考答案】/.test(t)) break;
          t = t.replace(/^参考答案[:：]\s*/, "").replace(/^【参考答案】\s*/, "");
          t = t.replace(/【解析】[\s\S]*$/, "").trim();
          if (t) out.push(t);
        }
        // 多个示例时取最长的一个示例
        var exIdx = [];
        out.forEach(function (t, i) { if (/^示例[一二三四五六七八九十\d]/.test(t)) exIdx.push(i); });
        if (exIdx.length > 1) {
          var head = out.slice(0, exIdx[0]);
          var best = [];
          for (var e = 0; e < exIdx.length; e++) {
            var seg = out.slice(exIdx[e], e + 1 < exIdx.length ? exIdx[e + 1] : out.length);
            if (seg.join("").length > best.join("").length) best = seg;
          }
          out = head.concat(best);
        }
        return out;
      }
      function estimateAnswerLines(lines, charsPerLine) {
        var api = typeof SheetBalanceLayout !== "undefined" ? SheetBalanceLayout : null;
        if (api && api.estimateAnswerLines) return api.estimateAnswerLines(lines, charsPerLine);
        var n = 0;
        (lines || []).forEach(function (t) {
          var len = String(t).replace(/\s+/g, "").length;
          n += Math.max(1, Math.ceil(len / Math.max(8, charsPerLine || 28)));
        });
        return n;
      }
      function answerChoiceLetters(lines) {
        var first = String((lines || [])[0] || "").trim();
        var m = first.match(/^([A-H]{1,8})(?![A-Za-z])/);
        return m ? m[1] : "";
      }
      var FILL_MARK = /(?:[（(]\d{1,2}[)）]|[①②③④⑤⑥⑦⑧⑨⑩]|句\s*[①②③④⑤⑥⑦⑧⑨⑩\d])/g;
      function isFillAnswer(src, lines) {
        var body = answerContentLines(lines).join("\n");
        if (/补写|默写|空缺部分/.test(src.qType || "") || src.qType === "填空题") return true;
        if (/改为/.test(body) && /[①②③④⑤⑥]|序号|句\s*[①②③④⑤⑥\d]/.test(body)) return true;
        if (/含义[:：]/.test(body) && /(背景|现象|原因)[:：]/.test(body)) return true;
        if (/_{3,}|＿{3,}/.test(body)) return true;
        return false;
      }
      function fillPartsFromAnswer(lines, score) {
        var body = answerContentLines(lines).join("\n");
        var box = /[□☐▢]/.test(body);
        var marks = [];
        var m;
        FILL_MARK.lastIndex = 0;
        while ((m = FILL_MARK.exec(body))) marks.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
        var segments = [];
        if (marks.length) {
          marks.forEach(function (mk, i) {
            segments.push({ marker: mk.text.replace(/\s+/g, ""), text: body.slice(mk.end, i + 1 < marks.length ? marks[i + 1].start : body.length) });
          });
        } else {
          segments.push({ marker: "", text: body });
        }
        var parts = segments.map(function (seg) {
          var text = seg.text.replace(/^[\s]+/, "");
          var prefix = seg.marker;
          var label = text.match(/^([^\s，,：:]{1,6}[:：])/);
          if (label) {
            prefix += label[1];
            text = text.slice(label[1].length);
          } else if (/^[，,、]/.test(text)) {
            prefix += text.charAt(0);
            text = text.slice(1);
          }
          var part = { prefix: prefix, blanks: 1, joiner: "", extraLines: 0, gridCount: 1, blankStyle: box ? "方格" : "横线", scores: [] };
          var change = text.match(/改为|改成|修改为/);
          if (change) {
            part.blanks = 2;
            part.joiner = change[0];
          } else {
            var pieces = text.split(/[，,]/).map(function (s) { return s.trim(); }).filter(Boolean);
            if (pieces.length >= 2) {
              part.blanks = Math.min(8, pieces.length);
              part.joiner = "，";
            } else {
              var spaced = text.trim().split(/[ \t\u3000]{2,}/).filter(Boolean);
              if (spaced.length >= 2) {
                part.blanks = Math.min(8, spaced.length);
                part.joiner = "";
              }
            }
          }
          if (box) {
            var content = text.replace(/[“”"\s，,；;]/g, "");
            part.gridCount = Math.max(1, Math.min(30, content.length || 1));
          }
          // 单行书写的填空（如含义/背景/现象）按答案长度补续行；改为、逗号分空仍保持一行。
          if (!box && !change && part.blanks === 1 && /[:：]/.test(prefix)) {
            var written = String(text || "").replace(/\s+/g, "").trim();
            if (written) {
              var partScore = (Number(score) || 0) / Math.max(1, segments.length);
              var need = solutionLinesFor([written], partScore);
              part.extraLines = Math.max(0, Math.min(12, need - 1));
            }
          }
          return part;
        });
        var total = parts.reduce(function (n, p) { return n + p.blanks; }, 0) || 1;
        var each = Math.round((Number(score) || 0) / total * 10) / 10;
        parts.forEach(function (p) { for (var b = 0; b < p.blanks; b++) p.scores.push(each); });
        return parts;
      }
      function solutionLinesFor(lines, score) {
        var api = typeof SheetBalanceLayout !== "undefined" ? SheetBalanceLayout : null;
        var body = answerContentLines(lines);
        var n;
        if (api && api.solutionLinesFor) n = api.solutionLinesFor(body, sheet, score);
        else {
          n = estimateAnswerLines(body, 28);
          var sc = Number(score) || 0;
          if (sc > 0) n = Math.max(n, Math.min(36, Math.round(sc * 1.25) + 1));
          n = Math.max(2, Math.min(28, n));
        }
        return n;
      }
      function buildSheetFromPaperAndAnswers(plan, answerPages) {
        var subject = sheet.subjectName || "";
        var blocks = splitAnswerBlocks(pairDocLines(answerPages));
        var built = (plan.questions || []).map(function (src) {
          var base = buildDesignerQuestionsFromExam([src], sheet)[0];
          var ans = blocks[Number(src.no)] || [];
          var letters = answerChoiceLetters(ans);
          var paperChoice = src.type === "客观题" || /单选|多选|判断|选择/.test(src.qType || "");
          var isEssay = /作文|写作/.test(src.qType || "") || /作文|写作/.test(base.qType || "");
          var q;
          if (!isEssay && (letters || (paperChoice && !ans.length))) {
            q = base;
            q.type = "客观题";
            q.qType = "选择题";
            if (letters) {
              q.answer = "";
              if (letters.length > 1) q.choiceMode = "多选";
              var maxLetter = letters.split("").sort().pop();
              if (maxLetter > "D" && String(q.options || "").length < 15) {
                q.options = "A,B,C,D,E,F,G,H";
                q.optionCount = 8;
              }
            }
            q.layout = "每行两题";
            q.itemCols = 2;
            return q;
          }
          if (paperChoice && letters === "" && ans.length && !isEssay) {
            // 试卷判为选择题但答案是文字，按答案改为非选择题
          }
          if (isEssay) {
            q = base.qType === "作文题" ? base : buildDesignerQuestionsFromExam([Object.assign({}, src, { qType: "作文" })], sheet)[0];
            q.qType = "作文题";
            q.type = "主观题";
            if (subject === "语文") {
              q.lineCount = 71;
              q.itemCols = 17;
              q.essayPageCols = [17, 16, 16];
              q.essayStartPage = 0;
            }
            q.sectionTitle = String(src.sectionTitle || "").trim();
            q.hideSectionTitle = !q.sectionTitle;
            return q;
          }
          var title = String(src.sectionTitle || "").trim();
          if (isFillAnswer(src, ans)) {
            var parts = fillPartsFromAnswer(ans, Number(src.score) || Number(base.score) || 3);
            q = {
              id: src.id, no: src.no, type: "主观题", qType: "填空题",
              score: Number(src.score) || Number(base.score) || 3, answer: "", knowledge: "", options: "",
              sectionTitle: title, hideSectionTitle: !title,
              layout: "每行一题", lineCount: 6, showLines: true, itemCols: 1,
              blankCount: Math.max(1, fillPartBlankTotal(parts)), blankRows: 1, blanksPerRow: 1, linesPerBlank: 1,
              fillCustom: true, fillParts: parts, subCount: 0, subs: [], pageBreak: false
            };
            return q;
          }
          var body = answerContentLines(ans);
          var paperSubs = Array.isArray(src.subs) ? src.subs : [];
          var subStarts = [];
          body.forEach(function (t, i) { if (/^[(（]\d{1,2}[)）]/.test(t)) subStarts.push(i); });
          var subs = [];
          if (paperSubs.length || subStarts.length > 1) {
            var count = Math.max(paperSubs.length, subStarts.length);
            for (var s = 0; s < count; s++) {
              var segLines;
              if (subStarts.length === count) {
                var from = subStarts[s];
                var to = s + 1 < subStarts.length ? subStarts[s + 1] : body.length;
                segLines = body.slice(from, to);
              } else {
                segLines = [];
              }
              var lc = segLines.length ? Math.max(1, Math.min((typeof SheetBalanceLayout !== "undefined" && SheetBalanceLayout.SOLUTION_LINES_MAX) ? SheetBalanceLayout.SOLUTION_LINES_MAX : 200, (typeof SheetBalanceLayout !== "undefined" && SheetBalanceLayout.solutionLinesFor) ? SheetBalanceLayout.solutionLinesFor(segLines, sheet, Number((paperSubs[s] || {}).score) || 0) : estimateAnswerLines(segLines, 28))) : 2;
              var ps = paperSubs[s] || {};
              subs.push({ no: ps.no || ("(" + (s + 1) + ")"), lineCount: lc, score: Number(ps.score) || 0, pageBreak: false });
            }
            if (subs.every(function (x) { return !x.score; })) {
              var totalScore = Number(src.score) || Number(base.score) || 0;
              subs.forEach(function (x) { x.score = Math.round(totalScore / subs.length * 10) / 10; });
            }
          }
          q = {
            id: src.id, no: src.no, type: "主观题", qType: "解答题",
            score: Number(src.score) || Number(base.score) || 5, answer: "", knowledge: "", options: "",
            sectionTitle: title, hideSectionTitle: !title,
            layout: "每行一题", lineCount: solutionLinesFor(ans, Number(src.score) || Number(base.score) || 0), showLines: true,
            hideParentNo: false, parentNoStyle: "并行",
            subCount: subs.length, subStyle: "(1)", subs: subs, pageBreak: false
          };
          if (subs.length && subs.some(function (x) { return x.score; })) {
            var sum = subs.reduce(function (n, x) { return n + (Number(x.score) || 0); }, 0);
            if (sum > 0) q.score = sum;
          }
          return q;
        });
        var isChoice = function (q) { return q.type === "客观题" && q.qType !== "填空题"; };
        var isEssayQ = function (q) { return /作文|写作/.test(q.qType || ""); };
        var choices = built.filter(isChoice);
        var essays = built.filter(function (q) { return !isChoice(q) && isEssayQ(q); });
        var rest = built.filter(function (q) { return !isChoice(q) && !isEssayQ(q); });
        choices.forEach(function (q, i) {
          q.sectionTitle = i === 0 ? "第一部分 选择题" : "第一部分 选择题";
          q.hideSectionTitle = false;
        });
        return choices.concat(rest, essays);
      }
      function measureSheetOverflow(questions) {
        var probe = Object.assign({}, sheet, { questions: questions });
        var pages = sheetQuestionPages(questions, probe);
        var host = document.createElement("div");
        host.style.cssText = "position:fixed;left:-100000px;top:0;width:4000px;opacity:0;pointer-events:none;z-index:-1;";
        document.body.appendChild(host);
        var result = [];
        try {
          applySheetPageMetrics(probe);
          pages.forEach(function (pageQs, idx) {
            host.innerHTML = sheetPageHtml(probe, pageQs, idx, pages.length);
            try { fillChineseEssayPages(); } catch (e) {}
            var sheetEl = host.querySelector(".asheet");
            if (!sheetEl) return;
            var frameM = sheetEl.querySelector(".asheet-qframe") || sheetEl.querySelector(".asheet-answer");
            var foot = sheetEl.querySelector(".asheet-foot");
            var limit = frameM ? frameM.getBoundingClientRect().bottom : (foot ? foot.getBoundingClientRect().top : sheetEl.getBoundingClientRect().bottom);
            var tip = sheetEl.querySelector(".asheet-foot-tip");
            if (tip && idx === pages.length - 1) limit = Math.min(limit, tip.getBoundingClientRect().top);
            var nodes = Array.prototype.slice.call(sheetEl.querySelectorAll(".sub-part, .sub-item, .blank-item, .choice-item, .sub-lines i, .fill-blank, .fill-extra"));
            var hit = null;
            nodes.forEach(function (el) {
              if (hit) return;
              var r = el.getBoundingClientRect();
              if (r.height > 0 && r.bottom > limit + 1) hit = el;
            });
            if (!hit) return;
            var holder = hit.closest("[data-no]");
            var no = holder ? Number(holder.getAttribute("data-no")) : 0;
            var sub = hit.classList.contains("sub-part") ? Number(hit.getAttribute("data-sub")) : null;
            var first = nodes[0];
            var firstHolder = first && first.closest("[data-no]");
            var isFirst = first === hit || (firstHolder === holder && first.classList.contains("sub-part") && Number(first.getAttribute("data-sub")) === sub);
            result.push({ page: idx, no: no, sub: sub, isFirst: isFirst, essay: !!(holder && holder.classList.contains("cn-essay-item")) });
          });
        } finally {
          host.remove();
        }
        return { pages: pages, overflow: result };
      }
      function smartWrapQuestions(questions) {
        var api = typeof SheetBalanceLayout !== "undefined" ? SheetBalanceLayout : null;
        if (api && api.planGlobalLayout) {
          var essay = (questions || []).find(function (q) { return /作文|写作/.test(q.qType || ""); });
          var preferred = essay && Number(essay.essayStartPage) > 1 ? Number(essay.essayStartPage) - 1 : 3;
          if (!(preferred > 0)) preferred = 3;
          var result = api.planGlobalLayout(questions, sheet, { preferredNonEssayPages: preferred });
          if (result && result.invalid) {
            sheet.layoutWarning = result.warning || "版面无法完整排下题目";
            sheet.layoutPlan = { invalid: true, warning: sheet.layoutWarning };
            window.__yyjLastWrap = { mode: "global", ok: false, invalid: true, warning: sheet.layoutWarning };
            return window.__yyjLastWrap;
          }
          sheet.answerLineGap = result.gapPx;
          sheet.layoutWarning = result.warning || "";
          sheet.layoutPlan = {
            gapPx: result.gapPx,
            gapMm: result.gapMm,
            pageCount: result.pageCount,
            leftovers: result.leftovers,
            warning: result.warning || "",
            invalid: false
          };
          // DOM-capacity refine: answer-frame limits, uniform gaps 26..22, then add pages.
          function answerFrameLimit(sheetEl) {
            var frame = sheetEl.querySelector(".asheet-qframe") || sheetEl.querySelector(".asheet-answer");
            var foot = sheetEl.querySelector(".asheet-foot");
            return frame ? frame.getBoundingClientRect().bottom : (foot ? foot.getBoundingClientRect().top : sheetEl.getBoundingClientRect().bottom);
          }
          function measureFinalPages(qs) {
            var probe = Object.assign({}, sheet, { questions: qs });
            var pages = sheetQuestionPages(qs, probe);
            var host = document.createElement("div");
            host.style.cssText = "position:fixed;left:-100000px;top:0;width:4000px;opacity:0;pointer-events:none;z-index:-1;transform:none;zoom:1;";
            document.body.appendChild(host);
            var overflow = [];
            var pageStats = [];
            try {
              applySheetPageMetrics(probe);
              pages.forEach(function (pageQs, idx) {
                host.innerHTML = sheetPageHtml(probe, pageQs, idx, pages.length);
                try { fillChineseEssayPages(); } catch (e0) {}
                var sheetEl = host.querySelector(".asheet");
                if (!sheetEl) return;
                sheetEl.style.transform = "none";
                sheetEl.style.zoom = "1";
                var gap = Number(probe.answerLineGap) || Number(probe.layoutPlan && probe.layoutPlan.gapPx) || 29;
                setPageLineGap(sheetEl, gap);
                void sheetEl.offsetHeight;
                var sheetRect = sheetEl.getBoundingClientRect();
                var footM = sheetEl.querySelector(".asheet-foot");
                var frameM = sheetEl.querySelector(".asheet-qframe") || sheetEl.querySelector(".asheet-answer") || sheetEl.querySelector(".asheet-main");
                var limitY = sheetRect.bottom - 4;
                if (footM) {
                  var ft = footM.getBoundingClientRect();
                  if (ft.top > sheetRect.top + sheetRect.height * 0.55) limitY = Math.min(limitY, ft.top);
                }
                if (frameM && !probe._honorLineGap) {
                  var fr = frameM.getBoundingClientRect();
                  // only use frame bottom when it is a tall writing frame (not the tip strip)
                  if (fr.height > sheetRect.height * 0.45) limitY = Math.min(limitY, fr.bottom);
                }
                if (probe._honorLineGap) {
                  // 手动/底稿行距下，框会随内容撑高，溢出要按固定页高和页脚判断。
                  limitY = Math.min(limitY, sheetRect.top + (sheetEl.offsetHeight || sheetRect.height) - 4);
                  if (footM) {
                    var ftH = footM.getBoundingClientRect();
                    // 页脚被内容顶下去时，仍按页面自身的下边距位置判断。
                  var padB = parseFloat(window.getComputedStyle(sheetEl).paddingBottom) || 0;
                  var nominalFoot = sheetRect.top + (sheetEl.offsetHeight || sheetRect.height) - padB;
                  limitY = Math.min(limitY, nominalFoot);
                  if (ftH.top > sheetRect.top + sheetRect.height * 0.55 && ftH.top < nominalFoot) limitY = Math.min(limitY, ftH.top);
                  }
                }
                var nodes = Array.prototype.slice.call(sheetEl.querySelectorAll(
                  ".sub-part, .sub-item, .blank-item, .choice-item, .sub-lines i, .fill-blank, .fill-extra, .fill-custom, .fill-custom-line, .cn-essay-line, .handwriting-line"
                ));
                var hit = null, contentBottom = sheetRect.top;
                nodes.forEach(function (el) {
                  var r = el.getBoundingClientRect();
                  if (r.height > 0) contentBottom = Math.max(contentBottom, r.bottom);
                  if (!hit && r.height > 0 && r.bottom > limitY + 1) hit = el;
                });
                var labels = [];
                Array.prototype.forEach.call(sheetEl.querySelectorAll(".q-no, .sub-item > b, .blank-item > b, .choice-item > b, .sub-part em, .fill-custom-line > b, .fill-custom > b"), function (b) {
                  var t = (b.textContent || "").trim();
                  if (t) labels.push(t);
                });
                var lineNodes = sheetEl.querySelectorAll(".sub-lines i");
                var lineSample = lineNodes[0] || sheetEl.querySelector(".cn-essay-line");
                var lineH = lineSample ? lineSample.getBoundingClientRect().height : 0;
                var gapCss = parseFloat(sheetEl.style.getPropertyValue("--answer-line-gap")) || parseFloat(getComputedStyle(sheetEl).getPropertyValue("--answer-line-gap")) || 0;
                var isEssay = !!sheetEl.querySelector(".cn-essay");
                var footTxt = ((sheetEl.querySelector(".asheet-foot-page") || {}).textContent || "").trim();
                pageStats.push({
                  page: idx,
                  leftover: limitY - contentBottom,
                  labels: labels,
                  overflow: !!hit,
                  essay: isEssay,
                  foot: footTxt,
                  lineH: lineH,
                  gapCss: gapCss,
                  lines: lineNodes.length,
                  limit: limitY - sheetRect.top,
                  contentBottom: contentBottom - sheetRect.top
                });
                if (!hit) return;
                var holder = hit.closest("[data-no]");
                overflow.push({
                  page: idx,
                  no: holder ? Number(holder.getAttribute("data-no")) : 0,
                  sub: hit.classList.contains("sub-part") ? Number(hit.getAttribute("data-sub")) : null,
                  isFirst: nodes[0] === hit,
                  essay: !!(holder && holder.classList.contains("cn-essay-item"))
                });
              });
            } finally { host.remove(); }
            var nonEssay = 0;
            pageStats.forEach(function (st) { if (!st.essay) nonEssay++; });
            return { pages: pages, overflow: overflow, pageStats: pageStats, nonEssay: nonEssay, total: pages.length };
          }
          function isSparse(pageStats) {
            for (var i = 0; i < pageStats.length; i++) {
              var st = pageStats[i];
              if (st.essay) continue;
              var laterNon = pageStats.slice(i + 1).some(function (s) { return !s.essay && ((s.labels || []).length || (s.lines || 0) > 0); });
              var isLastNon = !laterNon;
              if (isLastNon) { if ((st.labels || []).length <= 1 && st.leftover > 200) return true; continue; }
              if ((st.labels || []).length <= 1 && st.leftover > 120) return true;
              if ((st.labels || []).length <= 2 && st.leftover > 220) return true;
              if ((st.labels || []).length <= 3 && st.leftover > 350) return true;
            }
            return false;
          }
          function applyPlanResult(r) {
            sheet.answerLineGap = r.gapPx;
            sheet.layoutPlan = { gapPx: r.gapPx, gapMm: r.gapMm, pageCount: r.pageCount, leftovers: r.leftovers || [], warning: r.warning || "", invalid: false };
            sheet.layoutWarning = r.warning || "";
            var essay = (questions || []).find(function (q) { return /作文|写作/.test(q.qType || ""); });
            if (essay) {
              var prefN = Math.max(1, preferredCols || preferred || 3);
              var pcN = Math.max(1, Number(r.pageCount) || 1);
              if (pcN > prefN) essay.essayStartPage = pcN + 1;
              else essay.essayStartPage = Math.max(Number(essay.essayStartPage) || 0, prefN + 1);
            }
          }
          var apiR = typeof SheetBalanceLayout !== "undefined" ? SheetBalanceLayout : null;
          var preferredCols = Math.max(1, preferred || 3);
          var honorGap = !!sheet._honorLineGap && Number(sheet._honorGapPx != null ? sheet._honorGapPx : sheet.answerLineGap) > 0;
          var honoredGap = honorGap ? Math.max(12, Math.min(40, Number(sheet._honorGapPx != null ? sheet._honorGapPx : sheet.answerLineGap))) : null;
          var gapOrder = [];
          var g0 = honorGap ? honoredGap : (Number(result.gapPx) || (apiR && apiR.LINE_GAP_TARGET_PX) || 29);
          gapOrder.push(g0);
          if (!honorGap) for (var g = 26; g >= 22; g--) if (gapOrder.indexOf(g) < 0) gapOrder.push(g);
          var chosen = null;
          var lastFinal = null;
          for (var pagesWant = preferredCols; pagesWant <= preferredCols + 4 && !chosen; pagesWant++) {
            for (var gi = 0; gi < gapOrder.length && !chosen; gi++) {
              var gap = gapOrder[gi];
              if (pagesWant === preferredCols && gi > 0 && (gap < 22 || gap > 26)) continue;
              var rGap = null;
              if (apiR && apiR.planGlobalLayoutAtGap) {
                rGap = apiR.planGlobalLayoutAtGap(questions, sheet, pagesWant, gap);
              } else if (apiR) {
                var essayTmp = (questions || []).find(function (q) { return /作文|写作/.test(q.qType || ""); });
                if (essayTmp) essayTmp.essayStartPage = pagesWant + 1;
                rGap = apiR.planGlobalLayout(questions, sheet, { preferredNonEssayPages: pagesWant });
                if (rGap && !rGap.invalid) {
                  rGap.gapPx = gap;
                  rGap.gapMm = Math.round((gap / (apiR.PX_PER_MM || (760 / 210))) * 100) / 100;
                }
              }
              if (!rGap || rGap.invalid) continue;
              applyPlanResult(rGap);
              lastFinal = measureFinalPages(questions);
              sheet.layoutPlan.pageCount = lastFinal.nonEssay;
              var essay2 = (questions || []).find(function (q) { return /作文|写作/.test(q.qType || ""); });
              if (essay2) { var prefE = Math.max(1, preferredCols || 3); if (lastFinal.nonEssay > prefE) essay2.essayStartPage = lastFinal.nonEssay + 1; else essay2.essayStartPage = Math.max(Number(essay2.essayStartPage) || 0, prefE + 1); }
              lastFinal = measureFinalPages(questions);
              sheet.layoutPlan.pageCount = lastFinal.nonEssay;
              if (lastFinal.overflow.length) continue;
              if (isSparse(lastFinal.pageStats)) continue;
              chosen = { final: lastFinal };
            }
          }
          if (!chosen) {
            // Add complete columns at min gap; pack by actual column capacities
            if (apiR) {
              for (var extra = Math.max(preferredCols, 3); extra <= 12 && !chosen; extra++) {
                var essayY = (questions || []).find(function (q) { return /作文|写作/.test(q.qType || ""); });
                if (essayY) essayY.essayStartPage = Math.max(Number(essayY.essayStartPage) || 0, preferredCols + 1, extra + 1);
                var rTry = null;
                if (apiR.planGlobalLayoutAtGap) {
                  // Pack by actual column capacities inside atGap
                  rTry = apiR.planGlobalLayoutAtGap(questions, sheet, extra, honorGap ? honoredGap : apiR.LINE_GAP_MIN_PX);
                }
                if ((!rTry || rTry.invalid) && apiR.planGlobalLayout) {
                  rTry = apiR.planGlobalLayout(questions, sheet, { preferredNonEssayPages: extra });
                }
                if (!rTry || rTry.invalid) continue;
                applyPlanResult(rTry);
                // Force min gap for packing density when adding pages
                if (!honorGap) {
                sheet.answerLineGap = apiR.LINE_GAP_MIN_PX;
                sheet.layoutPlan.gapPx = apiR.LINE_GAP_MIN_PX;
                sheet.layoutPlan.gapMm = Math.round((apiR.LINE_GAP_MIN_PX / apiR.PX_PER_MM) * 100) / 100;
                } else {
                  sheet.answerLineGap = honoredGap;
                  sheet.layoutPlan.gapPx = honoredGap;
                }
                lastFinal = measureFinalPages(questions);
                sheet.layoutPlan.pageCount = lastFinal.nonEssay;
                if (essayY) {
                  if (lastFinal.nonEssay > preferredCols) essayY.essayStartPage = lastFinal.nonEssay + 1;
                  else essayY.essayStartPage = Math.max(Number(essayY.essayStartPage) || 0, preferredCols + 1);
                }
                lastFinal = measureFinalPages(questions);
                sheet.layoutPlan.pageCount = lastFinal.nonEssay;
                if ((lastFinal.overflow || []).some(function(o){ return !o.essay; })) continue;
                if (isSparse(lastFinal.pageStats)) continue;
                chosen = { final: lastFinal };
                sheet.layoutPlan.invalid = false;
                sheet.layoutWarning = rTry.warning || "";
                sheet.layoutPlan.warning = sheet.layoutWarning;
              }
            }
            if (!chosen) {
              // Last resort: re-pack with more columns (capacity-aware), no blind half-splits
              if (!lastFinal) { applyPlanResult(result); lastFinal = measureFinalPages(questions); }
              if (apiR) {
                for (var more = Math.max(preferredCols + 1, (lastFinal && lastFinal.nonEssay) || preferredCols); more <= 14 && !chosen; more++) {
                  var rMore = apiR.planGlobalLayoutAtGap
                    ? apiR.planGlobalLayoutAtGap(questions, sheet, more, honorGap ? honoredGap : apiR.LINE_GAP_MIN_PX)
                    : apiR.planGlobalLayout(questions, sheet, { preferredNonEssayPages: more });
                  if (!rMore || rMore.invalid) continue;
                  applyPlanResult(rMore);
                  sheet.answerLineGap = honorGap ? honoredGap : (rMore.gapPx || apiR.LINE_GAP_MIN_PX);
                  if (honorGap && sheet.layoutPlan) sheet.layoutPlan.gapPx = honoredGap;
                  lastFinal = measureFinalPages(questions);
                  sheet.layoutPlan.pageCount = lastFinal.nonEssay;
                  var essayM = (questions || []).find(function (qq) { return /作文|写作/.test(qq.qType || ""); });
                  if (essayM) {
                    if (lastFinal.nonEssay > preferredCols) essayM.essayStartPage = lastFinal.nonEssay + 1;
                    else essayM.essayStartPage = Math.max(Number(essayM.essayStartPage) || 0, preferredCols + 1);
                  }
                  lastFinal = measureFinalPages(questions);
                  sheet.layoutPlan.pageCount = lastFinal.nonEssay;
                  if ((lastFinal.overflow || []).some(function (o) { return !o.essay; })) continue;
                  if (isSparse(lastFinal.pageStats)) continue;
                  chosen = { final: lastFinal };
                  sheet.layoutPlan.invalid = false;
                  sheet.layoutPlan.warning = rMore.warning || "";
                  sheet.layoutWarning = sheet.layoutPlan.warning;
                }
              }
              if (lastFinal && !(lastFinal.overflow || []).some(function (o) { return !o.essay; }) && !isSparse(lastFinal.pageStats)) {
                chosen = { final: lastFinal };
                sheet.layoutPlan.invalid = false;
              } else if (lastFinal && !lastFinal.overflow.length) {
                sheet.layoutPlan.invalid = true;
                sheet.layoutWarning = (sheet.layoutWarning ? sheet.layoutWarning + "；" : "") + "存在过空续页栏，请调整后再导出";
                sheet.layoutPlan.warning = sheet.layoutWarning;
                chosen = { final: lastFinal };
              } else {
                sheet.layoutPlan.pageCount = lastFinal ? lastFinal.nonEssay : sheet.layoutPlan.pageCount;
                sheet.layoutPlan.invalid = true;
                sheet.layoutWarning = (sheet.layoutWarning ? sheet.layoutWarning + "；" : "") + "仍有题区溢出，请增页或减少行数后再导出";
                sheet.layoutPlan.warning = sheet.layoutWarning;
                chosen = { final: lastFinal || { overflow: [], pageStats: [], nonEssay: 0, total: 0 } };
              }
            }
          } else {
            sheet.layoutPlan.invalid = false;
          }
window.__yyjLastWrap = { mode: "global-dom", ok: !sheet.layoutPlan.invalid, overflow: chosen.final.overflow, pages: chosen.final.total, nonEssay: chosen.final.nonEssay, plan: sheet.layoutPlan, pageStats: chosen.final.pageStats };
          if (result.warning && typeof toast === "function" && sheet.layoutPlan.invalid) toast(result.warning, "error");
          return window.__yyjLastWrap;
        }
        for (var iter = 0; iter < 40; iter++) {
          var m2 = measureSheetOverflow(questions);
          var moved = false;
          for (var i = 0; i < m2.overflow.length; i++) {
            var o2 = m2.overflow[i];
            if (o2.essay || o2.isFirst || !o2.no) continue;
            var q2 = questions.find(function (x) { return Number(x.no) === o2.no; });
            if (!q2) continue;
            if (o2.sub != null && o2.sub > 0 && q2.subs && q2.subs[o2.sub]) {
              if (q2.subs[o2.sub].pageBreak) continue;
              q2.subs[o2.sub].pageBreak = true;
            } else {
              if (q2.pageBreak) continue;
              q2.pageBreak = true;
            }
            moved = true;
            break;
          }
          if (!moved) return { iterations: iter, overflow: m2.overflow, pages: m2.pages.length };
        }
        return { iterations: 40 };
      }
      function fetchDocPages(doc) {
        if (doc.pages && doc.pages.length && doc.pages[0] && doc.pages[0].lines) return Promise.resolve(doc.pages);
        return api("/api/documents/" + doc.id + "/analysis").then(function (r) {
          if (!r || !r.ok) throw new Error("无法读取文件内容");
          return r.data.pages || [];
        });
      }
      
      function rebalanceSheetLayout(opts) {
        opts = opts || {};
        if (!sheet || !Array.isArray(sheet.questions) || !sheet.questions.length) return null;
        var honorGap = !!sheet._honorLineGap && Number(sheet.answerLineGap) > 0;
        var keptGap = honorGap ? Number(sheet.answerLineGap) : null;
        if (honorGap) sheet._honorGapPx = keptGap;
        // Do not rewrite imported finalized proofs
        if (sheet.proof && sheet.proof.kind === "final" && !opts.force) return null;
        if (sheet.importedProof && !opts.force) return null;
        var hasPairLayout = !!(sheet.layoutPlan || sheet.designerMode);
        if (!hasPairLayout && !opts.force) return null;
        var wrap = smartWrapQuestions(sheet.questions);
        // 重新分页写回的换页标记要同步到题目表的隐藏字段，否则下一次 liveSheet 收集题目时会被旧值覆盖。
        $("#q-table tbody tr").each(function (i) {
          var q = sheet.questions[i];
          if (!q) return;
          $(this).find(".q-page-break").val(q.pageBreak ? "1" : "0");
          if (q.qType === "解答题" && $(this).find(".q-subs").length) {
            var stored = parseAnswerSubs($(this).find(".q-subs").val());
            var cur = answerSubs(q);
            if (stored.length === cur.length) {
              stored.forEach(function (sub, si) { if (sub) sub.pageBreak = !!(cur[si] && cur[si].pageBreak); });
              $(this).find(".q-subs").val(JSON.stringify(stored));
            }
          }
        });
        if (honorGap) {
          // 右侧栏（底稿或手动）给出的行距优先：重新分页只调整分页，不改行距。
          sheet.answerLineGap = keptGap;
          if (sheet.layoutPlan && !sheet.layoutPlan.invalid) {
            sheet.layoutPlan.gapPx = keptGap;
            var apiH = typeof SheetBalanceLayout !== "undefined" ? SheetBalanceLayout : null;
            if (apiH && apiH.pxToMm) sheet.layoutPlan.gapMm = Math.round(apiH.pxToMm(keptGap) * 100) / 100;
          }
          $("#f-answer-line-gap").val(keptGap);
        }
        if (wrap && wrap.invalid) {
          if (typeof toast === "function") toast(wrap.warning || sheet.layoutWarning || "版面溢出，请调整后再保存/导出", "error");
        }
        return wrap;
      }
      function detectLiveOverflowList() {
        var out = [];
        var hostLive = document.getElementById("sheet-live");
        if (!hostLive) return out;
        var pagesWrap = hostLive.querySelector(".asheet-pages");
        var prevTransform = pagesWrap ? pagesWrap.style.transform : "";
        if (pagesWrap) pagesWrap.style.transform = "none";
        try {
          var pagesLive = hostLive.querySelectorAll(".asheet");
          for (var il = 0; il < pagesLive.length; il++) {
            var pageL = pagesLive[il];
            if (pageL.querySelector(".cn-essay")) continue;
            var footTxt = ((pageL.querySelector(".asheet-foot-page") || {}).textContent || "");
            var m = footTxt.match(/第(\d+)页/);
            var pageNo = m ? Number(m[1]) : il + 1;
            var framesL = pageL.querySelectorAll(".asheet-qframe");
            var frameL = framesL.length ? framesL[framesL.length - 1] : pageL.querySelector(".asheet-answer");
            var footL = pageL.querySelector(".asheet-foot");
            var limitL = frameL ? frameL.getBoundingClientRect().bottom : (footL ? footL.getBoundingClientRect().top : pageL.getBoundingClientRect().bottom);
            if (footL) { var ftL = footL.getBoundingClientRect(); var srL = pageL.getBoundingClientRect(); if (ftL.top > srL.top + srL.height * 0.55) limitL = Math.min(limitL, ftL.top); }
            var nodesL = pageL.querySelectorAll(".sub-part, .sub-item, .blank-item, .choice-item, .sub-lines i");
            var nos = [];
            for (var jl = 0; jl < nodesL.length; jl++) {
              var rl = nodesL[jl].getBoundingClientRect();
              if (rl.height > 0 && rl.bottom > limitL + 0.5) {
                var holder = nodesL[jl].closest("[data-no]");
                var no = holder ? Number(holder.getAttribute("data-no")) : 0;
                if (nos.indexOf(no) < 0) nos.push(no);
              }
            }
            if (nos.length) out.push({ page: pageNo, nos: nos });
          }
        } finally {
          if (pagesWrap) pagesWrap.style.transform = prevTransform;
        }
        return out;
      }
      function plannerOverflowList() {
        var out = [];
        try {
          var host = document.createElement("div");
          host.style.cssText = "position:fixed;left:-100000px;top:0;width:4000px;opacity:0;pointer-events:none;z-index:-1;transform:none;zoom:1;";
          document.body.appendChild(host);
          try {
            var probe = sheet;
            var pages = sheetQuestionPages(sheet.questions || [], probe);
            applySheetPageMetrics(probe);
            pages.forEach(function (pageQs, idx) {
              host.innerHTML = sheetPageHtml(probe, pageQs, idx, pages.length);
              try { fillChineseEssayPages(); } catch (e0) {}
              var sheetEl = host.querySelector(".asheet");
              if (!sheetEl || sheetEl.querySelector(".cn-essay")) return;
              sheetEl.style.transform = "none";
              sheetEl.style.zoom = "1";
              var gap = Number(probe.answerLineGap) || Number(probe.layoutPlan && probe.layoutPlan.gapPx) || 29;
              setPageLineGap(sheetEl, gap);
              void sheetEl.offsetHeight;
              var sheetRect = sheetEl.getBoundingClientRect();
              var footM = sheetEl.querySelector(".asheet-foot");
              var frameM = sheetEl.querySelector(".asheet-qframe") || sheetEl.querySelector(".asheet-answer") || sheetEl.querySelector(".asheet-main");
              var limitY = sheetRect.bottom - 4;
              if (footM) { var ft = footM.getBoundingClientRect(); if (ft.top > sheetRect.top + sheetRect.height * 0.55) limitY = Math.min(limitY, ft.top); }
              if (frameM) { var fr = frameM.getBoundingClientRect(); if (fr.height > sheetRect.height * 0.45) limitY = Math.min(limitY, fr.bottom); }
              var nos = [];
              Array.prototype.forEach.call(sheetEl.querySelectorAll(".sub-part, .sub-item, .blank-item, .choice-item, .sub-lines i, .fill-blank, .fill-extra, .fill-custom, .fill-custom-line, .handwriting-line"), function (el) {
                var r = el.getBoundingClientRect();
                if (!(r.height > 0 && r.bottom > limitY + 1)) return;
                var holder = el.closest("[data-no]");
                var no = holder ? Number(holder.getAttribute("data-no")) : 0;
                if (no > 0 && nos.indexOf(no) < 0) nos.push(no);
              });
              if (nos.length) out.push({ page: idx + 1, nos: nos });
            });
          } finally { host.remove(); }
        } catch (e) { return []; }
        return out;
      }
      function measuredOverflowList() {
        var planned = plannerOverflowList();
        if (planned.length) return planned;
        var lw = window.__yyjLastWrap;
        if (lw && Array.isArray(lw.overflow) && lw.overflow.length) {
          var byPage = {};
          lw.overflow.forEach(function (o) {
            var k = String(o.page);
            if (!byPage[k]) byPage[k] = { page: Number(o.page) + 1, nos: [] };
            if (Number(o.no) > 0 && byPage[k].nos.indexOf(Number(o.no)) < 0) byPage[k].nos.push(Number(o.no));
          });
          var fromWrap = Object.keys(byPage).map(function (k) { return byPage[k]; });
          if (fromWrap.some(function (it) { return it.nos.length; })) return fromWrap;
        }
        try {
          var m = measureSheetOverflow(sheet.questions || []);
          var byPage = {};
          (m && m.overflow || []).forEach(function (o) {
            var k = String(o.page);
            if (!byPage[k]) byPage[k] = { page: Number(o.page) + 1, nos: [] };
            if (byPage[k].nos.indexOf(Number(o.no)) < 0) byPage[k].nos.push(Number(o.no));
          });
          return Object.keys(byPage).map(function (k) { return byPage[k]; });
        } catch (e) { return []; }
      }
      function layoutOverflowText(list) {
        return (list || []).map(function (it) {
          var nos = it.nos.filter(function (n) { return n > 0; });
          return "第" + it.page + "页" + (nos.length ? "第" + nos.join("、") + "题" : "");
        }).join("，");
      }
      function hideLayoutFixBar() { $("#layout-fix-bar").remove(); }
      function showLayoutFixBar(list, retried) {
        hideLayoutFixBar();
        var where = layoutOverflowText(list);
        var invalid = !!(sheet.layoutPlan && sheet.layoutPlan.invalid);
        var stored = String(sheet.layoutWarning || "");
        var msg = (where ? where + "的题区超出答题框" : (stored && !/减少行数/.test(stored) ? stored : "当前排版仍有题区放不下")) + "，已阻止保存/导出。" + (retried ? "已自动重新分页，仍然放不下。" : "") + (where ? "" : "未能定位到具体题目，可尝试下面的调整。");
        var firstNo = 0;
        (list || []).some(function (it) { return it.nos.some(function (n) { if (n > 0) { firstNo = n; return true; } return false; }); });
        var html = '<div class="layout-fix-bar" id="layout-fix-bar" role="alert"><div class="layout-fix-msg">' + escHtml(msg) + '</div>' +
          '<div class="layout-fix-actions">' +
          '<button type="button" class="btn btn-pri btn-xs" id="btn-layout-rebalance">自动重新分页</button>' +
          (firstNo ? '<button type="button" class="btn btn-default btn-xs layout-fix-open" data-no="' + firstNo + '">打开第' + firstNo + '题设置</button>' : "") +
          (sheetCardLayout(sheet.layout) !== "三栏" ? '<button type="button" class="btn btn-default btn-xs" id="btn-layout-three">改为 A3 一面三页并重新分页</button>' : "") +
          '<button type="button" class="btn btn-default btn-xs" id="btn-layout-fix-close">关闭</button>' +
          '</div><div class="muted layout-fix-hint">不会减少答题行数，也不会裁切内容。' + (invalid && sheet.layoutWarning && !/减少行数/.test(sheet.layoutWarning) ? escHtml(sheet.layoutWarning) : "") + '</div></div>';
        $("#sheet-live").before(html);
        toast(msg, "error");
      }
      function tryAutoRebalanceLayout() {
        try { liveSheet(); } catch (e0) {}
        var before = JSON.stringify((sheet.questions || []).map(function (q) { return [q.lineCount, (q.subs || []).map(function (s) { return s.lineCount; })]; }));
        rebalanceSheetLayout({ force: true });
        var after = JSON.stringify((sheet.questions || []).map(function (q) { return [q.lineCount, (q.subs || []).map(function (s) { return s.lineCount; })]; }));
        if (before !== after) window.__yyjRebalanceLineChange = { before: before, after: after };
        $("#sheet-live").html(sheetPreviewHtml(sheet));
        try { fitSheetSpread(); } catch (e1) {}
      }
      function guardExportOrSaveLayoutCore() {
        var hostLive = document.getElementById("sheet-live");
        var liveOverflow = false;
        if (hostLive) {
          var pagesWrap = hostLive.querySelector(".asheet-pages");
          var prevTransform = pagesWrap ? pagesWrap.style.transform : "";
          if (pagesWrap) pagesWrap.style.transform = "none";
          try {
            var pagesLive = hostLive.querySelectorAll(".asheet");
            for (var il = 0; il < pagesLive.length; il++) {
              var pageL = pagesLive[il];
              if (pageL.querySelector(".cn-essay")) continue;
              var framesL = pageL.querySelectorAll(".asheet-qframe");
              var frameL = framesL.length ? framesL[framesL.length - 1] : pageL.querySelector(".asheet-answer");
              var footL = pageL.querySelector(".asheet-foot");
              var limitL = frameL ? frameL.getBoundingClientRect().bottom : (footL ? footL.getBoundingClientRect().top : pageL.getBoundingClientRect().bottom);
              if (footL) { var ftL = footL.getBoundingClientRect(); var srL = pageL.getBoundingClientRect(); if (ftL.top > srL.top + srL.height * 0.55) limitL = Math.min(limitL, ftL.top); }
              var nodesL = pageL.querySelectorAll(".sub-part, .sub-item, .blank-item, .choice-item, .sub-lines i");
              for (var jl = 0; jl < nodesL.length; jl++) {
                var rl = nodesL[jl].getBoundingClientRect();
                if (rl.height > 0 && rl.bottom > limitL + 0.5) { liveOverflow = true; break; }
              }
              if (liveOverflow) break;
            }
          } finally {
            if (pagesWrap) pagesWrap.style.transform = prevTransform;
          }
        }
        if (liveOverflow) {
          if (sheet && sheet.layoutPlan) {
            sheet.layoutPlan.invalid = true;
            sheet.layoutWarning = sheet.layoutWarning || "仍有题区溢出，请增页或减少行数后再导出";
            sheet.layoutPlan.warning = sheet.layoutWarning;
          }
          toast(sheet && sheet.layoutWarning ? sheet.layoutWarning : "当前排版存在溢出，已阻止导出/保存。请增页、换纸或调整行数。", "error");
          return false;
        }
        if (sheet && sheet.layoutPlan && sheet.layoutPlan.invalid) {
          toast(sheet.layoutWarning || "当前排版存在溢出，已阻止导出/保存。请增页、换纸或调整行数。", "error");
          return false;
        }var host = document.getElementById("sheet-live");
        if (host) {
          var pages = host.querySelectorAll(".asheet");
          for (var i = 0; i < pages.length; i++) {
            var page = pages[i];
            if (page.querySelector(".cn-essay")) continue;
            var foot = page.querySelector(".asheet-foot");
            var limit = foot ? foot.getBoundingClientRect().top : page.getBoundingClientRect().bottom;
            var nodes = page.querySelectorAll(".sub-part, .sub-item, .blank-item, .choice-item");
            for (var j = 0; j < nodes.length; j++) {
              var r = nodes[j].getBoundingClientRect();
              if (r.height > 0 && r.bottom > limit + 1) {
                toast("第" + (i + 1) + "栏题区溢出页脚，已阻止导出。请调整行数或换纸后重试。", "error");
                return false;
              }
            }
          }
        }
        return true;
      }
      function guardExportOrSaveLayout() {
        var list = detectLiveOverflowList();
        var invalid = !!(sheet && sheet.layoutPlan && sheet.layoutPlan.invalid);
        if (!list.length && !invalid) {
          var ok = guardExportOrSaveLayoutCore();
          if (ok) hideLayoutFixBar();
          return ok;
        }
        tryAutoRebalanceLayout();
        list = detectLiveOverflowList();
        invalid = !!(sheet && sheet.layoutPlan && sheet.layoutPlan.invalid);
        if (!list.length && !invalid) {
          var ok2 = guardExportOrSaveLayoutCore();
          if (ok2) {
            hideLayoutFixBar();
            toast("检测到题区溢出，已自动重新分页");
          }
          return ok2;
        }
        if (!list.length) list = measuredOverflowList();
        showLayoutFixBar(list, true);
        return false;
      }
      $(document).off("click.yyjLayoutFix").on("click.yyjLayoutFix", "#btn-layout-rebalance", function () {
        tryAutoRebalanceLayout();
        var list = detectLiveOverflowList();
        if (!list.length && !(sheet.layoutPlan && sheet.layoutPlan.invalid) && guardExportOrSaveLayoutCore()) { hideLayoutFixBar(); toast("已重新分页，题区已放下，可以保存或导出"); }
        else { if (!list.length) list = measuredOverflowList(); showLayoutFixBar(list, true); }
      }).on("click.yyjLayoutFix", "#btn-layout-three", function () {
        sheet.paperSize = "A3";
        sheet.layout = "三栏";
        sheet.landscape = true;
        $("#f-sheet-paper").val("A3");
        $("input[name=sheetCardLayout][value='三栏']").prop("checked", true);
        tryAutoRebalanceLayout();
        var list = detectLiveOverflowList();
        if (!list.length && !(sheet.layoutPlan && sheet.layoutPlan.invalid) && guardExportOrSaveLayoutCore()) { hideLayoutFixBar(); toast("已改为 A3 一面三页并重新分页，可以保存或导出"); }
        else { if (!list.length) list = measuredOverflowList(); showLayoutFixBar(list, true); }
      }).on("click.yyjLayoutFix", ".layout-fix-open", function () {
        var no = Number($(this).attr("data-no"));
        openQuestionSettingsByNo(no);
      }).on("click.yyjLayoutFix", "#btn-layout-fix-close", function () { hideLayoutFixBar(); });
      function generationReportKey() { return "yyj-gen-report-" + id; }
      function buildGenerationReportHtml() {
        var qs = sheet.questions || [];
        if (!qs.length) return "";
        var pages = [];
        try { pages = sheetQuestionPages(qs, sheet) || []; } catch (e) { pages = []; }
        var pageOf = {};
        pages.forEach(function (pq, pi) {
          (pq || []).forEach(function (q) {
            var no = Number(q.no);
            if (!pageOf[no]) pageOf[no] = [];
            if (pageOf[no].indexOf(pi + 1) < 0) pageOf[no].push(pi + 1);
          });
        });
        var counts = {};
        qs.forEach(function (q) { var k = q.qType || q.type || "其他"; counts[k] = (counts[k] || 0) + 1; });
        var typeText = Object.keys(counts).map(function (k) { return k + " " + counts[k] + " 题"; }).join("，");
        var doubts = 0;
        var rows = qs.map(function (q) {
          var kind = q.qType || "";
          var detail = "";
          var doubt = "";
          if (kind === "选择题" || kind === "判断题") {
            detail = (q.choiceMode || "") + "，" + (q.optionCount || "") + " 个选项";
          } else if (kind === "填空题") {
            var parts = Array.isArray(q.fillParts) ? q.fillParts : [];
            if (q.fillCustom && parts.length) {
              detail = parts.map(function (p) {
                return (p.prefix ? "「" + p.prefix + "」" : "无前缀") + " " + (Number(p.blanks) || 1) + " 空 " + (p.blankStyle === "方格" || p.blankStyle === "方块" ? "方格" : "横线");
              }).join("；");
              if (parts.some(function (p) { return !String(p.prefix || "").trim(); })) doubt = "有空没有前缀，请核对答案格式";
            } else {
              detail = (Number(q.blankCount) || 1) + " 空";
            }
          } else if (/作文|写作/.test(kind)) {
            detail = (Number(q.lineCount) || 0) + " 行" + (Array.isArray(q.essayPageCols) && q.essayPageCols.length ? "，每行 " + q.essayPageCols.join("/") + " 格" : "");
            var ps = pageOf[Number(q.no)] || [];
            if (sheet.subjectName === "语文" && ps.length && ps[0] < 4) doubt = "作文从第 " + ps[0] + " 页开始，早于第 4 页";
          } else {
            var subs = Array.isArray(q.subs) ? q.subs : [];
            if (subs.length) {
              detail = subs.map(function (s) { return (s.no || "") + " " + (Number(s.lineCount) || 0) + " 行"; }).join("，");
              if (subs.some(function (s) { return !(Number(s.lineCount) > 1); })) doubt = "有小题只有 1 行，请核对答案长度";
            } else {
              detail = (Number(q.lineCount) || 0) + " 行";
              if (!(Number(q.lineCount) > 1)) doubt = "只有 1 行，请核对答案长度";
            }
          }
          var pg = pageOf[Number(q.no)] || [];
          var pgText = pg.length ? ("第 " + pg.join("、") + " 页" + (pg.length > 1 ? "（跨页）" : "")) : "";
          if (doubt) doubts++;
          return '<tr class="' + (doubt ? "gen-report-doubt" : "") + '"><td><button type="button" class="btn btn-link btn-xs gen-report-open" data-no="' + escAttr(q.no) + '">第' + escHtml(q.no) + "题</button></td><td>" + escHtml(kind) + "</td><td>" + escHtml(detail) + "</td><td>" + escHtml(pgText) + "</td><td>" + (doubt ? "⚠ " + escHtml(doubt) : "") + "</td></tr>";
        }).join("");
        var breaks = [];
        pages.forEach(function (pq, pi) {
          if (pi === 0 || !pq || !pq.length) return;
          var first = pq[0];
          breaks.push("第 " + (pi + 1) + " 页从第 " + first.no + " 题" + (first.pageContinued || first._continued || first.continued ? "（续）" : "") + "开始");
        });
        var plan = sheet.layoutPlan || {};
        var warn = plan.invalid ? (sheet.layoutWarning || plan.warning || "版面仍有溢出") : "";
        return '<div class="gen-report" id="gen-report">' +
          '<div class="gen-report-head"><b>生成检查</b><span class="muted">共 ' + qs.length + " 题，" + pages.length + " 页；" + escHtml(typeText) + (doubts ? "；<span class=\"gen-report-doubt-count\">" + doubts + " 处待核对</span>" : "；未发现疑问") + '</span>' +
          '<button type="button" class="btn btn-default btn-xs" id="btn-gen-report-toggle">收起</button><button type="button" class="btn btn-default btn-xs" id="btn-gen-report-close" title="关闭检查结果">×</button></div>' +
          '<div class="gen-report-body">' +
          (warn ? '<div class="gen-report-warn">' + escHtml(warn) + "</div>" : "") +
          '<div class="gen-report-breaks">换页：' + escHtml(breaks.join("；") || "无") + "</div>" +
          '<table class="gen-report-table"><thead><tr><th>题号</th><th>题型</th><th>行数 / 填空格式</th><th>所在页</th><th>疑问</th></tr></thead><tbody>' + rows + "</tbody></table>" +
          '<div class="muted gen-report-hint">点击题号可打开该题设置。此面板不影响编辑。</div>' +
          "</div></div>";
      }
      function showGenerationReport(force) {
        var flag = null;
        try { flag = sessionStorage.getItem(generationReportKey()); } catch (e) {}
        if (!force && flag !== "1") { $("#btn-gen-report-show").toggle(flag === "0"); return; }
        $("#gen-report").remove();
        var html = buildGenerationReportHtml();
        if (!html) return;
        $("#sheet-live").before(html);
        try { sessionStorage.setItem(generationReportKey(), "1"); } catch (e2) {}
        $("#btn-gen-report-show").hide();
      }
      function styleTemplateSelectHtml(sheet) {
        var lib = typeof window !== "undefined" ? window.SheetStyleTemplates : null;
        var current = sheet && sheet.styleTemplateKey ? String(sheet.styleTemplateKey) : "";
        var html = '<option value=""' + (current ? "" : " selected") + ">不套用（保持当前样式）</option>";
        if (!lib) return html;
        html += '<option value="shared"' + (current === "shared" ? " selected" : "") + ">" + escHtml(lib.sharedName || "学校通用外观") + "</option>";
        var by = lib.bySubject || {};
        Object.keys(by).forEach(function (k) {
          html += '<option value="' + escAttr(k) + '"' + (current === k ? " selected" : "") + ">" + escHtml(k + "：" + (by[k].name || k)) + "</option>";
        });
        return html;
      }
      function syncStyleControlsFromSheet() {
        $("#f-fill-area-style").val(fillAreaStyleValue(sheet));
        $("#f-corner-mark").val(cornerMarkName(sheet.cornerMark));
        $("#f-corner-count").val(cornerMarkCount(sheet));
        $("#f-digits").val(sheet.examNoDigits || 8);
        $("#f-red").prop("checked", !!sheet.redCard);
        $("#f-vert").prop("checked", sheet.verticalObj !== false);
        $("#f-ab").prop("checked", !!sheet.abPaper);
        $("input[name=sheetColor][value='" + sheetColorName(sheet.sheetColor) + "']").prop("checked", true);
        $("input[name=fillStyle][value='" + sheetFillStyle(sheet) + "']").prop("checked", true);
        $("#f-choice-gap").val(choiceGapPx(sheet.choiceGap));
        $("#f-choice-option-vgap").val(freeNum(sheet.choiceOptionVGap, 0));
        $("#f-choice-item-gap").val(choiceItemPos(sheet.choiceItemGap));
        $("#f-choice-item-vgap").val(freeNum(sheet.choiceItemVGap, 0));
        $("#f-answer-line-style").val(answerLineStyle(sheet.answerLineStyle));
        if ($("#f-answer-line-gap").length) $("#f-answer-line-gap").val(clampNum(sheet.answerLineGap, 12, 40, 18));
        $("#btn-page-fill").toggleClass("on", sheetPageFill(sheet.pageFill)).attr("aria-pressed", sheetPageFill(sheet.pageFill) ? "true" : "false");
        $("#f-page-gap").val(clampNum(sheet.pageGap, 0, 200, 16));
        var axis = sheet.pageMarginAxis === "垂直" ? "垂直" : "水平";
        $("#f-page-margin-axis").val(axis);
        $("#f-page-margin").val(pageMarginValue(sheet, axis));
        $("#f-sheet-paper").val(sheetPaperName(sheet.paperSize));
        $("input[name=sheetCardLayout][value='" + sheetCardLayout(sheet.layout) + "']").prop("checked", true);
      }
      function applyStyleTemplateChoice(key) {
        if (!key) { sheet.styleTemplateKey = ""; return false; }
        var tpl = key === "shared" ? resolveSheetStyleTemplate("", "__shared__") : resolveSheetStyleTemplate(key);
        if (key === "shared" && tpl) { tpl = { key: "shared", own: false, name: tpl.name, appearance: (window.SheetStyleTemplates || {}).shared, paper: null, essay: null }; }
        if (!tpl || (key !== "shared" && !tpl.own)) return false;
        applySheetStyleTemplate(sheet, tpl);
        if (tpl.essay) { applyEssayStyleTemplate(sheet.questions, tpl); syncEssayTemplateInputs(sheet.questions); }
        sheet.styleTemplateKey = key;
        sheet.answerLineGapManual = false;
        sheet._honorLineGap = true;
        if (sheet.layoutPlan && Number(sheet.answerLineGap) > 0) sheet.layoutPlan.gapPx = Number(sheet.answerLineGap);
        syncStyleControlsFromSheet();
        return true;
      }
      function resolveSheetStyleTemplate(subjectName, templateKey) {
        var lib = typeof window !== "undefined" ? window.SheetStyleTemplates : null;
        if (!lib || !lib.shared) return null;
        var key = templateKey || subjectName || "";
        var own = lib.bySubject && Object.prototype.hasOwnProperty.call(lib.bySubject, key) ? lib.bySubject[key] : null;
        if (own) {
          return { key: key, own: true, name: own.name || key, appearance: own.appearance || lib.shared, paper: own.paper || null, essay: own.essay || null };
        }
        return { key: "shared", own: false, name: lib.sharedName || "学校通用外观", appearance: lib.shared, paper: null, essay: null };
      }
      function applySheetStyleTemplate(target, tpl) {
        if (!target || !tpl || !tpl.appearance) return target;
        var ap = tpl.appearance;
        Object.keys(ap).forEach(function (k) {
          var v = ap[k];
          target[k] = Array.isArray(v) ? v.slice() : v;
        });
        if (tpl.paper) {
          if (tpl.paper.paperSize) target.paperSize = tpl.paper.paperSize;
          if (tpl.paper.layout) target.layout = tpl.paper.layout;
          if (tpl.paper.landscape != null) target.landscape = !!tpl.paper.landscape;
        }
        return target;
      }
      function syncEssayTemplateInputs(questions) {
        // 题目表里的隐藏字段会被 liveSheet 重新收集，模板写入的作文格子参数要同步到表里，否则会被旧值覆盖
        $("#q-table tbody tr").each(function (i) {
          var q = questions && questions[i];
          if (!q || !/作文|写作/.test(q.qType || "")) return;
          if (q.lineCount != null) $(this).find(".q-lines").val(q.lineCount);
          if (q.itemCols != null) $(this).find(".q-item-cols").val(q.itemCols);
          if (Array.isArray(q.essayPageCols)) $(this).find(".q-essay-page-cols").val(JSON.stringify(q.essayPageCols));
          if (q.essayStartPage != null) $(this).find(".q-essay-start").val(q.essayStartPage);
        });
      }
      function applyEssayStyleTemplate(questions, tpl) {
        if (!tpl || !tpl.essay) return;
        var es = tpl.essay;
        (questions || []).forEach(function (q) {
          if (!/作文|写作/.test(q.qType || "")) return;
          if (Number(es.lineCount) > 0) q.lineCount = Number(es.lineCount);
          if (Number(es.itemCols) > 0) q.itemCols = Number(es.itemCols);
          if (Array.isArray(es.essayPageCols)) q.essayPageCols = es.essayPageCols.slice();
          if (Number(es.essayStartPage) > 0) q.essayStartPage = Number(es.essayStartPage);
        });
      }
      var STYLE_TEMPLATE_FIELDS = ["headerStyle", "examNoMode", "examNoDigits", "cornerMark", "cornerMarkCount", "pageGap", "pageMargin", "pageMarginH", "pageMarginV", "pageMarginAxis", "choiceGap", "choiceOptionVGap", "choiceItemGap", "choiceItemVGap", "answerLineGap", "answerLineStyle", "fillStyle", "sheetColor", "redCard", "verticalObj", "abPaper", "pageFill"];
      function fillFirstSideThirdColumnWriting(questions) {
        if (!sheet || String(sheet.subjectName || "") !== "语文") return null;
        if (String(sheet.layout || "") !== "三栏") return null;
        if (!Array.isArray(questions) || !questions.length) return null;
        var targetRemain = 36;
        var minRemain = 22;
        function snapshot() {
          return questions.map(function (q) {
            return {
              lineCount: q.lineCount,
              extras: (q.fillParts || []).map(function (p) { return Number(p && p.extraLines) || 0; }),
              subs: (q.subs || []).map(function (s) { return s.lineCount; })
            };
          });
        }
        function restore(snap) {
          questions.forEach(function (q, i) {
            q.lineCount = snap[i].lineCount;
            (q.fillParts || []).forEach(function (p, j) { if (p) p.extraLines = snap[i].extras[j] || 0; });
            (q.subs || []).forEach(function (s, j) { s.lineCount = snap[i].subs[j]; });
          });
        }
        function measureCol3() {
          var probe = Object.assign({}, sheet, { questions: questions });
          var pages = sheetQuestionPages(questions, probe);
          var host = document.createElement("div");
          host.style.cssText = "position:fixed;left:-100000px;top:0;width:4000px;opacity:0;pointer-events:none;z-index:-1;transform:none;zoom:1;";
          document.body.appendChild(host);
          try {
            applySheetPageMetrics(probe);
            if (pages.length < 3) return null;
            var idx = 2;
            host.innerHTML = sheetPageHtml(probe, pages[idx], idx, pages.length);
            var sheetEl = host.querySelector(".asheet");
            if (!sheetEl || sheetEl.querySelector(".cn-essay")) return null;
            sheetEl.style.transform = "none";
            sheetEl.style.zoom = "1";
            try { fillSheetPage(sheetEl); } catch (eFill) {}
            var pr = sheetEl.getBoundingClientRect();
            var frame = sheetEl.querySelector(".asheet-qframe") || sheetEl.querySelector(".asheet-answer");
            var footEl = sheetEl.querySelector(".asheet-foot");
            var limit = pr.bottom - 4;
            if (footEl) {
              var ft = footEl.getBoundingClientRect();
              if (ft.top > pr.top + pr.height * 0.55) limit = Math.min(limit, ft.top);
            }
            if (frame) {
              var fr = frame.getBoundingClientRect();
              
            }
            var nodes = Array.prototype.slice.call(sheetEl.querySelectorAll(".fill-blank, .fill-extra, .sub-lines i, .handwriting-line"));
            var contentBottom = pr.top;
            var overflow = false;
            var lineH = 0;
            nodes.forEach(function (el) {
              var r = el.getBoundingClientRect();
              if (r.height > 0) {
                contentBottom = Math.max(contentBottom, r.bottom);
                if (!lineH) lineH = r.height;
                if (r.bottom > limit + 1) overflow = true;
              }
            });
            var nos = [];
            (pages[idx] || []).forEach(function (q) { if (q && q.no != null && nos.indexOf(Number(q.no)) < 0) nos.push(Number(q.no)); });
            return {
              leftover: limit - contentBottom,
              overflow: overflow,
              lineH: lineH || 32,
              gap: parseFloat(getComputedStyle(sheetEl).getPropertyValue("--answer-line-gap")) || 0,
              nos: nos,
              pageCount: pages.length
            };
          } finally {
            host.remove();
          }
        }
        var before = measureCol3();
        if (!before || before.overflow) return { before: before, added: 0 };
        if (before.leftover <= targetRemain + 8) return { before: before, added: 0 };
        function lastWritable() {
          var nos = before.nos || [];
          for (var i = nos.length - 1; i >= 0; i--) {
            var q = null;
            for (var qi = 0; qi < questions.length; qi++) if (Number(questions[qi].no) === nos[i]) q = questions[qi];
            if (!q || /作文|写作/.test(q.qType || "")) continue;
            if ((q.qType === "填空题" || q.fillCustom) && Array.isArray(q.fillParts) && q.fillParts.length) {
              for (var p = q.fillParts.length - 1; p >= 0; p--) {
                var part = q.fillParts[p];
                if (part && part.blankStyle !== "方格") return { kind: "fill", q: q, part: part };
              }
            }
            if (q.qType === "解答题") {
              if (Array.isArray(q.subs) && q.subs.length) return { kind: "sub", q: q, sub: q.subs[q.subs.length - 1] };
              return { kind: "solution", q: q };
            }
          }
          return null;
        }
        var target = lastWritable();
        if (!target) return { before: before, added: 0, reason: "no writable" };
        var added = 0;
        var guard = 0;
        while (guard++ < 16) {
          var cur = measureCol3();
          if (!cur || cur.overflow) break;
          var step = Math.max(18, cur.lineH || 32);
          if (cur.leftover <= targetRemain) break;
          if (cur.leftover - step < minRemain) break;
          var snap = snapshot();
          if (target.kind === "fill") {
            var ex = Number(target.part.extraLines) || 0;
            if (ex >= 12) break;
            target.part.extraLines = ex + 1;
          } else if (target.kind === "sub") {
            target.sub.lineCount = (Number(target.sub.lineCount) || 0) + 1;
          } else {
            target.q.lineCount = (Number(target.q.lineCount) || 0) + 1;
          }
          var after = measureCol3();
          var moved = !after || after.pageCount !== before.pageCount || (after.nos || []).join(",") !== (before.nos || []).join(",");
          if (!after || after.overflow || moved || after.leftover < minRemain) {
            restore(snap);
            break;
          }
          added++;
        }
        var done = measureCol3();
        return { before: before, after: done, added: added, targetNo: target.q.no, kind: target.kind };
      }
      function generateFromPair() {
        if (!pairState || !pairState.paper) return toast("请先通过「导入试卷和答题卡」上传试卷和答案", "error");
        if (!pairState.answer) return toast("上传试卷需要配合答案一起上传，请先上传答案", "error");
        var btn = $("#btn-generate-sheet").prop("disabled", true);
        toast("正在根据试卷和答案生成答题卡…");
        var paperPages, answerPages;
        Promise.all([fetchDocPages(pairState.paper), fetchDocPages(pairState.answer)]).then(function (res) {
          paperPages = res[0];
          answerPages = res[1];
          var plan = SheetStudio.importPlan({ pages: paperPages }, "source");
          if (!plan.questions.length) throw new Error("没有从试卷中识别出题号");
          var styleTpl = resolveSheetStyleTemplate(sheet.subjectName);
          applySheetStyleTemplate(sheet, styleTpl);
          var hasEssayHint = sheet.subjectName === "语文";
          if (hasEssayHint) {
            sheet.paperSize = "A3";
            sheet.layout = "三栏";
            sheet.landscape = true;
          }
          // 行数估算沿用上一版生成所用的栏宽，避免已经是一面三页时再次生成把第17-22题挤到下一页。
          var yyjEstimateLayout = sheet.layout;
          if (sheet.subjectName === "语文" && String(sheet.layout || "") === "三栏") sheet.layout = "两栏";
          var questions = buildSheetFromPaperAndAnswers(plan, answerPages);
          sheet.layout = yyjEstimateLayout;
          var hasEssay = questions.some(function (q) { return /作文|写作/.test(q.qType || ""); });
          if (hasEssay && sheet.subjectName === "语文") {
            sheet.paperSize = "A3";
            sheet.layout = "三栏";
            sheet.landscape = true;
          }
          applySheetStyleTemplate(sheet, styleTpl);
          applyEssayStyleTemplate(questions, styleTpl);
          sheet.questions = questions;
          sheet.designerMode = true;
          var wrap = smartWrapQuestions(questions);
          if (wrap && wrap.invalid) throw new Error(wrap.warning || sheet.layoutWarning || "版面无法完整排下，已取消生成");
          window.__yyjLastWrap = wrap;
          window.__yyjCol3Fill = fillFirstSideThirdColumnWriting(questions);
          var body = {
            revision: sheet.revision || 0,
            draftVersion: sheet.draftVersion || 0,
            name: sheet.name,
            questions: questions,
            inserts: [],
            background: null,
            proof: null,
            source: pairState.paper.id,
            designerMode: true,
            autoFill: false,
            fillId: null,
            paperSize: sheet.paperSize,
            layout: sheet.layout,
            landscape: !!sheet.landscape,
            answerLineGap: sheet.answerLineGap,
            layoutPlan: sheet.layoutPlan || null,
            layoutWarning: sheet.layoutWarning || ""
          };
          if (styleTpl) {
            STYLE_TEMPLATE_FIELDS.forEach(function (k) {
              if (sheet[k] !== undefined) body[k] = sheet[k];
            });
          }
          return api("/api/sheets/" + id, { method: "PUT", body: body });
        }).then(function (r) {
          if (r && r.ok === false) throw new Error(r.message || "保存生成结果失败");
          pairState.generated = true;
          savePairState();
          try { sessionStorage.setItem("yyj-gen-report-" + id, "1"); } catch (eRep) {}
          location.reload();
        }).catch(function (e) {
          btn.prop("disabled", false);
          toast(e.message || "生成失败", "error");
        });
      }
      $("#btn-import-source").off("click").on("click", function () { openPairDialog(); });
      $("#btn-generate-sheet").on("click", function () { generateFromPair(); });
      $(document).off("click.yyjSourcePane").on("click.yyjSourcePane", "#btn-source-collapse, #btn-source-expand", function () {
        if (!pairState) return;
        pairState.collapsed = !pairState.collapsed;
        savePairState();
        renderSourcePane();
      });
      pairState = loadPairState();
      if (pairState) renderSourcePane();
      showGenerationReport(false);
      $(document).off("click.yyjGenReport").on("click.yyjGenReport", "#btn-gen-report-close", function () {
        $("#gen-report").remove();
        try { sessionStorage.setItem(generationReportKey(), "0"); } catch (e) {}
      }).on("click.yyjGenReport", "#btn-gen-report-toggle", function () {
        var body = $("#gen-report .gen-report-body");
        var hidden = body.is(":visible");
        body.toggle(!hidden);
        $(this).text(hidden ? "展开" : "收起");
      }).on("click.yyjGenReport", ".gen-report-open", function () {
        var no = Number($(this).attr("data-no"));
        if (!openQuestionSettingsByNo(no)) toast("没有找到第" + no + "题", "error");
      });
      // ===== end 导入试卷和答题卡 =====

      window.__yyjSheet = sheet;
      window.__yyjRebalance = rebalanceSheetLayout;
      window.__yyjLiveSheet = liveSheet;
      liveSheet();
      if (bootArg && bootArg.openAdd) $("#btn-add-new-question").trigger("click");

    });
  }

  function open(sheet, boot, apiFn, toastFn, options) {
    SheetDesigner._api = apiFn;
    SheetDesigner._toast = toastFn;
    return renderSheetEdit(sheet.id, sheet, options || {});
  }
  return { open: open };
})();
