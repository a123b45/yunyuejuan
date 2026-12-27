const fs = require("fs");
const path = require("path");

const DATA_DIR = process.env.YYJ_DATA || path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "db.json");

function uid(prefix) {
  return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function nowText() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function seed() {
  const grades = [
    { id: "g_c1", category: "初中", name: "初一" },
    { id: "g_c2", category: "初中", name: "初二" },
    { id: "g_c3", category: "初中", name: "初三" },
    { id: "g_g1", category: "高中", name: "高一" },
    { id: "g_g2", category: "高中", name: "高二" },
    { id: "g_g3", category: "高中", name: "高三" }
  ];
  const subjects = ["语文", "数学", "英语", "物理", "化学", "生物", "政治", "地理", "历史"].map((name, i) => ({
    id: "sub_" + (i + 1),
    name
  }));
  const departments = [
    { id: "dep_g1", gradeId: "g_g1", name: "高一年级部" },
    { id: "dep_g2", gradeId: "g_g2", name: "高二年级部" }
  ];
  const series = [
    { id: "ser_1", name: "普通" },
    { id: "ser_2", name: "实验" }
  ];
  const classes = [
    { id: "cls_g1_1", gradeId: "g_g1", name: "1班", departmentId: "dep_g1", seriesId: "ser_1" },
    { id: "cls_g1_2", gradeId: "g_g1", name: "2班", departmentId: "dep_g1", seriesId: "ser_1" },
    { id: "cls_g2_1", gradeId: "g_g2", name: "1班", departmentId: "dep_g2", seriesId: "ser_2" }
  ];
  const questionTypes = [
    { id: "qt_1", gradeId: "g_g1", subjectId: "sub_1", name: "选择题" },
    { id: "qt_2", gradeId: "g_g1", subjectId: "sub_1", name: "填空题" },
    { id: "qt_3", gradeId: "g_g1", subjectId: "sub_1", name: "作文" },
    { id: "qt_4", gradeId: "g_g1", subjectId: "sub_2", name: "选择题" },
    { id: "qt_5", gradeId: "g_g1", subjectId: "sub_2", name: "解答题" }
  ];
  const reportIndexes = [
    { id: "ri_1", name: "平均分", formula: "总分合计 / 参考人数", remark: "班级与年级对比" },
    { id: "ri_2", name: "及格率", formula: "及格人数 / 参考人数", remark: "默认 60%" },
    { id: "ri_3", name: "优秀率", formula: "优秀人数 / 参考人数", remark: "默认 85%" },
    { id: "ri_4", name: "最高分", formula: "max(成绩)", remark: "" },
    { id: "ri_5", name: "最低分", formula: "min(成绩)", remark: "" }
  ];
  const gradeRanks = [
    { id: "gr_1", gradeId: "g_g1", name: "A", start: 90, end: 100, scoreHigh: 100, scoreLow: 90 },
    { id: "gr_2", gradeId: "g_g1", name: "B", start: 80, end: 89, scoreHigh: 89, scoreLow: 80 },
    { id: "gr_3", gradeId: "g_g1", name: "C", start: 70, end: 79, scoreHigh: 79, scoreLow: 70 },
    { id: "gr_4", gradeId: "g_g1", name: "D", start: 60, end: 69, scoreHigh: 69, scoreLow: 60 },
    { id: "gr_5", gradeId: "g_g1", name: "E", start: 0, end: 59, scoreHigh: 59, scoreLow: 0 }
  ];

  const teachers = [
    {
      id: "t_admin",
      username: "admin",
      password: "123456",
      name: "系统管理员",
      phone: "13800000000",
      role: "学校管理员",
      markingRole: "学科组长",
      reportRole: "校级报表",
      gradeId: "g_g1",
      classIds: [],
      manageClassIds: [],
      subjectId: ""
    },
    {
      id: "t_yw",
      username: "teacher",
      password: "123456",
      name: "王语文",
      phone: "13800000001",
      role: "任课教师",
      markingRole: "阅卷教师",
      reportRole: "教师报表",
      gradeId: "g_g1",
      classIds: ["cls_g1_1", "cls_g1_2"],
      manageClassIds: ["cls_g1_1"],
      subjectId: "sub_1"
    },
    {
      id: "t_sx",
      username: "math",
      password: "123456",
      name: "李数学",
      phone: "13800000002",
      role: "任课教师",
      markingRole: "阅卷教师",
      reportRole: "教师报表",
      gradeId: "g_g1",
      classIds: ["cls_g1_1"],
      manageClassIds: [],
      subjectId: "sub_2"
    }
  ];

  const studentNames = ["赵一", "钱二", "孙三", "李四", "周五", "吴六", "郑七", "王八", "冯九", "陈十", "褚十一", "卫十二"];
  const students = studentNames.map((name, i) => {
    const classId = i < 6 ? "cls_g1_1" : "cls_g1_2";
    const no = String(20260101 + i);
    return {
      id: "stu_" + (i + 1),
      name,
      uniqueNo: no,
      examNo: no,
      gradeId: "g_g1",
      classId,
      remark: "",
      departmentId: "dep_g1",
      seriesId: "ser_1",
      subjectCategory: "普通",
      password: "123456"
    };
  });

  const examId = "exam_demo";
  const sheetId = "sheet_demo";
  const questions = [
    { id: "q1", no: 1, type: "客观题", qType: "选择题", score: 3, answer: "A", options: "A,B,C,D", knowledge: "字音字形" },
    { id: "q2", no: 2, type: "客观题", qType: "选择题", score: 3, answer: "C", options: "A,B,C,D", knowledge: "成语运用" },
    { id: "q3", no: 3, type: "客观题", qType: "选择题", score: 3, answer: "B", options: "A,B,C,D", knowledge: "病句辨析" },
    { id: "q4", no: 4, type: "客观题", qType: "选择题", score: 3, answer: "D", options: "A,B,C,D", knowledge: "文言文" },
    { id: "q5", no: 5, type: "客观题", qType: "选择题", score: 3, answer: "A", options: "A,B,C,D", knowledge: "诗歌鉴赏" },
    { id: "q6", no: 6, type: "主观题", qType: "填空题", score: 10, answer: "", options: "", knowledge: "名句默写" },
    { id: "q7", no: 7, type: "主观题", qType: "解答题", score: 15, answer: "", options: "", knowledge: "现代文阅读" },
    { id: "q8", no: 8, type: "主观题", qType: "作文", score: 60, answer: "", options: "", knowledge: "写作" }
  ];

  const papers = students.map((stu, i) => {
    const answers = {
      q1: i % 3 === 0 ? "B" : "A",
      q2: i % 4 === 0 ? "A" : "C",
      q3: "B",
      q4: i % 5 === 0 ? "C" : "D",
      q5: "A"
    };
    return {
      id: "paper_" + (i + 1),
      examId,
      subjectId: "sub_1",
      studentId: stu.id,
      examNo: stu.examNo,
      objectiveAnswers: answers,
      subjectiveScores: {},
      comments: {},
      objectiveScore: 0,
      subjectiveScore: 0,
      totalScore: 0,
      status: "pending"
    };
  });

  return {
    school: { id: "sch001", name: "示例中学" },
    users: [
      { id: "u_admin", username: "admin", password: "123456", name: "系统管理员", role: "admin", teacherId: "t_admin" },
      { id: "u_teacher", username: "teacher", password: "123456", name: "王语文", role: "teacher", teacherId: "t_yw" },
      { id: "u_math", username: "math", password: "123456", name: "李数学", role: "teacher", teacherId: "t_sx" }
    ],
    grades,
    departments,
    series,
    classes,
    subjects,
    questionTypes,
    reportIndexes,
    gradeRanks,
    teachers,
    students,
    exams: [
      {
        id: examId,
        name: "2026学年第一学期高一期中考试",
        scope: "校考",
        itemType: "普通",
        examMode: "段考",
        xgkMode: "",
        examType: "唯一",
        markingMode: "先扫后阅",
        excludeZero: false,
        notRecorded: "未录学生不显示",
        decimalType: "两位小数",
        startDate: "2026-11-10",
        endDate: "2026-11-12",
        gradeId: "g_g1",
        subjects: [{ subjectId: "sub_1", assignedScore: false }],
        markingOpen: true,
        status: "marking"
      }
    ],
    sheets: [
      {
        id: sheetId,
        examId,
        subjectId: "sub_1",
        name: "高一期中语文答题卡",
        smartTemplate: true,
        secretLine: true,
        paperSize: "A4",
        layout: "两栏",
        isPublic: false,
        questions
      }
    ],
    papers,
    logs: [
      { id: "log_1", time: nowText(), user: "系统", action: "初始化", detail: "写入演示数据" }
    ]
  };
}

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(seed(), null, 2), "utf8");
  }
}

function load() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
}

function save(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf8");
}

function reset() {
  const db = seed();
  save(db);
  return db;
}

module.exports = { load, save, reset, uid, nowText, seed };
