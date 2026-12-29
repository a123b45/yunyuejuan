const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { load, save, reset, uid, nowText } = require("./lib/store");

const app = express();
const docs = require("./lib/documents");
const PORT = process.env.PORT || 3080;
const sessions = new Map();

app.use(express.json({ limit: "12mb" }));
docs.install(app, requireAuth);
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((pair) => {
      const i = pair.indexOf("=");
      if (i > 0) out[pair.slice(0, i)] = decodeURIComponent(pair.slice(i + 1));
    });
  return out;
}

function currentUser(req) {
  const token = parseCookies(req).yyj_token;
  if (!token) return null;
  return sessions.get(token) || null;
}

function requireAuth(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ ok: false, message: "请先登录" });
  req.user = user;
  next();
}

function addLog(db, user, action, detail) {
  db.logs.unshift({
    id: uid("log"),
    time: nowText(),
    user: user ? user.name : "系统",
    action,
    detail: detail || ""
  });
  db.logs = db.logs.slice(0, 300);
}

function publicUser(user) {
  return { id: user.id, username: user.username, name: user.name, role: user.role, teacherId: user.teacherId || "" };
}

function gradeName(db, id) {
  return (db.grades.find((g) => g.id === id) || {}).name || "";
}
function className(db, id) {
  return (db.classes.find((c) => c.id === id) || {}).name || "";
}
function subjectName(db, id) {
  return (db.subjects.find((s) => s.id === id) || {}).name || "";
}
function studentById(db, id) {
  return db.students.find((s) => s.id === id);
}

function roundScore(n, exam) {
  const v = Number(n) || 0;
  if (!exam) return Math.round(v * 100) / 100;
  if (exam.decimalType === "整数") return Math.round(v);
  if (exam.decimalType === "一位小数") return Math.round(v * 10) / 10;
  return Math.round(v * 100) / 100;
}

function sheetOf(db, examId, subjectId) {
  return db.sheets.find((s) => s.examId === examId && s.subjectId === subjectId);
}

function recalcPaper(db, paper) {
  const exam = db.exams.find((e) => e.id === paper.examId);
  const sheet = sheetOf(db, paper.examId, paper.subjectId);
  if (!sheet) return paper;
  let objective = 0;
  let subjective = 0;
  let subjectiveDone = true;
  sheet.questions.forEach((q) => {
    if (q.type === "客观题") {
      const ans = String((paper.objectiveAnswers || {})[q.id] || "").trim().toUpperCase();
      const key = String(q.answer || "").trim().toUpperCase();
      if (ans && key && docs.canonical(ans) === docs.canonical(key)) objective += Number(q.score) || 0;
    } else {
      const sc = (paper.subjectiveScores || {})[q.id];
      if (sc === undefined || sc === null || sc === "") subjectiveDone = false;
      else subjective += Number(sc) || 0;
    }
  });
  paper.objectiveScore = roundScore(objective, exam);
  paper.subjectiveScore = roundScore(subjective, exam);
  paper.totalScore = roundScore(objective + subjective, exam);
  paper.status = subjectiveDone ? "done" : Object.keys(paper.subjectiveScores || {}).length ? "marking" : "pending";
  return paper;
}

function examProgress(db, exam) {
  const papers = db.papers.filter((p) => p.examId === exam.id);
  const total = papers.length;
  const done = papers.filter((p) => p.status === "done").length;
  return { paperCount: total, markedCount: done, markingOpen: !!exam.markingOpen };
}

app.post("/api/login", (req, res) => {
  const db = load();
  const { username, password } = req.body || {};
  const user = db.users.find((u) => u.username === username && u.password === password);
  if (!user) return res.json({ ok: false, message: "用户名或密码错误" });
  const token = crypto.randomBytes(16).toString("hex");
  sessions.set(token, publicUser(user));
  res.setHeader("Set-Cookie", `yyj_token=${token}; Path=/; HttpOnly; SameSite=Lax`);
  addLog(db, user, "登录", username);
  save(db);
  res.json({ ok: true, user: publicUser(user), school: db.school });
});

app.post("/api/logout", (req, res) => {
  const token = parseCookies(req).yyj_token;
  if (token) sessions.delete(token);
  res.setHeader("Set-Cookie", "yyj_token=; Path=/; Max-Age=0");
  res.json({ ok: true });
});

app.get("/api/me", (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ ok: false });
  const db = load();
  res.json({ ok: true, user, school: db.school });
});

app.get("/api/bootstrap", requireAuth, (req, res) => {
  const db = load();
  res.json({
    ok: true,
    school: db.school,
    grades: db.grades,
    departments: db.departments,
    series: db.series,
    classes: db.classes,
    subjects: db.subjects,
    questionTypes: db.questionTypes,
    reportIndexes: db.reportIndexes,
    gradeRanks: db.gradeRanks
  });
});

function crudList(key) {
  return (req, res) => {
    const db = load();
    res.json({ ok: true, data: db[key] });
  };
}

app.get("/api/grades", requireAuth, crudList("grades"));
app.post("/api/grades", requireAuth, (req, res) => {
  const db = load();
  const { category, name } = req.body || {};
  if (!name) return res.json({ ok: false, message: "年级名称不能为空" });
  const row = { id: uid("g"), category: category || "高中", name };
  db.grades.push(row);
  addLog(db, req.user, "新增年级", name);
  save(db);
  res.json({ ok: true, data: row });
});
app.delete("/api/grades/:id", requireAuth, (req, res) => {
  const db = load();
  db.grades = db.grades.filter((g) => g.id !== req.params.id);
  addLog(db, req.user, "删除年级", req.params.id);
  save(db);
  res.json({ ok: true });
});
app.post("/api/grades/clear", requireAuth, (req, res) => {
  const db = load();
  db.grades = [];
  addLog(db, req.user, "清空年级", "");
  save(db);
  res.json({ ok: true });
});

