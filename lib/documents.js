const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { execFile } = require("node:child_process");
const express = require("express");
const root = path.resolve(process.env.YYJ_DATA || path.join(__dirname, "../data"), "documents");

function pages(id) {
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(root, id, "pages.json"), "utf8"));
  } catch { return null; }
}

function install(app, auth) {
  let busy = 0;
  app.post("/api/documents", auth, express.raw({ type: "application/pdf", limit: "25mb" }), (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.subarray(0, 1024).includes("%PDF-"))
      return res.json({ ok: false, message: "请选择有效的 PDF 文件" });
    if (busy >= 2) return res.json({ ok: false, message: "正在处理其他文件，请稍后重试" });
    const id = randomUUID();
    const folder = path.join(root, id);
    fs.mkdirSync(folder, { recursive: true });
    busy++;
    const proc = execFile(process.env.YYJ_PYTHON || "python", ["-I", path.join(__dirname, "render.py"), folder],
      { timeout: 90000, windowsHide: true, maxBuffer: 12 * 1024 * 1024 }, (err, output, stderr) => {
        busy--;
        if (!err) {
          try { return res.json({ ok: true, data: { id, pages: JSON.parse(output) } }); } catch {}
        }
        fs.rmSync(folder, { force: true, recursive: true });
        const missing = err?.code === "ENOENT" || stderr?.includes("ModuleNotFoundError");
        res.json({ ok: false, message: missing ? "请配置 Python 并安装 requirements.txt" : "PDF 处理失败，请使用未加密、40 页以内的普通 PDF" });
      });
    proc.stdin.on("error", () => {});
    proc.stdin.end(req.body);
  });
  app.get("/api/documents/:id/:page", auth, (req, res) => {
    const { id, page } = req.params;
    if (!/^\d{1,2}$/.test(page) || !pages(id)?.[page]) return res.sendStatus(404);
    res.set("Cache-Control", "private, no-store").sendFile(path.join(root, id, page + ".jpg"));
  });
}

function canonical(value) {
  return [...new Set(String(value || "").toUpperCase().replace(/[\s,，、]+/g, ""))].sort().join("");
}

function validate(sheet) {
  const bg = sheet.background && pages(sheet.background);
  if (sheet.background && !bg || sheet.source && !pages(sheet.source)) return "关联文件不存在";
  const safe = s => typeof s === "string" && !/[<>]/.test(s) && s.length <= 200;
  if (!safe(sheet.name) || !sheet.name.trim() || !Array.isArray(sheet.questions) || sheet.questions.length > 500)
    return "请填写有效的答题卡名称，最多支持 500 题";
  if (!["A3","A4","B4"].includes(sheet.paperSize) || !["单栏","两栏","三栏"].includes(sheet.layout)) return "纸张或栏数无效";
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
          !"A,B,C,D,E,F,G,H".startsWith(q.options) || (q.qType==="判断题" && q.options!=="A,B") || !q.answer || [...q.answer].some(c => !q.options.split(",").includes(c)) ||
          (["单选题","判断题"].includes(q.qType) && q.answer.length !== 1)) return "请检查第" + q.no + "题的选项和答案";
    }
    if (q.lines != null && (!Number.isInteger(q.lines) || q.lines<1 || q.lines>28)) return "作答行数应在 1–28 之间";
    const r = q.region;
    if (bg && !r) return "请先框选第" + q.no + "题";
    if (r && (![r.x,r.y,r.w,r.h].every(Number.isFinite) || r.x<0 || r.y<0 || r.w<=0 || r.h<=0 ||
      r.x+r.w>1.00001 || r.y+r.h>1.00001 || !Number.isInteger(r.page) || r.page<0 || r.page >= (bg?.length || 500)))
      return "题区超出页面范围";
  }
}
module.exports = { install, pages, validate, canonical };
