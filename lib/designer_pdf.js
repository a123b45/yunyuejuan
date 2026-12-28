const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");

const PAPER_MM = {
  A3: [420, 297],
  A4: [210, 297],
  B4: [257, 364],
  B5: [182, 257],
  "8K": [390, 270],
};

function chromePath() {
  const env = process.env.YYJ_CHROME || process.env.CHROME_PATH;
  if (env && fs.existsSync(env)) return env;
  const candidates = process.platform === "win32"
    ? [
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      ]
    : ["/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/usr/bin/chromium"];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function paperMm(paperSize) {
  const key = String(paperSize || "");
  return PAPER_MM[key] || PAPER_MM.B4;
}

function fileUrl(filePath) {
  let resolved = path.resolve(filePath);
  if (process.platform === "win32") {
    resolved = resolved.replace(/\\/g, "/");
    if (!/^[A-Za-z]:/.test(resolved)) return "file://" + resolved;
    return "file:///" + resolved;
  }
  return "file://" + resolved;
}

function runChromePrint(chrome, htmlPath, pdfPath, userDataDir) {
  return new Promise((resolve, reject) => {
    const args = [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-popup-blocking",
      "--allow-file-access-from-files",
      "--no-pdf-header-footer",
      "--hide-scrollbars",
      "--user-data-dir=" + userDataDir,
      "--print-to-pdf=" + pdfPath,
      fileUrl(htmlPath),
    ];
    const child = spawn(chrome, args, {
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let err = "";
    const timer = setTimeout(() => {
      try { child.kill(); } catch (_) {}
      reject(new Error("导出超时"));
    }, 90000);
    child.stderr.on("data", (chunk) => {
      err += String(chunk);
      if (err.length > 4000) err = err.slice(-4000);
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (!fs.existsSync(pdfPath) || fs.statSync(pdfPath).size < 100) {
        reject(new Error((err && err.trim()) || ("Chrome 未能生成 PDF" + (code != null ? " (" + code + ")" : ""))));
        return;
      }
      resolve(pdfPath);
    });
  });
}

async function htmlToPdf(html, paperSize) {
  const chrome = chromePath();
  if (!chrome) throw new Error("未找到 Chrome，无法导出 PDF");
  const [mmW, mmH] = paperMm(paperSize);
  if (typeof html !== "string" || !html.trim()) throw new Error("导出内容为空");
  if (html.length > 6 * 1024 * 1024) throw new Error("导出内容过大");

  const work = path.join(os.tmpdir(), "yyj-designer-pdf-" + randomUUID());
  const userData = path.join(work, "chrome-profile");
  const htmlPath = path.join(work, "export.html");
  const pdfPath = path.join(work, "export.pdf");
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(htmlPath, html, "utf8");
  try {
    await runChromePrint(chrome, htmlPath, pdfPath, userData);
    return { buffer: fs.readFileSync(pdfPath), mmW, mmH };
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (_) {}
  }
}

function install(app, auth, options) {
  let busy = 0;
  const maxBusy = (options && options.maxBusy) || 2;
  app.post("/api/designer-pdf", auth, (req, res) => {
    if (busy >= maxBusy) return res.status(429).json({ message: "正在导出其他文件，请稍后再试" });
    const html = req.body && req.body.html;
    const paperSize = (req.body && req.body.paperSize) || "A3";
    const name = String((req.body && req.body.name) || "答题卡").replace(/[\\\/:*?"<>|]/g, "_");
    busy++;
    htmlToPdf(html, paperSize).then(({ buffer }) => {
      busy--;
      res.set({
        "Cache-Control": "no-store",
        "Content-Type": "application/pdf",
        "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(name + ".pdf"),
      });
      res.send(buffer);
    }).catch((err) => {
      busy--;
      res.status(422).json({ message: (err && err.message) || "导出失败" });
    });
  });
}

module.exports = { install, htmlToPdf, paperMm, chromePath, PAPER_MM };