app.get("/api/departments", requireAuth, crudList("departments"));
app.post("/api/departments", requireAuth, (req, res) => {
  const db = load();
  const { gradeId, name } = req.body || {};
  if (!name) return res.json({ ok: false, message: "级部名称不能为空" });
  const row = { id: uid("dep"), gradeId, name };
  db.departments.push(row);
  addLog(db, req.user, "新增级部", name);
  save(db);
  res.json({ ok: true, data: row });
});
app.delete("/api/departments/:id", requireAuth, (req, res) => {
  const db = load();
  db.departments = db.departments.filter((x) => x.id !== req.params.id);
  save(db);
  res.json({ ok: true });
});

app.get("/api/series", requireAuth, crudList("series"));
app.post("/api/series", requireAuth, (req, res) => {
  const db = load();
  const { name } = req.body || {};
  if (!name) return res.json({ ok: false, message: "系列名称不能为空" });
  const row = { id: uid("ser"), name };
  db.series.push(row);
  save(db);
  res.json({ ok: true, data: row });
});
app.delete("/api/series/:id", requireAuth, (req, res) => {
  const db = load();
  db.series = db.series.filter((x) => x.id !== req.params.id);
  save(db);
  res.json({ ok: true });
});

app.get("/api/classes", requireAuth, crudList("classes"));
app.post("/api/classes", requireAuth, (req, res) => {
  const db = load();
  const { gradeId, name, departmentId, seriesId } = req.body || {};
  if (!name || !gradeId) return res.json({ ok: false, message: "请填写年级和班级" });
  const row = { id: uid("cls"), gradeId, name, departmentId: departmentId || "", seriesId: seriesId || "" };
  db.classes.push(row);
  addLog(db, req.user, "新增班级", name);
  save(db);
  res.json({ ok: true, data: row });
});
app.delete("/api/classes/:id", requireAuth, (req, res) => {
  const db = load();
  db.classes = db.classes.filter((x) => x.id !== req.params.id);
  save(db);
  res.json({ ok: true });
});

app.get("/api/subjects", requireAuth, crudList("subjects"));
app.post("/api/subjects", requireAuth, (req, res) => {
  const db = load();
  const { name } = req.body || {};
  if (!name) return res.json({ ok: false, message: "科目名称不能为空" });
  const row = { id: uid("sub"), name };
  db.subjects.push(row);
  save(db);
  res.json({ ok: true, data: row });
});
app.delete("/api/subjects/:id", requireAuth, (req, res) => {
  const db = load();
  db.subjects = db.subjects.filter((x) => x.id !== req.params.id);
  save(db);
  res.json({ ok: true });
});

app.get("/api/question-types", requireAuth, crudList("questionTypes"));
app.post("/api/question-types", requireAuth, (req, res) => {
  const db = load();
  const { gradeId, subjectId, name } = req.body || {};
  if (!name) return res.json({ ok: false, message: "题型名称不能为空" });
  const row = { id: uid("qt"), gradeId, subjectId, name };
  db.questionTypes.push(row);
  save(db);
  res.json({ ok: true, data: row });
});
app.delete("/api/question-types/:id", requireAuth, (req, res) => {
  const db = load();
  db.questionTypes = db.questionTypes.filter((x) => x.id !== req.params.id);
  save(db);
  res.json({ ok: true });
});
app.post("/api/question-types/clear", requireAuth, (req, res) => {
  const db = load();
  db.questionTypes = [];
  save(db);
  res.json({ ok: true });
});

app.get("/api/report-indexes", requireAuth, crudList("reportIndexes"));
app.post("/api/report-indexes", requireAuth, (req, res) => {
  const db = load();
  const { name, formula, remark } = req.body || {};
  if (!name) return res.json({ ok: false, message: "指标名称不能为空" });
  const row = { id: uid("ri"), name, formula: formula || "", remark: remark || "" };
  db.reportIndexes.push(row);
  save(db);
  res.json({ ok: true, data: row });
});
app.delete("/api/report-indexes/:id", requireAuth, (req, res) => {
  const db = load();
  db.reportIndexes = db.reportIndexes.filter((x) => x.id !== req.params.id);
  save(db);
  res.json({ ok: true });
});

app.get("/api/grade-ranks", requireAuth, crudList("gradeRanks"));
app.post("/api/grade-ranks", requireAuth, (req, res) => {
  const db = load();
  const body = req.body || {};
  if (!body.name) return res.json({ ok: false, message: "等级区间名称不能为空" });
  const row = {
    id: uid("gr"),
    gradeId: body.gradeId,
    name: body.name,
    start: Number(body.start),
    end: Number(body.end),
    scoreHigh: Number(body.scoreHigh),
    scoreLow: Number(body.scoreLow)
  };
  db.gradeRanks.push(row);
  save(db);
  res.json({ ok: true, data: row });
});
app.put("/api/grade-ranks/:id", requireAuth, (req, res) => {
  const db = load();
  const row = db.gradeRanks.find((x) => x.id === req.params.id);
  if (!row) return res.json({ ok: false, message: "记录不存在" });
  Object.assign(row, req.body || {});
  save(db);
  res.json({ ok: true, data: row });
});
app.delete("/api/grade-ranks/:id", requireAuth, (req, res) => {
  const db = load();
  db.gradeRanks = db.gradeRanks.filter((x) => x.id !== req.params.id);
  save(db);
  res.json({ ok: true });
});

