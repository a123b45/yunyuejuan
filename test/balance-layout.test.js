const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const L = require("../public/js/sheet-balance-layout");

test("physical mm gaps map to designer px (6–9mm)", () => {
  assert.ok(Math.abs(L.pxToMm(L.LINE_GAP_MIN_PX) - 6) < 0.15);
  assert.ok(Math.abs(L.pxToMm(L.LINE_GAP_TARGET_PX) - 8) < 0.15);
  assert.ok(Math.abs(L.pxToMm(L.LINE_GAP_MAX_PX) - 9) < 0.2);
  assert.equal(L.LINE_GAP_MIN_PX, 22);
  assert.equal(L.LINE_GAP_TARGET_PX, 29);
  assert.equal(L.LINE_GAP_MAX_PX, 32);
});

test("soft wraps are merged; handwriting lines use content width", () => {
  const lines = [
    "参考答案：这是一段会被答案文档排版拆开的长句前半",
    "后半继续，不应各算一行手写。"
  ];
  const merged = L.mergeAnswerSoftWraps(lines);
  assert.equal(merged.length, 1);
  const sheet = { paperSize: "A3", layout: "三栏" };
  const cpl = L.charsPerHandwritingLine(sheet);
  assert.ok(cpl >= 28 && cpl <= 40, "cpl=" + cpl);
  const n = L.estimateHandwritingLines(lines, cpl);
  // old bug: each physical line ceil => at least 2; new should be based on chars
  const oldPerLineCeil = lines.length; // old bug counted each soft wrap as >=1 line
  assert.equal(merged.length, 1);
  assert.ok(n >= 1 && n <= 4, "handwriting lines should follow merged width, got " + n);
  assert.ok(oldPerLineCeil === 2);
});

test("solutionLinesFor does not treat every paragraph wrap as a handwriting line", () => {
  const body = [];
  for (let i = 0; i < 10; i++) body.push("这是答案文档里被拆开的第" + i + "行软换行内容续");
  const n = L.solutionLinesFor(body, { paperSize: "A3", layout: "三栏" });
  assert.ok(n < 10, "should merge soft wraps, got " + n);
  assert.ok(n >= 2);
});

test("global plan splits across questions and prefers 3 non-essay pages", () => {
  const questions = [];
  for (const no of [1, 2, 3, 6, 7]) questions.push({ no, type: "客观题", qType: "选择题", sectionTitle: "第一部分 选择题" });
  for (const [no, sec, lc] of [[4, "一", 8], [5, "一", 8], [8, "二", 8], [9, "二", 8], [13, "三", 8], [14, "三", 8], [16, "四", 6]]) {
    questions.push({ no, type: "主观题", qType: "解答题", sectionTitle: sec, lineCount: lc, pageBreak: false, subs: [] });
  }
  questions.push({ no: 17, type: "主观题", qType: "填空题", sectionTitle: "四", fillCustom: true, fillParts: [{}, {}, {}], pageBreak: false, subs: [] });
  questions.push({ no: 18, type: "主观题", qType: "填空题", sectionTitle: "语", fillCustom: true, fillParts: [{}, {}], pageBreak: false, subs: [] });
  questions.push({ no: 23, type: "主观题", qType: "作文题", lineCount: 71, essayStartPage: 4, essayPageCols: [17, 16, 16] });
  const plan = L.planGlobalLayout(questions, { paperSize: "A3", layout: "三栏" }, { preferredNonEssayPages: 3 });
  assert.equal(plan.pageCount, 3);
  assert.ok(plan.gapPx >= L.LINE_GAP_MIN_PX && plan.gapPx <= L.LINE_GAP_MAX_PX);
  assert.ok(questions.some(q => q.pageBreak), "should set some pageBreak");
  const essay = questions.find(q => q.no === 23);
  assert.equal(essay.essayStartPage, 4);
  assert.equal(essay.lineCount, 71);
  assert.deepEqual(essay.essayPageCols, [17, 16, 16]);
});

