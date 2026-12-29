/* SheetBalanceLayout: physical mm gaps, handwriting lines, global breaks, same-question continuation. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.SheetBalanceLayout = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var PX_PER_MM = 760 / 210;
  var LINE_GAP_TARGET_MM = 8;
  var LINE_GAP_MIN_MM = 6;
  var LINE_GAP_MAX_MM = 9;
  var FILL_ITEM_GAP_MAX_MM = 6;
  var SECTION_GAP_MM = 2.8;
  var HANDWRITE_CHAR_MM = 3.4;
  var HANDWRITE_MARGIN = 1.4;
  var SOLUTION_LINES_MAX = 200; // do not silently drop necessary answer lines

  function mmToPx(mm) { return mm * PX_PER_MM; }
  function pxToMm(px) { return px / PX_PER_MM; }
  function roundPx(mm) { return Math.round(mmToPx(mm)); }
  function clamp(n, lo, hi, fallback) {
    n = Number(n);
    if (!isFinite(n)) n = fallback;
    return Math.max(lo, Math.min(hi, n));
  }

  var LINE_GAP_TARGET_PX = roundPx(LINE_GAP_TARGET_MM);
  var LINE_GAP_MIN_PX = Math.ceil(mmToPx(LINE_GAP_MIN_MM));
  var LINE_GAP_MAX_PX = Math.floor(mmToPx(LINE_GAP_MAX_MM));
  var FILL_ITEM_GAP_MAX_PX = roundPx(FILL_ITEM_GAP_MAX_MM);

  /** Prefer sheet.answerLineGap when set (school template / 紧凑). */
  function preferredGapPx(sheet) {
    var n = Number(sheet && sheet.answerLineGap);
    if (isFinite(n) && n > 0) return Math.max(12, Math.min(40, Math.round(n)));
    return LINE_GAP_TARGET_PX;
  }
  function gapBounds(sheet) {
    var pref = preferredGapPx(sheet);
    var compact = !!(sheet && String(sheet.answerLineStyle || "") === "紧凑");
    var explicit = isFinite(Number(sheet && sheet.answerLineGap)) && Number(sheet.answerLineGap) > 0;
    if (compact || (explicit && pref < LINE_GAP_TARGET_PX)) {
      // Keep template spacing: do not stretch up to 8–9mm just to fill leftovers.
      return { pref: pref, min: Math.min(LINE_GAP_MIN_PX, pref), max: pref };
    }
    return { pref: LINE_GAP_TARGET_PX, min: LINE_GAP_MIN_PX, max: LINE_GAP_MAX_PX };
  }
  function clampPlanGap(gapPx, sheet) {
    if (sheet && sheet._honorLineGap) {
      var fixed = Number(gapPx);
      if (isFinite(fixed) && fixed > 0) return Math.max(12, Math.min(40, fixed));
    }
    var b = gapBounds(sheet);
    return clamp(gapPx, b.min, b.max, b.pref);
  }

  function paperPanels(paperSize, layout) {
    var paper = String(paperSize || "A4");
    var lay = String(layout || "");
    if (paper === "A3" || paper === "8K") return /三栏|三页/.test(lay) ? 3 : 2;
    return 1;
  }

  function panelWidthPx(paperSize, layout) {
    var paper = String(paperSize || "A4");
    var panels = paperPanels(paper, layout);
    var mmW = 210;
    if (paper === "A3") mmW = 420;
    else if (paper === "8K") mmW = 390;
    else if (paper === "B4") mmW = 257;
    else if (paper === "B5") mmW = 182;
    return Math.round((mmW / panels) * PX_PER_MM);
  }

  function sheetPads(sheet) {
    var paper = String((sheet && sheet.paperSize) || "A4");
    var mmH = paper === "B4" ? 364 : paper === "B5" ? 257 : paper === "8K" ? 270 : 297;
    var height = Math.round(mmH * PX_PER_MM);
    var padTop = Math.max(28, Math.round(50 * height / 1075));
    var padX = 6;
    var padBottom = Math.max(36, Math.round(68 * height / 1075));
    function margin(v, fallback) {
      if (v === undefined || v === null || v === "") return fallback;
      var n = Number(v);
      return isFinite(n) ? Math.max(0, Math.min(120, n)) : fallback;
    }
    // Prefer pageMarginH / pageMarginV; fall back to legacy pageMargin + axis
    if (sheet && sheet.pageMarginH !== undefined && sheet.pageMarginH !== null && sheet.pageMarginH !== "") {
      padX = margin(sheet.pageMarginH, padX);
    } else if (sheet && sheet.pageMarginAxis === "水平" && sheet.pageMargin != null && sheet.pageMargin !== "") {
      padX = margin(sheet.pageMargin, padX);
    }
    if (sheet && sheet.pageMarginV !== undefined && sheet.pageMarginV !== null && sheet.pageMarginV !== "") {
      padTop = margin(sheet.pageMarginV, padTop);
      padBottom = margin(sheet.pageMarginV, padBottom);
    } else if (sheet && sheet.pageMarginAxis === "垂直" && sheet.pageMargin != null && sheet.pageMargin !== "") {
      padTop = margin(sheet.pageMargin, padTop);
      padBottom = margin(sheet.pageMargin, padBottom);
    }
    return { padTop: padTop, padX: padX, padBottom: padBottom, height: height, width: panelWidthPx(sheet && sheet.paperSize, sheet && sheet.layout) };
  }

  function contentWidthPx(sheet) {
    var pads = sheetPads(sheet);
    var frame = 18;
    var gutter = 42;
    return Math.max(120, pads.width - pads.padX * 2 - frame - gutter);
  }

  function charsPerHandwritingLine(sheet) {
    var width = contentWidthPx(sheet);
    var charPx = mmToPx(HANDWRITE_CHAR_MM);
    return Math.max(12, Math.floor(width / charPx));
  }

  function mergeAnswerSoftWraps(lines) {
    var out = [];
    (lines || []).forEach(function (raw) {
      var t = String(raw || "").replace(/\s+/g, " ").trim();
      if (!t) {
        if (out.length && out[out.length - 1] !== "") out.push("");
        return;
      }
      var structural = /^(?:[(（]\d{1,2}[)）]|[①②③④⑤⑥⑦⑧⑨⑩]|示例[一二三四五六七八九十\d]|评分|【|改为|句\s*[①②③④⑤⑥⑦⑧⑨⑩\d]|参考答案)/.test(t);
      var prev = out.length ? out[out.length - 1] : null;
      var prevEnds = prev != null && prev !== "" && /(?:[。！？；：…]|[.!?;:])$/.test(prev);
      var prevStructuralEnd = prev != null && /改为\s*$/.test(prev);
      if (prev != null && prev !== "" && !structural && !prevEnds && !prevStructuralEnd && !/^\d{1,3}\s*[.．、]/.test(t)) {
        out[out.length - 1] = prev + t;
      } else out.push(t);
    });
    return out.filter(function (x, i, arr) { return x !== "" || (i > 0 && i < arr.length - 1); });
  }

  function estimateHandwritingLines(lines, charsPerLine) {
    var cpl = Math.max(8, Number(charsPerLine) || 28);
    var merged = mergeAnswerSoftWraps(lines);
    var n = 0;
    merged.forEach(function (para) {
      if (!para) { n += 1; return; }
      var len = String(para).replace(/\s+/g, "").length;
      n += Math.max(1, Math.ceil(len / cpl));
    });
    return Math.max(1, Math.ceil(n * HANDWRITE_MARGIN));
  }

  function estimateAnswerLines(lines, charsPerLine) {
    return estimateHandwritingLines(lines, charsPerLine);
  }

  function solutionLinesFor(lines, sheet, score) {
    var cpl = charsPerHandwritingLine(sheet || {});
    var n = estimateHandwritingLines(lines, cpl);
    var sc = Number(score);
    if (!isFinite(sc) || sc <= 0) sc = Number(sheet && sheet._lineScoreHint) || 0;
    if (sc > 0) {
      // Student writing needs more room than the printed answer key.
      var floor = Math.round(sc * 1.25) + 1;
      n = Math.max(n, Math.min(36, floor));
    }
    return clamp(n, 2, SOLUTION_LINES_MAX, 4);
  }

  function isChoiceQ(q) { return q && q.type === "客观题" && q.qType !== "填空题"; }
  function isEssayQ(q) { return !!(q && /作文|写作/.test(q.qType || "")); }

  function estimateUnitHeight(unit, gapPx) {
    var gap = Math.max(12, Math.min(40, Number(gapPx) || LINE_GAP_TARGET_PX));
    var titleH = unit.showTitle ? 28 : 0;
    var secGap = unit.firstInSection ? mmToPx(SECTION_GAP_MM) : 4;
    if (unit.kind === "choice") {
      var items = unit.count || 0;
      var cols = unit.cols || 2;
      var rows = Math.ceil(items / Math.max(1, cols));
      return secGap + titleH + rows * 34 + 12;
    }
    if (unit.kind === "fill") {
      var parts = unit.parts || 1;
      return secGap + titleH + Math.max(1, parts) * (gap + 10) + 20;
    }
    var lines = Math.max(1, Number(unit.lineCount) || 2);
    var label = unit.continued ? 22 : 0; // continued shows 题号续
    return secGap + titleH + label + lines * gap + Math.ceil(lines * 0.6) + 10;
  }

  function maxLinesForCap(capPx, gapPx, overheadPx) {
    var gap = Math.max(LINE_GAP_MIN_PX, gapPx || LINE_GAP_MIN_PX);
    var oh = Math.max(0, overheadPx || 0);
    var raw = Math.floor((capPx - oh) / (gap + 1)) - 3; // safety after real header reserve
    return Math.max(1, raw);
  }

  function unitOverhead(unit) {
    return (unit.showTitle ? 28 : 0) + (unit.firstInSection ? mmToPx(SECTION_GAP_MM) : 4) + (unit.continued ? 22 : 0) + 8;
  }

  /** Split a solution/sub unit into line fragments that each fit in maxPageCap at gapPx. Conserves total lines. */
  function splitUnitToFit(unit, maxPageCap, gapPx) {
    if (unit.kind === "choice" || unit.kind === "fill") return [unit];
    var total = Math.max(1, Number(unit.lineCount) || 1);
    var ohFirst = unitOverhead(Object.assign({}, unit, { continued: false }));
    var ohCont = unitOverhead(Object.assign({}, unit, { continued: true, showTitle: false, firstInSection: false }));
    var maxFirst = maxLinesForCap(maxPageCap, gapPx, ohFirst);
    var maxCont = maxLinesForCap(maxPageCap, gapPx, ohCont);
    if (total <= maxFirst) return [unit];
    var frags = [];
    var from = Number(unit.lineFrom) || 0;
    var end = from + total;
    var first = true;
    while (from < end) {
      var takeMax = first ? maxFirst : maxCont;
      if (takeMax < 1) {
        return { error: "单题在最小行距下无法放入一栏（开销过大），请增大页边距或减小行距设置。", unit: unit };
      }
      var take = Math.min(takeMax, end - from);
      frags.push({
        id: unit.id + "_L" + from,
        kind: unit.kind,
        no: unit.no,
        sub: unit.sub,
        qIndex: unit.qIndex,
        showTitle: first && unit.showTitle,
        firstInSection: first && unit.firstInSection,
        continued: !first || !!unit.continued,
        lineFrom: from,
        lineTo: from + take,
        lineCount: take,
        parentLineCount: unit.parentLineCount || total,
        spanKind: "lines"
      });
      from += take;
      first = false;
    }
    // conserve
    var sum = frags.reduce(function (a, f) { return a + f.lineCount; }, 0);
    if (sum !== total) return { error: "续页拆分行数不守恒（" + sum + "!=" + total + "）", unit: unit };
    return frags;
  }

  function buildLayoutUnits(questions) {
    var units = [];
    var list = questions || [];
    var choiceItems = list.filter(isChoiceQ);
    var rest = list.filter(function (q) { return !isChoiceQ(q) && !isEssayQ(q); });
    if (choiceItems.length) {
      units.push({
        id: "choice", kind: "choice", count: choiceItems.length, cols: 2,
        showTitle: true, firstInSection: true,
        nos: choiceItems.map(function (q) { return Number(q.no); }),
        qIndexes: choiceItems.map(function (q) { return list.indexOf(q); })
      });
    }
    var prevTitle = choiceItems.length ? String(choiceItems[0].sectionTitle || "第一部分 选择题") : null;
    rest.forEach(function (q) {
      var qIndex = list.indexOf(q);
      var title = String(q.sectionTitle || "").trim();
      var showTitle = !q.hideSectionTitle && !!title && title !== prevTitle;
      if (title) prevTitle = title;
      var subs = (q.qType === "解答题" && Array.isArray(q.subs) && q.subs.length) ? q.subs : null;
      if (q.qType === "填空题") {
        var fillN = (q.fillParts && q.fillParts.length) || (q.fillCustom && q.fillCustom.length) || Number(q.lineCount) || 1;
        var fillExtra = 0;
        (q.fillParts || []).forEach(function (fp) { fillExtra += Math.max(0, Number(fp && fp.extraLines) || 0); });
        units.push({
          id: "q" + q.no, kind: "fill", no: Number(q.no), qIndex: qIndex,
          showTitle: showTitle, firstInSection: showTitle,
          parts: Math.max(1, fillN) + fillExtra, lineCount: 1
        });
        return;
      }
      if (subs && subs.length) {
        subs.forEach(function (sub, si) {
          units.push({
            id: "q" + q.no + "s" + si, kind: "sub", no: Number(q.no), sub: si, qIndex: qIndex,
            showTitle: showTitle && si === 0, firstInSection: showTitle && si === 0,
            continued: false, lineCount: Number(sub.lineCount) || 2,
            parentLineCount: Number(sub.lineCount) || 2
          });
        });
      } else {
        units.push({
          id: "q" + q.no, kind: "solution", no: Number(q.no), qIndex: qIndex,
          showTitle: showTitle, firstInSection: showTitle, continued: false,
          lineCount: Number(q.lineCount) || 4,
          parentLineCount: Number(q.lineCount) || 4
        });
      }
    });
    return units;
  }

  /** First-column reserved height: pads + student header + choice block. */
  function firstColumnReservedPx(sheet, choiceHeightPx) {
    var pads = sheetPads(sheet);
    var headFirst = 290; // 注意事项 + 准考证号等首栏实高（定稿可容纳选择题+两道解答题）
    return pads.padTop + pads.padBottom + headFirst + Math.max(0, choiceHeightPx || 0);
  }

  function pageCapacitiesPx(sheet, pageCount, choiceHeightPx) {
    var pads = sheetPads(sheet);
    var height = pads.height;
    var headNext = 36;
    var caps = [];
    for (var p = 0; p < pageCount; p++) {
      var reserved = p === 0
        ? firstColumnReservedPx(sheet, choiceHeightPx)
        : (pads.padTop + pads.padBottom + headNext);
      caps.push(Math.max(80, height - reserved - 24)); // extra safety vs DOM chrome
    }
    return caps;
  }

  function planBreaks(units, capacities, gapPx, heightOverride) {
    var n = units.length;
    var P = capacities.length;
    if (!n) return { breaks: [], leftovers: capacities.slice(), gapPx: gapPx, pagesUsed: 0 };
    var heights = Array.isArray(heightOverride) && heightOverride.length === n
      ? heightOverride.slice()
      : units.map(function (u) { return estimateUnitHeight(u, gapPx); });
    // Reject if any single unit taller than every page capacity
    for (var u = 0; u < n; u++) {
      var fit = false;
      for (var p0 = 0; p0 < P; p0++) if (heights[u] <= capacities[p0] + 0.5) fit = true;
      if (!fit) return null;
    }
    var pref = [0];
    for (var i = 0; i < n; i++) pref.push(pref[i] + heights[i]);
    function spanH(a, b) { return pref[b] - pref[a]; }
    var INF = 1e15;
    var dp = [], choice = [];
    for (var p = 0; p <= P; p++) {
      dp[p] = new Array(n + 1).fill(INF);
      choice[p] = new Array(n + 1).fill(-1);
    }
    dp[0][0] = 0;
    for (var p2 = 1; p2 <= P; p2++) {
      var cap = capacities[p2 - 1];
      for (var i2 = 1; i2 <= n; i2++) {
        for (var j = 0; j < i2; j++) {
          if (dp[p2 - 1][j] >= INF) continue;
          var h = spanH(j, i2);
          if (h > cap + 0.5) continue;
          var left = cap - h;
          var cost = dp[p2 - 1][j] + left * left;
          if (p2 < P) {
            // Prefer filling earlier columns (定稿第2栏应尽量排满), not balancing leftovers onto later pages.
            cost += left * left * 4;
            var ratio = left / Math.max(1, cap);
            if (ratio > 0.4) cost += left * left * 3;
            else if (ratio > 0.25) cost += left * left * 1.2;
          }
          if (cost < dp[p2][i2]) {
            dp[p2][i2] = cost;
            choice[p2][i2] = j;
          }
        }
      }
    }
    // Prefer the FEWEST pages that fit. Only add pages when leftover variance
    // improves a lot AND no non-final column is left nearly empty.
    var minP = -1;
    for (var p3 = 1; p3 <= P; p3++) {
      if (dp[p3][n] < INF) { minP = p3; break; }
    }
    if (minP < 0) return null;
    function reconstruct(usePages) {
      var br = [];
      var ii = n;
      for (var pp = usePages; pp >= 1; pp--) {
        var jj = choice[pp][ii];
        if (jj < 0) return null;
        br.unshift(ii);
        ii = jj;
      }
      if (ii !== 0) return null;
      return br;
    }
    function planScore(usePages) {
      if (dp[usePages][n] >= INF) return INF;
      var br = reconstruct(usePages);
      if (!br) return INF;
      var start0 = 0;
      var empties = 0;
      var sumLeft = 0;
      var maxLeftRatio = 0;
      for (var b = 0; b < br.length; b++) {
        var left = capacities[b] - spanH(start0, br[b]);
        sumLeft += left * left;
        var ratio = left / Math.max(1, capacities[b]);
        if (b < br.length - 1 && ratio > 0.55) empties += 1;
        if (b < br.length - 1) maxLeftRatio = Math.max(maxLeftRatio, ratio);
        start0 = br[b];
      }
      // Also penalize a final column that is nearly empty (e.g. one fill left alone)
      var lastRatio = 0;
      if (br.length) {
        var lastStart = br.length === 1 ? 0 : br[br.length - 2];
        var lastLeft = capacities[br.length - 1] - spanH(lastStart, br[br.length - 1]);
        lastRatio = lastLeft / Math.max(1, capacities[br.length - 1]);
      }
      var lastSparse = (lastRatio > 0.6 ? lastLeft * lastLeft * 2.5 : 0);
      return sumLeft + empties * capacities[0] * capacities[0] * 4 + maxLeftRatio * capacities[0] * capacities[0] * 1.5 + lastSparse + (usePages - minP) * capacities[0] * 20;
    }
    var useP = minP;
    var bestScore = planScore(minP);
    for (var pExtra = minP + 1; pExtra <= P; pExtra++) {
      var sc = planScore(pExtra);
      if (sc < bestScore * 0.82) {
        bestScore = sc;
        useP = pExtra;
      }
    }
    var breaks = [];
    var i3 = n;
    for (var p4 = useP; p4 >= 1; p4--) {
      var j2 = choice[p4][i3];
      if (j2 < 0) return null;
      breaks.unshift(i3);
      i3 = j2;
    }
    if (i3 !== 0) return null;
    var leftovers = [];
    var start = 0;
    for (var b = 0; b < breaks.length; b++) {
      leftovers.push(capacities[b] - spanH(start, breaks[b]));
      start = breaks[b];
    }
    return { breaks: breaks, leftovers: leftovers, gapPx: gapPx, pagesUsed: useP };
  }

  function applyBreaksToQuestions(questions, units, plan) {
    (questions || []).forEach(function (q) {
      if (isEssayQ(q)) return;
      q.pageBreak = false;
      q.lineSpans = null;
      if (q.subs) q.subs.forEach(function (sub) {
        sub.pageBreak = false;
        sub.lineSpans = null;
      });
    });
    if (!plan || !plan.breaks || !units.length) return;

    // Map each unit index -> page
    var pageOf = new Array(units.length).fill(0);
    var startIdx = 0;
    plan.breaks.forEach(function (endIdx, page) {
      for (var i = startIdx; i < endIdx; i++) pageOf[i] = page;
      startIdx = endIdx;
    });

    var breakSet = {};
    var pageStartAt = {};
    startIdx = 0;
    plan.breaks.forEach(function (endIdx, page) {
      if (startIdx > 0) breakSet[startIdx] = true;
      if (page > 0) pageStartAt[startIdx] = true;
      startIdx = endIdx;
    });

    // Group units by question/sub key, then merge fragments that share a page into one span
    var groups = {};
    units.forEach(function (u, idx) {
      if (u.kind === "choice") return;
      var key = u.kind === "sub" ? ("s:" + u.qIndex + ":" + u.sub) : ("q:" + u.qIndex);
      if (!groups[key]) groups[key] = [];
      groups[key].push({ u: u, idx: idx, page: pageOf[idx] });
    });

    Object.keys(groups).forEach(function (key) {
      var parts = groups[key].slice().sort(function (a, b) { return a.idx - b.idx; });
      var q = questions[parts[0].u.qIndex];
      if (!q) return;
      var first = parts[0];

      if (first.u.kind === "fill") {
        // Start-of-column (or any page>0 where this unit opens the column)
        if (first.page > 0 && (breakSet[first.idx] || pageStartAt[first.idx])) q.pageBreak = true;
        return;
      }

      // Build page-merged spans for line-split solutions/subs
      var pageSpans = [];
      parts.forEach(function (p) {
        var from = p.u.lineFrom != null ? p.u.lineFrom : 0;
        var to = p.u.lineTo != null ? p.u.lineTo : from + (Number(p.u.lineCount) || 0);
        var last = pageSpans.length ? pageSpans[pageSpans.length - 1] : null;
        if (last && last.page === p.page) {
          last.to = Math.max(last.to, to);
          last.from = Math.min(last.from, from);
        } else {
          pageSpans.push({ page: p.page, from: from, to: to });
        }
      });

      var spans = pageSpans.map(function (sp) { return { from: sp.from, to: sp.to }; });
      var needsSpans = spans.length > 1 || (parts.length > 1 && parts.some(function (p) { return p.u.spanKind === "lines"; }));

      if (first.u.kind === "sub") {
        var si = first.u.sub;
        if (q.subs && q.subs[si]) {
          if (needsSpans) {
            q.subs[si].lineSpans = spans;
            var sum = spans.reduce(function (a, sp) { return a + (sp.to - sp.from); }, 0);
            if (first.u.parentLineCount) q.subs[si].lineCount = first.u.parentLineCount;
            else q.subs[si].lineCount = sum;
          }
          if (breakSet[first.idx]) {
            if (si > 0) q.subs[si].pageBreak = true;
            else q.pageBreak = true;
          }
        }
      } else {
        if (needsSpans) {
          q.lineSpans = spans;
          if (first.u.parentLineCount) q.lineCount = first.u.parentLineCount;
        }
        if (breakSet[first.idx] || pageStartAt[first.idx]) q.pageBreak = true;
      }
    });
  }

  /**
   * Pack whole units into columns. Only split a solution/sub when it must
   * cross a column boundary, taking as many lines as fit the CURRENT column's
   * remaining capacity (not a global minCap pre-split).
   */
  function packUnitsToColumns(units, capacities, gapPx) {
    var gap = clamp(gapPx, LINE_GAP_MIN_PX, LINE_GAP_MAX_PX, LINE_GAP_TARGET_PX);
    var CAP_SAFETY_PX = 40; // DOM header/padding slack vs estimate
    capacities = (capacities || []).map(function (c) { return Math.max(80, c - CAP_SAFETY_PX); });
    var P = capacities.length;
    if (!units.length) return { breaks: [], leftovers: capacities.slice(), gapPx: gap, pagesUsed: 0, units: [] };
    var queue = units.map(function (u) { return Object.assign({}, u); });
    var columns = [];
    for (var p = 0; p < P; p++) columns.push([]);
    var col = 0;

    function unitH(u) { return estimateUnitHeight(u, gap); }

    function maxLinesInBudget(u, budgetPx) {
      var continued = !!u.continued;
      var probe = Object.assign({}, u, {
        continued: continued,
        showTitle: !continued && u.showTitle,
        firstInSection: !continued && u.firstInSection
      });
      var oh = unitOverhead(probe);
      var hi = maxLinesForCap(budgetPx, gap, oh);
      var total = Number(u.lineCount) || 1;
      hi = Math.min(hi, total);
      // Shrink until estimated height fits the actual remaining budget
      while (hi > 1) {
        var trial = Object.assign({}, probe, { lineCount: hi, lineFrom: Number(u.lineFrom) || 0, lineTo: (Number(u.lineFrom) || 0) + hi });
        if (unitH(trial) <= budgetPx + 0.5) break;
        hi--;
      }
      if (hi < 1) return 0;
      var trial1 = Object.assign({}, probe, { lineCount: 1, lineFrom: Number(u.lineFrom) || 0, lineTo: (Number(u.lineFrom) || 0) + 1 });
      if (unitH(trial1) > budgetPx + 0.5) return 0;
      return hi;
    }

    while (queue.length && col < P) {
      var cap = capacities[col];
      var filled = 0;
      for (var i = 0; i < columns[col].length; i++) filled += unitH(columns[col][i]);
      var remain = cap - filled;
      var u = queue[0];
      var h = unitH(u);

      if (h <= remain + 0.5) {
        columns[col].push(u);
        queue.shift();
        continue;
      }

      var canSplit = (u.kind === "solution" || u.kind === "sub") && (Number(u.lineCount) || 0) > 1;
      if (canSplit && remain > unitOverhead(Object.assign({}, u, { continued: !!u.continued })) + gap) {
        var take = maxLinesInBudget(Object.assign({}, u, {
          continued: columns[col].length > 0 || !!u.continued
        }), remain);
        if (take < 1) {
          col++;
          continue;
        }
        var total = Number(u.lineCount) || 1;
        var from = Number(u.lineFrom) || 0;
        if (take >= total) {
          columns[col].push(u);
          queue.shift();
          continue;
        }
        var head = Object.assign({}, u, {
          id: u.id + "_L" + from,
          lineFrom: from,
          lineTo: from + take,
          lineCount: take,
          parentLineCount: u.parentLineCount || total,
          spanKind: "lines",
          continued: !!u.continued,
          showTitle: u.showTitle,
          firstInSection: u.firstInSection
        });
        var tail = Object.assign({}, u, {
          id: u.id + "_L" + (from + take),
          lineFrom: from + take,
          lineTo: from + total,
          lineCount: total - take,
          parentLineCount: u.parentLineCount || total,
          spanKind: "lines",
          continued: true,
          showTitle: false,
          firstInSection: false
        });
        columns[col].push(head);
        queue[0] = tail;
        col++;
        continue;
      }

      // Non-splittable or no room to split: try next column
      if (filled <= 0.5) {
        if (h > cap + 0.5 && canSplit) {
          var take2 = maxLinesInBudget(u, cap);
          if (take2 < 1) return null;
          var total2 = Number(u.lineCount) || 1;
          var from2 = Number(u.lineFrom) || 0;
          if (take2 >= total2) {
            columns[col].push(u);
            queue.shift();
            col++;
            continue;
          }
          columns[col].push(Object.assign({}, u, {
            id: u.id + "_L" + from2,
            lineFrom: from2,
            lineTo: from2 + take2,
            lineCount: take2,
            parentLineCount: u.parentLineCount || total2,
            spanKind: "lines",
            continued: !!u.continued
          }));
          queue[0] = Object.assign({}, u, {
            id: u.id + "_L" + (from2 + take2),
            lineFrom: from2 + take2,
            lineTo: from2 + total2,
            lineCount: total2 - take2,
            parentLineCount: u.parentLineCount || total2,
            spanKind: "lines",
            continued: true,
            showTitle: false,
            firstInSection: false
          });
          col++;
          continue;
        }
        return null;
      }
      col++;
    }

    if (queue.length) return null;

    var used = 0;
    for (var c = 0; c < P; c++) {
      if (columns[c].length) used = c + 1;
    }
    var flat = [];
    var breaks = [];
    var leftovers = [];
    for (var c2 = 0; c2 < used; c2++) {
      var filledC = 0;
      for (var k = 0; k < columns[c2].length; k++) {
        flat.push(columns[c2][k]);
        filledC += unitH(columns[c2][k]);
      }
      breaks.push(flat.length);
      leftovers.push(capacities[c2] - filledC);
    }
    return { breaks: breaks, leftovers: leftovers, gapPx: gap, pagesUsed: used, units: flat };
  }

  function expandUnitsForPageFit(units, maxCap, gapPx) {
    var out = [];
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      var split = splitUnitToFit(u, maxCap, gapPx);
      if (split && split.error) return split;
      if (Array.isArray(split)) out = out.concat(split);
      else out.push(u);
    }
    return out;
  }

  function planGlobalLayout(questions, sheet, options) {
    options = options || {};
    var preferred = Math.max(1, Number(options.preferredNonEssayPages) || 3);
    var bounds = gapBounds(sheet);
    var unitsAll = buildLayoutUnits(questions);
    var choiceUnit = unitsAll[0] && unitsAll[0].kind === "choice" ? unitsAll[0] : null;
    var baseUnits = choiceUnit ? unitsAll.slice(1) : unitsAll.slice();
    var choiceH = choiceUnit ? estimateUnitHeight(choiceUnit, bounds.pref) : 0;

    var warn = null;
    var invalid = null;
    var plan = null;
    var gap = bounds.pref;
    var pageCount = preferred;
    var units = baseUnits;

    function tryPlan(pages, gapPx, allowSplit) {
      var caps = pageCapacitiesPx(sheet, pages, choiceH);
      // 1) Whole questions via global DP — preferred
      var planned = planBreaks(baseUnits, caps, gapPx);
      if (planned) { planned.units = baseUnits.slice(); return planned; }
      if (!allowSplit) return null;
      // 2) Only then: split units taller than max column, DP again
      var maxCap = 0;
      for (var ci = 0; ci < caps.length; ci++) if (caps[ci] > maxCap) maxCap = caps[ci];
      var expanded = expandUnitsForPageFit(baseUnits, maxCap, gapPx);
      if (expanded && expanded.error) return { error: expanded.error };
      var useUnits = Array.isArray(expanded) ? expanded : baseUnits;
      planned = planBreaks(useUnits, caps, gapPx);
      if (planned) { planned.units = useUnits; return planned; }
      // 3) Boundary pack by actual remaining capacity
      var packed = packUnitsToColumns(baseUnits, caps, gapPx);
      if (!packed) return null;
      return packed;
    }
    // Prefer template/target gap first, then ease toward min, then slightly above preferred if allowed.
    for (var g = bounds.pref; g >= bounds.min; g -= 1) {
      var r = tryPlan(preferred, g, false);
      if (r && r.error) { invalid = r.error; break; }
      if (r) { plan = r; gap = g; pageCount = preferred; units = r.units || baseUnits; break; }
    }
    if (!plan && !invalid) {
      for (var g2 = bounds.pref; g2 <= bounds.max; g2++) {
        var r2 = tryPlan(preferred, g2, false);
        if (r2 && r2.error) { invalid = r2.error; break; }
        if (r2) { plan = r2; gap = g2; pageCount = preferred; units = r2.units || baseUnits; break; }
      }
    }
    if (!plan && !invalid) {
      // allowSplit at preferred pages with min gap before adding columns
      var rSplit = tryPlan(preferred, bounds.min, true);
      if (rSplit && !rSplit.error) { plan = rSplit; gap = bounds.min; pageCount = preferred; units = rSplit.units || baseUnits; }
      else if (rSplit && rSplit.error) invalid = rSplit.error;
    }
    while (!plan && !invalid && pageCount < 16) {
      pageCount++;
      var r3 = tryPlan(pageCount, bounds.min, true);
      if (r3 && r3.error) { invalid = r3.error; break; }
      if (r3) {
        plan = r3; gap = bounds.min; units = r3.units || baseUnits;
        warn = "非作文内容在最小行距下需要 " + pageCount + " 栏/页，已自动增页并启用同题续页，作文起始页后移。";
        break;
      }
    }

    if (!plan) {
      invalid = invalid || "题目无法在可用版面内完整排下（含同题续页）。请减少行数、增大纸张/栏数，或拆分小题后再生成。";
      return {
        ok: false,
        gapPx: LINE_GAP_MIN_PX,
        gapMm: Math.round(pxToMm(LINE_GAP_MIN_PX) * 100) / 100,
        pageCount: pageCount,
        preferred: preferred,
        warning: invalid,
        invalid: true,
        leftovers: [],
        units: unitsAll,
        plan: null
      };
    }

    // Optionally ease gap within bounds; keep template preferred gap strongly.
    if (!warn && bounds.max > gap) {
      function leftoverVar(leftovers) {
        var vals = (leftovers || []).slice(0, pageCount);
        if (!vals.length) return 0;
        var mean = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
        return vals.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / vals.length;
      }
      var best = plan, bestGap = gap, bestScore = leftoverVar(plan.leftovers) + Math.abs(gap - bounds.pref) * 20;
      for (var g3 = gap; g3 <= bounds.max; g3++) {
        var alt = tryPlan(pageCount, g3, false);
        if (!alt || alt.error) break;
        var score = leftoverVar(alt.leftovers) + Math.abs(g3 - bounds.pref) * 20;
        if (score < bestScore) { bestScore = score; best = alt; bestGap = g3; }
      }
      plan = best; gap = bestGap; units = best.units || units;
    }

    applyBreaksToQuestions(questions, plan.units || units, plan);

    if (plan.pagesUsed && plan.pagesUsed > 0) {
      // Pack to pagesUsed columns, but never report fewer than needed for essay floor
      pageCount = plan.pagesUsed;
      plan.leftovers = (plan.leftovers || []).slice(0, pageCount);
      // pageCount for return/essay uses actual packed columns; essayStart stays >= preferred+1 above
    }

    var essay = (questions || []).find(isEssayQ);
    if (essay) {
      var minEssayStart = preferred + 1; // keep at least 4 when preferred is 3
      if (pageCount > preferred) essay.essayStartPage = pageCount + 1;
      else essay.essayStartPage = Math.max(Number(essay.essayStartPage) || 0, minEssayStart);
    }

    // Validate conservation for lineSpans
    (questions || []).forEach(function (q) {
      if (Array.isArray(q.lineSpans) && q.lineSpans.length) {
        var sum = q.lineSpans.reduce(function (a, s) { return a + (Number(s.to) - Number(s.from)); }, 0);
        if (sum !== Number(q.lineCount)) {
          invalid = "题 " + q.no + " 续页行数不守恒（" + sum + "!=" + q.lineCount + "）";
        }
      }
    });
    if (invalid) {
      return { ok: false, invalid: true, warning: invalid, gapPx: gap, gapMm: Math.round(pxToMm(gap) * 100) / 100, pageCount: pageCount, preferred: preferred, leftovers: [], units: unitsAll, plan: null };
    }

    return {
      ok: true,
      gapPx: gap,
      gapMm: Math.round(pxToMm(gap) * 100) / 100,
      pageCount: pageCount,
      preferred: preferred,
      warning: warn,
      invalid: false,
      leftovers: plan.leftovers || [],
      units: choiceUnit ? [choiceUnit].concat(units) : units,
      plan: plan
    };
  }

  function clampAdaptGap(baseGapPx, extraPx) {
    // 底稿紧凑行距可以低于 6mm；自适应从该行距向上拉开，上限仍是 9mm。
    var base = clamp(baseGapPx, 12, LINE_GAP_MAX_PX, LINE_GAP_TARGET_PX);
    var maxExtra = Math.max(0, LINE_GAP_MAX_PX - base);
    var extra = Math.max(0, Math.min(Number(extraPx) || 0, maxExtra));
    return { gap: base + extra, extra: extra, capped: extra < (Number(extraPx) || 0) };
  }

  /** Display gap for a sheet: preserve old cards (18) unless new layoutPlan/explicit new gap. */
  function sheetDisplayLineGapPx(sheet) {
    // 右侧栏行距优先于旧的分页计划行距。
    if (sheet && sheet.answerLineGap !== undefined && sheet.answerLineGap !== null && sheet.answerLineGap !== "") {
      var side = Number(sheet.answerLineGap);
      if (isFinite(side) && side > 0) return Math.max(12, Math.min(40, side));
    }
    if (sheet && sheet.layoutPlan && sheet.layoutPlan.gapPx) {
      var gp = Number(sheet.layoutPlan.gapPx);
      if (isFinite(gp)) return Math.max(12, Math.min(40, gp));
    }
    if (sheet && sheet.answerLineGap !== undefined && sheet.answerLineGap !== null && sheet.answerLineGap !== "") {
      var n = Number(sheet.answerLineGap);
      if (isFinite(n)) return Math.max(12, Math.min(40, n));
    }
    return 18;
  }

  function planGlobalLayoutAtGap(questions, sheet, pageCount, gapPx, heightOverride) {
    var preferred = Math.max(1, Number(pageCount) || 3);
    var gap = clampPlanGap(gapPx, sheet);
    var unitsAll = buildLayoutUnits(questions);
    var choiceUnit = unitsAll[0] && unitsAll[0].kind === "choice" ? unitsAll[0] : null;
    var baseUnits = choiceUnit ? unitsAll.slice(1) : unitsAll.slice();
    var choiceH = choiceUnit ? estimateUnitHeight(choiceUnit, gap) : 0;
    if (heightOverride && heightOverride.choiceH != null) choiceH = heightOverride.choiceH;
    var caps = pageCapacitiesPx(sheet, preferred, choiceH);
    var packed = planBreaks(baseUnits, caps, gap);
    var useUnits = baseUnits;
    if (!packed) {
      var maxCap = 0;
      for (var ci = 0; ci < caps.length; ci++) if (caps[ci] > maxCap) maxCap = caps[ci];
      var expanded = expandUnitsForPageFit(baseUnits, maxCap, gap);
      if (expanded && expanded.error) return { ok: false, invalid: true, warning: expanded.error, gapPx: gap, pageCount: preferred };
      useUnits = Array.isArray(expanded) ? expanded : baseUnits;
      packed = planBreaks(useUnits, caps, gap);
    }
    if (!packed) packed = packUnitsToColumns(baseUnits, caps, gap);
    if (!packed) {
      return { ok: false, invalid: true, warning: "无法在 " + preferred + " 栏、行距 " + Math.round(pxToMm(gap)*100)/100 + "mm 下排下", gapPx: gap, pageCount: preferred };
    }
    if (!packed.units) packed.units = useUnits;
    applyBreaksToQuestions(questions, packed.units, packed);
    var used = packed.pagesUsed || preferred;
    packed.leftovers = (packed.leftovers || []).slice(0, used);
    var essay = (questions || []).find(isEssayQ);
    if (essay) {
      var minEssayStart = preferred + 1;
      if (used > preferred) essay.essayStartPage = used + 1;
      else essay.essayStartPage = Math.max(Number(essay.essayStartPage) || 0, minEssayStart);
    }
    return {
      ok: true, invalid: false, gapPx: gap, gapMm: Math.round(pxToMm(gap)*100)/100,
      pageCount: used, preferred: preferred,
      warning: used > preferred ? ("非作文需要 " + used + " 栏") : "",
      leftovers: packed.leftovers, units: choiceUnit ? [choiceUnit].concat(packed.units) : packed.units, plan: packed
    };
  }

  return {
    PX_PER_MM: PX_PER_MM,
    LINE_GAP_TARGET_MM: LINE_GAP_TARGET_MM,
    LINE_GAP_MIN_MM: LINE_GAP_MIN_MM,
    LINE_GAP_MAX_MM: LINE_GAP_MAX_MM,
    LINE_GAP_TARGET_PX: LINE_GAP_TARGET_PX,
    LINE_GAP_MIN_PX: LINE_GAP_MIN_PX,
    LINE_GAP_MAX_PX: LINE_GAP_MAX_PX,
    FILL_ITEM_GAP_MAX_PX: FILL_ITEM_GAP_MAX_PX,
    SOLUTION_LINES_MAX: SOLUTION_LINES_MAX,
    mmToPx: mmToPx,
    pxToMm: pxToMm,
    sheetPads: sheetPads,
    charsPerHandwritingLine: charsPerHandwritingLine,
    mergeAnswerSoftWraps: mergeAnswerSoftWraps,
    estimateHandwritingLines: estimateHandwritingLines,
    estimateAnswerLines: estimateAnswerLines,
    estimateHandwritingLines: estimateHandwritingLines,
    solutionLinesFor: solutionLinesFor,
    preferredGapPx: preferredGapPx,
    gapBounds: gapBounds,
    buildLayoutUnits: buildLayoutUnits,
    estimateUnitHeight: estimateUnitHeight,
    pageCapacitiesPx: pageCapacitiesPx,
    firstColumnReservedPx: firstColumnReservedPx,
    splitUnitToFit: splitUnitToFit,
    expandUnitsForPageFit: expandUnitsForPageFit,
    planBreaks: planBreaks,
    packUnitsToColumns: packUnitsToColumns,
    planGlobalLayout: planGlobalLayout,
    planGlobalLayoutAtGap: planGlobalLayoutAtGap,
    applyBreaksToQuestions: applyBreaksToQuestions,
    clampAdaptGap: clampAdaptGap,
    contentWidthPx: contentWidthPx,
    sheetDisplayLineGapPx: sheetDisplayLineGapPx
  };
});