app.get("/api/teachers", requireAuth, (req, res) => {
  const db = load();
  const data = db.teachers.map((t) => ({
    ...t,
    password: undefined,
    gradeName: gradeName(db, t.gradeId),
    subjectName: subjectName(db, t.subjectId),
    classNames: (t.classIds || []).map((id) => className(db, id)).join("、"),
    manageClassNames: (t.manageClassIds || []).map((id) => className(db, id)).join("、")
  }));
  res.json({ ok: true, data });
});
app.post("/api/teachers", requireAuth, (req, res) => {
  const db = load();
  const b = req.body || {};
  if (!b.username || !b.name) return res.json({ ok: false, message: "用户名和姓名不能为空" });
  if (db.teachers.some((t) => t.username === b.username)) return res.json({ ok: false, message: "用户名已存在" });
  const row = {
    id: uid("t"),
    username: b.username,
    password: b.password || "123456",
    name: b.name,
    phone: b.phone || "",
    role: b.role || "任课教师",
    markingRole: b.markingRole || "阅卷教师",
    reportRole: b.reportRole || "教师报表",
    gradeId: b.gradeId || "",
    classIds: b.classIds || [],
    manageClassIds: b.manageClassIds || [],
    subjectId: b.subjectId || ""
  };
  db.teachers.push(row);
  db.users.push({
    id: uid("u"),
    username: row.username,
    password: row.password,
    name: row.name,
    role: row.role === "学校管理员" ? "admin" : "teacher",
    teacherId: row.id
  });
  addLog(db, req.user, "新增教师", row.name);
  save(db);
  res.json({ ok: true, data: row });
});
app.put("/api/teachers/:id", requireAuth, (req, res) => {
  const db = load();
  const row = db.teachers.find((t) => t.id === req.params.id);
  if (!row) return res.json({ ok: false, message: "教师不存在" });
  const b = req.body || {};
  ["name", "phone", "role", "markingRole", "reportRole", "gradeId", "subjectId"].forEach((k) => {
    if (b[k] !== undefined) row[k] = b[k];
  });
  if (b.classIds) row.classIds = b.classIds;
  if (b.manageClassIds) row.manageClassIds = b.manageClassIds;
  if (b.password) row.password = b.password;
  const user = db.users.find((u) => u.teacherId === row.id);
  if (user) {
    user.name = row.name;
    if (b.password) user.password = b.password;
  }
  save(db);
  res.json({ ok: true, data: row });
});
app.delete("/api/teachers/:id", requireAuth, (req, res) => {
  const db = load();
  db.teachers = db.teachers.filter((t) => t.id !== req.params.id);
  db.users = db.users.filter((u) => u.teacherId !== req.params.id);
  save(db);
  res.json({ ok: true });
});
app.post("/api/teachers/:id/reset-password", requireAuth, (req, res) => {
  const db = load();
  const row = db.teachers.find((t) => t.id === req.params.id);
  if (!row) return res.json({ ok: false, message: "教师不存在" });
  row.password = "123456";
  const user = db.users.find((u) => u.teacherId === row.id);
  if (user) user.password = "123456";
  save(db);
  res.json({ ok: true });
});

app.get("/api/students", requireAuth, (req, res) => {
  const db = load();
  let list = db.students.slice();
  if (req.query.gradeId) list = list.filter((s) => s.gradeId === req.query.gradeId);
  if (req.query.classId) list = list.filter((s) => s.classId === req.query.classId);
  if (req.query.q) {
    const q = String(req.query.q);
    list = list.filter((s) => s.name.includes(q) || s.uniqueNo.includes(q) || s.examNo.includes(q));
  }
  const data = list.map((s) => ({
    ...s,
    password: undefined,
    gradeName: gradeName(db, s.gradeId),
    className: className(db, s.classId),
    departmentName: (db.departments.find((d) => d.id === s.departmentId) || {}).name || "",
    seriesName: (db.series.find((x) => x.id === s.seriesId) || {}).name || ""
  }));
  res.json({ ok: true, data });
});
app.post("/api/students", requireAuth, (req, res) => {
  const db = load();
  const b = req.body || {};
  if (!b.name || !b.uniqueNo || !b.gradeId || !b.classId) {
    return res.json({ ok: false, message: "姓名、唯一号、年级、班级不能为空" });
  }
  const row = {
    id: uid("stu"),
    name: b.name,
    uniqueNo: b.uniqueNo,
    examNo: b.examNo || b.uniqueNo,
    gradeId: b.gradeId,
    classId: b.classId,
    remark: b.remark || "",
    departmentId: b.departmentId || "",
    seriesId: b.seriesId || "",
    subjectCategory: b.subjectCategory || "普通",
    password: "123456"
  };
  db.students.push(row);
  addLog(db, req.user, "新增学生", row.name);
  save(db);
  res.json({ ok: true, data: row });
});
app.put("/api/students/:id", requireAuth, (req, res) => {
  const db = load();
  const row = db.students.find((s) => s.id === req.params.id);
  if (!row) return res.json({ ok: false, message: "学生不存在" });
  Object.assign(row, req.body || {});
  save(db);
  res.json({ ok: true, data: row });
});
app.delete("/api/students/:id", requireAuth, (req, res) => {
  const db = load();
  db.students = db.students.filter((s) => s.id !== req.params.id);
  save(db);
  res.json({ ok: true });
});
app.post("/api/students/:id/reset-password", requireAuth, (req, res) => {
  const db = load();
  const row = db.students.find((s) => s.id === req.params.id);
  if (!row) return res.json({ ok: false, message: "学生不存在" });
  row.password = "123456";
  save(db);
  res.json({ ok: true });
});
app.post("/api/students/reset-grade-password", requireAuth, (req, res) => {
  const db = load();
  const gradeId = (req.body || {}).gradeId;
  db.students.forEach((s) => {
    if (!gradeId || s.gradeId === gradeId) s.password = "123456";
  });
  save(db);
  res.json({ ok: true });
});
app.post("/api/students/import", requireAuth, (req, res) => {
  const db = load();
  const rows = (req.body || {}).rows || [];
  let okCount = 0;
  rows.forEach((b) => {
    if (!b.name || !b.uniqueNo) return;
    const grade = db.grades.find((g) => g.name === b.gradeName || g.id === b.gradeId);
    const cls = db.classes.find((c) => (c.name === b.className || c.id === b.classId) && (!grade || c.gradeId === grade.id));
    if (!grade || !cls) return;
    db.students.push({
      id: uid("stu"),
      name: b.name,
      uniqueNo: b.uniqueNo,
      examNo: b.examNo || b.uniqueNo,
      gradeId: grade.id,
      classId: cls.id,
      remark: b.remark || "",
      departmentId: cls.departmentId || "",
      seriesId: cls.seriesId || "",
      subjectCategory: b.subjectCategory || "普通",
      password: "123456"
    });
    okCount += 1;
  });
  addLog(db, req.user, "导入学生", String(okCount));
  save(db);
  res.json({ ok: true, count: okCount });
});