test("sub-question split points are supported", () => {
  const questions = [
    { no: 1, type: "客观题", qType: "选择题", sectionTitle: "第一部分 选择题" },
    {
      no: 2, type: "主观题", qType: "解答题", sectionTitle: "一", lineCount: 20, pageBreak: false,
      subs: [
        { no: "(1)", lineCount: 10, pageBreak: false },
        { no: "(2)", lineCount: 10, pageBreak: false },
        { no: "(3)", lineCount: 10, pageBreak: false }
      ]
    },
    { no: 3, type: "主观题", qType: "解答题", sectionTitle: "一", lineCount: 12, pageBreak: false, subs: [] },
    { no: 9, type: "主观题", qType: "作文题", lineCount: 71, essayStartPage: 4, essayPageCols: [17, 16, 16] }
  ];
  const units = L.buildLayoutUnits(questions);
  assert.ok(units.filter(u => u.kind === "sub").length === 3);
  const plan = L.planGlobalLayout(questions, { paperSize: "A3", layout: "三栏" }, { preferredNonEssayPages: 3 });
  assert.ok(plan.pageCount >= 2);
});

test("overly long answers add pages with warning rather than shrinking below floor", () => {
  const questions = [];
  for (let i = 1; i <= 8; i++) {
    questions.push({ no: i, type: "主观题", qType: "解答题", sectionTitle: "大段", lineCount: 22, pageBreak: false, subs: [] });
  }
  questions.push({ no: 99, type: "主观题", qType: "作文题", lineCount: 71, essayStartPage: 4, essayPageCols: [17, 16, 16] });
  const plan = L.planGlobalLayout(questions, { paperSize: "A3", layout: "三栏" }, { preferredNonEssayPages: 3 });
  assert.ok(plan.pageCount > 3, "pageCount=" + plan.pageCount);
  assert.ok(plan.warning);
  assert.ok(plan.gapPx >= L.LINE_GAP_MIN_PX);
  const essay = questions.find(q => q.no === 99);
  assert.ok(essay.essayStartPage > 4);
});

test("A3 一面两页 and A4 capacities differ", () => {
  const a3 = L.pageCapacitiesPx({ paperSize: "A3", layout: "两栏" }, 2, 100);
  const a3t = L.pageCapacitiesPx({ paperSize: "A3", layout: "三栏" }, 3, 100);
  const a4 = L.pageCapacitiesPx({ paperSize: "A4", layout: "通栏" }, 2, 100);
  assert.equal(a3.length, 2);
  assert.equal(a3t.length, 3);
  assert.equal(a4.length, 2);
  // first page capacity reduced by choice height
  assert.ok(a3t[0] < a3t[1]);
});

test("repeated planGlobalLayout is stable", () => {
  const make = () => {
    const qs = [];
    for (const no of [1, 2, 3]) qs.push({ no, type: "客观题", qType: "选择题", sectionTitle: "第一部分 选择题" });
    qs.push({ no: 4, type: "主观题", qType: "解答题", sectionTitle: "一", lineCount: 6, pageBreak: false, subs: [] });
    qs.push({ no: 5, type: "主观题", qType: "解答题", sectionTitle: "一", lineCount: 7, pageBreak: false, subs: [] });
    qs.push({ no: 6, type: "主观题", qType: "填空题", sectionTitle: "二", fillCustom: true, fillParts: [{}, {}], pageBreak: false, subs: [] });
    qs.push({ no: 7, type: "主观题", qType: "作文题", lineCount: 71, essayStartPage: 4, essayPageCols: [17, 16, 16] });
    return qs;
  };
  const a = make();
  const b = make();
  const pa = L.planGlobalLayout(a, { paperSize: "A3", layout: "三栏" }, { preferredNonEssayPages: 3 });
  const pb = L.planGlobalLayout(b, { paperSize: "A3", layout: "三栏" }, { preferredNonEssayPages: 3 });
  assert.equal(pa.gapPx, pb.gapPx);
  assert.equal(pa.pageCount, pb.pageCount);
  assert.deepEqual(
    a.map(q => [q.no, q.pageBreak, (q.subs || []).map(s => s.pageBreak)]),
    b.map(q => [q.no, q.pageBreak, (q.subs || []).map(s => s.pageBreak)])
  );
});