app.get("/api/exams", requireAuth, (req, res) => {
  const db = load();
  const data = db.exams.map((exam) => ({
    ...exam,
    gradeName: gradeName(db, exam.gradeId),
    subjectNames: (exam.subjects || []).map((s) => subjectName(db, s.subjectId)).join("、"),
    progress: examProgress(db, exam)
  }));
  res.json({ ok: true, data });
});

app.get("/api/exams/:id", requireAuth, (req, res) => {
  const db = load();
  const exam = db.exams.find((e) => e.id === req.params.id);
  if (!exam) return res.json({ ok: false, message: "考试不存在" });
  const sheets = db.sheets.filter((s) => s.examId === exam.id);
  const papers = db.papers.filter((p) => p.examId === exam.id);
  res.json({
    ok: true,
    data: {
      ...exam,
      gradeName: gradeName(db, exam.gradeId),
      progress: examProgress(db, exam),
      sheets,
      paperCount: papers.length
    }
  });
});

app.post("/api/exams", requireAuth, (req, res) => {
  const db = load();
  const b = req.body || {};
  if (!b.name || !b.gradeId) return res.json({ ok: false, message: "考试名称和年级不能为空" });
  const exam = {
    id: uid("exam"),
    name: b.name,
    scope: b.scope || "校考",
    itemType: b.itemType || "普通",
    examMode: b.examMode || "普通",
    xgkMode: b.xgkMode || "",
    examType: b.examType || "唯一",
    markingMode: b.markingMode || "先扫后阅",
    excludeZero: !!b.excludeZero,
    notRecorded: b.notRecorded || "未录学生不显示",
    decimalType: b.decimalType || "两位小数",
    startDate: b.startDate || "",
    endDate: b.endDate || "",
    gradeId: b.gradeId,
    subjects: b.subjects || [],
    markingOpen: false,
    status: "draft"
  };
  db.exams.unshift(exam);
  addLog(db, req.user, "创建考试", exam.name);
  save(db);
  res.json({ ok: true, data: exam });
});

app.put("/api/exams/:id", requireAuth, (req, res) => {
  const db = load();
  const exam = db.exams.find((e) => e.id === req.params.id);
  if (!exam) return res.json({ ok: false, message: "考试不存在" });
  Object.assign(exam, req.body || {});
  addLog(db, req.user, "编辑考试", exam.name);
  save(db);
  res.json({ ok: true, data: exam });
});

app.delete("/api/exams/:id", requireAuth, (req, res) => {
  const db = load();
  const exam = db.exams.find((e) => e.id === req.params.id);
  db.exams = db.exams.filter((e) => e.id !== req.params.id);
  db.sheets = db.sheets.filter((s) => s.examId !== req.params.id);
  db.papers = db.papers.filter((p) => p.examId !== req.params.id);
  addLog(db, req.user, "删除考试", exam ? exam.name : req.params.id);
  save(db);
  res.json({ ok: true });
});

app.post("/api/exams/:id/toggle-marking", requireAuth, (req, res) => {
  const db = load();
  const exam = db.exams.find((e) => e.id === req.params.id);
  if (!exam) return res.json({ ok: false, message: "考试不存在" });
  exam.markingOpen = !exam.markingOpen;
  exam.status = exam.markingOpen ? "marking" : exam.status;
  addLog(db, req.user, exam.markingOpen ? "开启阅卷" : "关闭阅卷", exam.name);
  save(db);
  res.json({ ok: true, data: exam });
});

// Numbered designer drafts (草稿1, 草稿2, ...). A legacy single draft counts as 草稿1.
function numberedDrafts(sheet) {
  const list = Array.isArray(sheet.drafts) ? sheet.drafts.filter(d => d && d.data && Number(d.no) > 0) : [];
  if (!list.length && sheet.draft) return [{ no: 1, savedAt: "", data: sheet.draft, legacy: true }];
  return list;
}
function draftSummaries(sheet) {
  return numberedDrafts(sheet).map(d => ({ no: Number(d.no), savedAt: d.savedAt || "", label: d.label || "" }));
}
// Default 「语文定稿」 for every 语文 sheet. Shown first; never written into the stored drafts,
// so sheet bodies, revision and draftVersion stay untouched. The snapshot is the approved final
// (same content as t1 草稿1 / 「语文定稿」), not the current t1 body.
const CHINESE_FINAL_LABEL = "语文定稿";
const CHINESE_FINAL_NO = "cn-final";
function chineseFinalSnapshot() {
  try {
    const file = path.join(process.env.YYJ_DATA || path.join(__dirname, "data"), "chinese-final-draft.json");
    const snap = JSON.parse(fs.readFileSync(file, "utf8"));
    return snap && snap.data ? snap : null;
  } catch (e) { return null; }
}
function isChineseFinalDraft(d) {
  return !!d && String(d.label || "").trim() === CHINESE_FINAL_LABEL;
}
function draftsForDisplay(db, sheet) {
  const list = numberedDrafts(sheet);
  if (subjectName(db, sheet.subjectId) !== "语文") return list;
  const finals = list.filter(isChineseFinalDraft);
  const rest = list.filter(d => !isChineseFinalDraft(d));
  if (finals.length) return finals.concat(rest);
  const snap = chineseFinalSnapshot();
  if (!snap) return list;
  return [{ no: CHINESE_FINAL_NO, savedAt: snap.savedAt || "", label: CHINESE_FINAL_LABEL, data: snap.data, builtin: true }].concat(rest);
}
function draftWithPages(data) {
  return data && { ...data, fillPages: docs.pages(data.fillId), pages: docs.pages(data.background), proofPages: docs.pages(data.proof), sourcePages: docs.pages(data.source) };
}

app.get("/api/sheets", requireAuth, (req, res) => {
  const db = load();
  let list = db.sheets.slice();
  if (req.query.examId) list = list.filter((s) => s.examId === req.query.examId);
  if (req.query.subjectId) list = list.filter((s) => s.subjectId === req.query.subjectId);
  const data = list.map((s) => ({
    ...s,
    draft:draftWithPages(s.draft),
    drafts: draftsForDisplay(db, s).map(d => ({ no: d.builtin ? d.no : Number(d.no), savedAt: d.savedAt || "", label: d.label || "", data: draftWithPages(d.data) })),
    draftList: draftsForDisplay(db, s).map(d => ({ no: d.builtin ? d.no : Number(d.no), savedAt: d.savedAt || "", label: d.label || "" })),
    fillPages: docs.pages(s.fillId), pages: docs.pages(s.background), proofPages: docs.pages(s.proof), sourcePages: docs.pages(s.source),
    locked: db.papers.some(p => p.scan && p.examId === s.examId && p.subjectId === s.subjectId),
    examName: (db.exams.find((e) => e.id === s.examId) || {}).name || "",
    subjectName: subjectName(db, s.subjectId),
    questionCount: (s.questions || []).length,
    totalScore: (s.questions || []).reduce((n, q) => n + (Number(q.score) || 0), 0)
  }));
  res.json({ ok: true, data });
});

app.post("/api/sheets", requireAuth, (req, res) => {
  const db = load();
  const b = req.body || {};
  if (!b.examId || !b.subjectId || !b.name) return res.json({ ok: false, message: "请完整填写答题卡信息" });
  const exam = db.exams.find(e => e.id === b.examId);
  if (!exam?.subjects.some(sub => sub.subjectId === b.subjectId))
    return res.json({ok:false,message:"请选择该考试已设置的科目"});
  const exists = db.sheets.find((s) => s.examId === b.examId && s.subjectId === b.subjectId);
  if (exists) return res.json({ ok: false, message: "该考试科目已有答题卡" });
  const sheet = {
    id: uid("sheet"),
    examId: b.examId,
    subjectId: b.subjectId,
    name: b.name,
    smartTemplate: b.smartTemplate !== false,
    secretLine: !!b.secretLine,
    paperSize: b.paperSize || "A4",
    layout: b.layout || "两栏",
    isPublic: !!b.isPublic,
    questions: b.questions || []
  };
  const problem = docs.validate(sheet);
  if (problem) return res.json({ ok:false, message:problem });
  db.sheets.push(sheet);
  addLog(db, req.user, "创建答题卡", sheet.name);
  save(db);
  res.json({ ok: true, data: sheet });
});