test("essay template fields are not altered when content fits", () => {
  const questions = [
    { no: 1, type: "客观题", qType: "选择题", sectionTitle: "第一部分 选择题" },
    { no: 2, type: "主观题", qType: "解答题", sectionTitle: "一", lineCount: 4, pageBreak: false, subs: [] },
    { no: 3, type: "主观题", qType: "作文题", lineCount: 71, essayStartPage: 4, essayPageCols: [17, 16, 16], itemCols: 17 }
  ];
  L.planGlobalLayout(questions, { paperSize: "A3", layout: "三栏" }, { preferredNonEssayPages: 3 });
  const essay = questions[2];
  assert.equal(essay.lineCount, 71);
  assert.deepEqual(essay.essayPageCols, [17, 16, 16]);
  assert.equal(essay.essayStartPage, 4);
  assert.ok(!essay.pageBreak, "essay pageBreak=" + essay.pageBreak);
});

test("clampAdaptGap never exceeds max mm floor/ceiling", () => {
  const c = L.clampAdaptGap(L.LINE_GAP_TARGET_PX, 1000);
  assert.equal(c.gap, L.LINE_GAP_MAX_PX);
  assert.equal(c.capped, true);
  const c2 = L.clampAdaptGap(L.LINE_GAP_MIN_PX, 0);
  assert.equal(c2.gap, L.LINE_GAP_MIN_PX);
});

test("no overlap in planned unit spans", () => {
  const questions = [];
  for (let i = 1; i <= 5; i++) questions.push({ no: i, type: "客观题", qType: "选择题", sectionTitle: "第一部分 选择题" });
  for (let i = 6; i <= 14; i++) questions.push({ no: i, type: "主观题", qType: "解答题", sectionTitle: "S" + Math.floor(i / 3), lineCount: 5, pageBreak: false, subs: [] });
  questions.push({ no: 99, type: "主观题", qType: "作文题", lineCount: 71, essayStartPage: 4, essayPageCols: [17, 16, 16] });
  const plan = L.planGlobalLayout(questions, { paperSize: "A3", layout: "三栏" }, { preferredNonEssayPages: 3 });
  const breaks = plan.plan.breaks;
  for (let i = 1; i < breaks.length; i++) assert.ok(breaks[i] > breaks[i - 1]);
  assert.equal(breaks[breaks.length - 1], plan.units.filter(u => u.kind !== "choice").length);
});


test("tall single question continues across pages with conserved lines", () => {
  const questions = [
    { no: 1, type: "主观题", qType: "解答题", lineCount: 100, subs: [], pageBreak: false },
    { no: 99, type: "主观题", qType: "作文题", lineCount: 71, essayStartPage: 4, essayPageCols: [17, 16, 16] }
  ];
  const plan = L.planGlobalLayout(questions, { paperSize: "A3", layout: "三栏" }, { preferredNonEssayPages: 3 });
  assert.equal(plan.ok, true);
  assert.ok(!plan.invalid);
  assert.ok(plan.pageCount >= 3);
  const spans = questions[0].lineSpans;
  assert.ok(Array.isArray(spans) && spans.length >= 2, "expected lineSpans, got " + JSON.stringify(spans));
  const sum = spans.reduce((a, s) => a + (s.to - s.from), 0);
  assert.equal(sum, 100);
  assert.equal(questions[0].lineCount, 100);
});

test("solutionLinesFor cap allows long answers (not 28)", () => {
  assert.ok(L.SOLUTION_LINES_MAX >= 100);
  const lines = [];
  for (let i = 0; i < 40; i++) lines.push("这是一段足够长的参考答案内容用于估算手写行数ABCDEFG" + i);
  const n = L.solutionLinesFor(lines, { paperSize: "A3", layout: "三栏" });
  assert.ok(n > 28, "got " + n);
  assert.ok(n <= L.SOLUTION_LINES_MAX);
});

test("pageMarginH/V reduce first-column capacity", () => {
  const a = L.pageCapacitiesPx({ paperSize: "A3", layout: "三栏" }, 3, 120);
  const b = L.pageCapacitiesPx({ paperSize: "A3", layout: "三栏", pageMarginV: 70, pageMarginH: 24 }, 3, 120);
  assert.ok(b[0] < a[0]);
});

test("old-card display gap stays 18 when no layoutPlan", () => {
  assert.equal(L.sheetDisplayLineGapPx({}), 18);
  assert.equal(L.sheetDisplayLineGapPx({ answerLineGap: 18 }), 18);
  assert.equal(L.sheetDisplayLineGapPx({ layoutPlan: { gapPx: 29 } }), 29);
});