app.put("/api/sheets/:id", requireAuth, (req, res) => {
  const db = load();
  const sheet = db.sheets.find((s) => s.id === req.params.id);
  if (!sheet) return res.json({ ok: false, message: "答题卡不存在" });
  const b = req.body || {};
  if ((b.revision || 0) !== (sheet.revision || 0) || (b.draftVersion||0)!==(sheet.draftVersion||0))
    return res.json({ ok: false, message: "答题卡已更新，请刷新后重试" });
  const linked = db.papers.filter(p => p.examId === sheet.examId && p.subjectId === sheet.subjectId);
  if (linked.some(p => p.scan))
    return res.json({ok:false, message:"已关联真实答卷，请新建考试后修改模板"});
  const fields = ["background","proof","autoFill","fillId","originalSize","landscape","source","name","smartTemplate","secretLine","paperSize","layout","isPublic","questions","examNoMode","examNoDigits","redCard","verticalObj","abPaper","sheetColor","fillStyle","headerStyle","cornerMark","cornerMarkCount","choiceGap","choiceOptionVGap","choiceItemGap","choiceItemVGap","answerLineGap","answerLineGapManual","answerLineStyle","pageGap","pageMargin","pageMarginH","pageMarginV","pageMarginAxis","pageFill","sheetDone","inserts","freeOffsets","designerMode","sheetTitle","layoutPlan","layoutWarning"];
  const changes = Object.fromEntries(fields.filter(k=>b[k]!==undefined).map(k=>[k,b[k]]));
  if (b.saveDraft===true) {
    const problem = docs.validate(structuredClone({...sheet,...changes}),true);
    if (problem) return res.json({ok:false,message:problem});
    const list = numberedDrafts(sheet).map(d => ({ no: Number(d.no), savedAt: d.savedAt || "", data: d.data, label: d.label || undefined }));
    const no = list.reduce((m, d) => Math.max(m, Number(d.no) || 0), 0) + 1;
    const entry = { no, savedAt: nowText(), data: changes };
    if (b.draftLabel) entry.label = String(b.draftLabel);
    list.push(entry);
    sheet.drafts = list;
    sheet.draft=changes;
    sheet.draftVersion=(sheet.draftVersion || 0)+1;
    save(db);
    return res.json({ok:true,data:{draftVersion:sheet.draftVersion,draftNo:no,draftList:draftSummaries(sheet)}});
  }
  Object.assign(sheet,changes);
  delete sheet.draft;
  if (Array.isArray(sheet.drafts) && !sheet.drafts.length) delete sheet.drafts;
  const problem = docs.validate(sheet);
  if (problem) return res.json({ok:false,message:problem});
  if (linked.some(p => sheet.questions.some(q => p.subjectiveScores?.[q.id] > q.score)))
    return res.json({ok:false,message:"题目满分不能低于已评得分"});
  sheet.revision = (sheet.revision || 0) + 1;
  linked.forEach(p => recalcPaper(db, p));
  save(db);
  res.json({ ok: true, data: sheet });
});

app.delete("/api/sheets/:id", requireAuth, (req, res) => {
  const db = load();
  const sheet = db.sheets.find(s => s.id === req.params.id);
  if (sheet && db.papers.some(p => p.scan && p.examId === sheet.examId && p.subjectId === sheet.subjectId))
    return res.json({ok:false,message:"该卡已用于真实答卷"});
  db.sheets = db.sheets.filter((s) => s.id !== req.params.id);
  save(db);
  res.json({ ok: true });
});

app.post("/api/exams/:id/generate-papers", requireAuth, (req, res) => {
  const db = load();
  const exam = db.exams.find((e) => e.id === req.params.id);
  if (!exam) return res.json({ ok: false, message: "考试不存在" });
  const subjectId = (req.body || {}).subjectId;
  const sheet = sheetOf(db, exam.id, subjectId);
  if (!sheet) return res.json({ ok: false, message: "请先创建该科目答题卡" });
  const students = db.students.filter((s) => s.gradeId === exam.gradeId);
  let created = 0;
  students.forEach((stu) => {
    const exists = db.papers.find((p) => p.examId === exam.id && p.subjectId === subjectId && p.studentId === stu.id);
    if (exists) return;
    const paper = {
      id: uid("paper"),
      examId: exam.id,
      subjectId,
      studentId: stu.id,
      examNo: stu.examNo,
      objectiveAnswers: {},
      subjectiveScores: {},
      comments: {},
      objectiveScore: 0,
      subjectiveScore: 0,
      totalScore: 0,
      status: "pending"
    };
    db.papers.push(paper);
    created += 1;
  });
  exam.status = "ready";
  addLog(db, req.user, "生成考生答卷", `${exam.name} ${subjectName(db, subjectId)} ${created}份`);
  save(db);
  res.json({ ok: true, created, total: students.length });
});

app.post("/api/exams/:id/simulate-scan", requireAuth, (req, res) => {
  const db = load();
  const exam = db.exams.find((e) => e.id === req.params.id);
  if (!exam) return res.json({ ok: false, message: "考试不存在" });
  const subjectId = (req.body || {}).subjectId;
  const sheet = sheetOf(db, exam.id, subjectId);
  if (!sheet) return res.json({ ok: false, message: "请先创建答题卡" });
  const papers = db.papers.filter((p) => p.examId === exam.id && p.subjectId === subjectId);
  if (!papers.length) return res.json({ ok: false, message: "请先生成考生答卷" });
  if (papers.some(p => p.scan)) return res.json({ok:false,message:"已有真实答卷，无法模拟扫描"});
  const letters = ["A", "B", "C", "D"];
  papers.forEach((paper, idx) => {
    sheet.questions.forEach((q) => {
      if (q.type !== "客观题") return;
      const key = String(q.answer || "A").toUpperCase();
      paper.objectiveAnswers[q.id] = idx % 4 === 0 ? letters[(letters.indexOf(key) + 1) % 4] : key;
    });
    recalcPaper(db, paper);
  });
  addLog(db, req.user, "模拟扫描识别", `${exam.name} ${subjectName(db, subjectId)}`);
  save(db);
  res.json({ ok: true, count: papers.length });
});

app.get("/api/papers", requireAuth, (req, res) => {
  const db = load();
  let list = db.papers.slice();
  if (req.query.examId) list = list.filter((p) => p.examId === req.query.examId);
  if (req.query.subjectId) list = list.filter((p) => p.subjectId === req.query.subjectId);
  const data = list.map((p) => {
    const stu = studentById(db, p.studentId) || {};
    return {
      ...p,
      studentName: stu.name || "",
      className: className(db, stu.classId),
      gradeName: gradeName(db, stu.gradeId)
    };
  });
  res.json({ ok: true, data });
});

app.put("/api/papers/:id/objective", requireAuth, (req, res) => {
  const db = load();
  const paper = db.papers.find((p) => p.id === req.params.id);
  if (!paper) return res.json({ ok: false, message: "答卷不存在" });
  const sheet = sheetOf(db, paper.examId, paper.subjectId);
  const {scan, answers, revision} = req.body;
  if (!sheet || !sheet.questions.length || (scan && revision !== sheet.revision))
    return res.json({ok:false,message:"请先保存答题卡并刷新"});
  if (scan) {
    const pages = docs.pages(scan);
    const count = docs.pages(sheet.background)?.length || Math.max(...sheet.questions.map(q => q.region?.page ?? 0)) + 1;
    if (!pages || pages.length !== count || sheet.questions.some(q => !q.region))
      return res.json({ok:false,message:"请先保存题区，并上传 " + count + " 页的答卷"});
    if (paper.scan !== scan) {
      paper.subjectiveScores = {};
      paper.comments = {};
      paper.objectiveAnswers = {};
    }
    paper.scan = scan;
  }
  for (const [id, value] of Object.entries(answers || {})) {
    const q = sheet.questions.find(q => q.id === id && q.type === "客观题");
    const key = docs.canonical(value);
    if (!q || [...key].some(c => !q.options.split(",").includes(c))) return res.json({ok:false,message:"客观题选项无效"});
    paper.objectiveAnswers[id] = key;
  }
  recalcPaper(db, paper);
  save(db);
  res.json({ ok: true, data: paper });
});

app.get("/api/marking/tasks", requireAuth, (req, res) => {
  const db = load();
  const exams = db.exams.filter((e) => e.markingOpen);
  const tasks = [];
  exams.forEach((exam) => {
    (exam.subjects || []).forEach((sub) => {
      const sheet = sheetOf(db, exam.id, sub.subjectId);
      if (!sheet) return;
      const all = db.papers.filter((p) => p.examId === exam.id && p.subjectId === sub.subjectId);
      const papers = all.some(p => p.scan) ? all.filter(p => p.scan) : all;
      sheet.questions.filter((q) => q.type === "主观题").forEach((q) => {
        const pending = papers.filter((p) => (p.subjectiveScores || {})[q.id] === undefined).length;
        tasks.push({
          examId: exam.id,
          examName: exam.name,
          subjectId: sub.subjectId,
          subjectName: subjectName(db, sub.subjectId),
          questionId: q.id,
          questionNo: q.no,
          qType: q.qType,
          score: q.score,
          knowledge: q.knowledge,
          total: papers.length,
          pending
        });
      });
    });
  });
  res.json({ ok: true, data: tasks });
});

app.get("/api/marking/next", requireAuth, (req, res) => {
  const db = load();
  const { examId, subjectId, questionId } = req.query;
  const exam = db.exams.find((e) => e.id === examId);
  if (!exam || !exam.markingOpen) return res.json({ ok: false, message: "该考试尚未开启阅卷" });
  const sheet = sheetOf(db, examId, subjectId);
  const question = sheet && sheet.questions.find((q) => q.id === questionId);
  if (!question) return res.json({ ok: false, message: "题目不存在" });
  const scanned = db.papers.some(p => p.examId === examId && p.subjectId === subjectId && p.scan);
  const paper = db.papers.find(
    (p) => p.examId === examId && p.subjectId === subjectId && (!scanned || p.scan) && (p.subjectiveScores || {})[questionId] === undefined
  );
  if (!paper) return res.json({ ok: true, done: true });
  const stu = studentById(db, paper.studentId) || {};
  res.json({
    ok: true,
    done: false,
    data: {
      scan: paper.scan,
      paperId: paper.id,
      examNo: paper.examNo,
      studentName: stu.name,
      className: className(db, stu.classId),
      question,
      examName: exam.name,
      subjectName: subjectName(db, subjectId)
    }
  });
});

app.post("/api/marking/score", requireAuth, (req, res) => {
  const db = load();
  const { paperId, questionId, score, comment } = req.body || {};
  const paper = db.papers.find((p) => p.id === paperId);
  if (!paper) return res.json({ ok: false, message: "答卷不存在" });
  const sheet = sheetOf(db, paper.examId, paper.subjectId);
  const question = sheet && sheet.questions.find((q) => q.id === questionId);
  if (!question) return res.json({ ok: false, message: "题目不存在" });
  if (paper.scan !== req.body.scan || !db.exams.find(e => e.id === paper.examId)?.markingOpen || question.type !== "主观题" || !String(score ?? "").trim())
    return res.json({ok:false,message:"请核对阅卷状态、答卷和分数"});
  const n = Number(score);
  if (Number.isNaN(n) || n < 0 || n > Number(question.score)) {
    return res.json({ ok: false, message: `分数须在 0 到 ${question.score} 之间` });
  }
  paper.subjectiveScores = paper.subjectiveScores || {};
  paper.comments = paper.comments || {};
  paper.subjectiveScores[questionId] = n;
  if (comment) paper.comments[questionId] = comment;
  recalcPaper(db, paper);
  addLog(db, req.user, "提交阅卷", `${paper.examNo} 第${question.no}题 ${n}分`);
  save(db);
  res.json({ ok: true, data: paper });
});

app.get("/api/reports/:examId", requireAuth, (req, res) => {
  const db = load();
  const exam = db.exams.find((e) => e.id === req.params.examId);
  if (!exam) return res.json({ ok: false, message: "考试不存在" });
  const subjectId = req.query.subjectId || ((exam.subjects[0] || {}).subjectId);
  const papers = db.papers.filter((p) => p.examId === exam.id && (!subjectId || p.subjectId === subjectId));
  const rows = (papers.some(p=>p.scan) ? papers.filter(p=>p.scan) : papers).map((p) => {
    const stu = studentById(db, p.studentId) || {};
    return {
      studentId: p.studentId,
      name: stu.name,
      examNo: p.examNo,
      className: className(db, stu.classId),
      classId: stu.classId,
      objectiveScore: p.objectiveScore,
      subjectiveScore: p.subjectiveScore,
      totalScore: p.totalScore,
      status: p.status
    };
  });
  const scored = rows.filter((r) => r.status === "done" || r.totalScore > 0);
  const scores = scored.map((r) => Number(r.totalScore) || 0);
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  const maxScore = sheetOf(db, exam.id, subjectId)?.questions.reduce((sum,q)=>sum+q.score,0) || 100;
  const passLine = maxScore * 0.60;
  const excellentLine = maxScore * 0.85;
  const classMap = {};
  scored.forEach((r) => {
    classMap[r.className] = classMap[r.className] || [];
    classMap[r.className].push(Number(r.totalScore) || 0);
  });
  const classStats = Object.keys(classMap).map((name) => {
    const arr = classMap[name];
    const cavg = arr.reduce((a, b) => a + b, 0) / arr.length;
    return {
      className: name,
      count: arr.length,
      avg: roundScore(cavg, exam),
      max: Math.max(...arr),
      min: Math.min(...arr),
      passRate: roundScore((arr.filter((x) => x >= passLine).length / arr.length) * 100, exam),
      excellentRate: roundScore((arr.filter((x) => x >= excellentLine).length / arr.length) * 100, exam)
    };
  });
  const ranks = db.gradeRanks.filter((g) => g.gradeId === exam.gradeId);
  const rankStats = ranks.map((rk) => ({
    name: rk.name,
    count: scores.filter((s) => s >= rk.start && s <= rk.end).length
  }));
  res.json({
    ok: true,
    data: {
      exam,
      subjectId,
      subjectName: subjectName(db, subjectId),
      summary: {
        count: scores.length,
        avg: roundScore(avg, exam),
        max: scores.length ? Math.max(...scores) : 0,
        min: scores.length ? Math.min(...scores) : 0,
        passRate: scores.length ? roundScore((scores.filter((x) => x >= passLine).length / scores.length) * 100, exam) : 0,
        excellentRate: scores.length ? roundScore((scores.filter((x) => x >= excellentLine).length / scores.length) * 100, exam) : 0
      },
      classStats,
      rankStats,
      rows: rows.sort((a, b) => b.totalScore - a.totalScore)
    }
  });
});

app.get("/api/wrong/:examId", requireAuth, (req, res) => {
  const db = load();
  const exam = db.exams.find((e) => e.id === req.params.examId);
  if (!exam) return res.json({ ok: false, message: "考试不存在" });
  const subjectId = req.query.subjectId || ((exam.subjects[0] || {}).subjectId);
  const sheet = sheetOf(db, exam.id, subjectId);
  if (!sheet) return res.json({ ok: false, message: "暂无答题卡" });
  const papers = db.papers.filter((p) => p.examId === exam.id && p.subjectId === subjectId);
  const items = [];
  const scanned = papers.some(p=>p.scan);
  papers.forEach((paper) => {
    if (scanned && !paper.scan) return;
    const stu = studentById(db, paper.studentId) || {};
    sheet.questions.forEach((q) => {
      if (q.type === "客观题") {
        const ans = String((paper.objectiveAnswers || {})[q.id] || "").toUpperCase();
        const key = String(q.answer || "").toUpperCase();
        if (key && docs.canonical(ans) !== docs.canonical(key)) {
          items.push({
            studentName: stu.name,
            examNo: paper.examNo,
            className: className(db, stu.classId),
            questionNo: q.no,
            qType: q.qType,
            knowledge: q.knowledge,
            answer: ans,
            key,
            score: 0,
            fullScore: q.score
          });
        }
      } else {
        const sc = (paper.subjectiveScores || {})[q.id];
        if (sc !== undefined && Number(sc) < Number(q.score)) {
          items.push({
            studentName: stu.name,
            examNo: paper.examNo,
            className: className(db, stu.classId),
            questionNo: q.no,
            qType: q.qType,
            knowledge: q.knowledge,
            answer: (paper.comments || {})[q.id] || "",
            key: "",
            score: sc,
            fullScore: q.score
          });
        }
      }
    });
  });
  res.json({ ok: true, data: { exam, subjectName: subjectName(db, subjectId), items } });
});

app.get("/api/logs", requireAuth, (req, res) => {
  const db = load();
  res.json({ ok: true, data: db.logs });
});

app.post("/api/reset-demo", requireAuth, (req, res) => {
  reset();
  res.json({ ok: true });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  const db = load();
  db.papers.forEach((paper) => recalcPaper(db, paper));
  save(db);
  console.log(`云阅卷平台已启动: http://127.0.0.1:${PORT}`);
});
