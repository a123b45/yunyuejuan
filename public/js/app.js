(function () {
  var state = {
    user: null,
    school: { name: "示例中学" },
    boot: null
  };

  function toast(msg, type) {
    var $t = $("#toast");
    $t.removeClass("none ok error").addClass(type === "error" ? "error" : "ok").text(msg);
    setTimeout(function () { $t.addClass("none"); }, 1800);
  }

  function api(url, options) {
    options = options || {};
    return $.ajax({
      url: url,
      method: options.method || "GET",
      data: options.body ? JSON.stringify(options.body) : options.query,
      contentType: options.body ? "application/json" : undefined,
      dataType: "json"
    }).then(function (res) {
      if (res && res.ok === false) {
        toast(res.message || "操作失败", "error");
        return $.Deferred().reject(res).promise();
      }
      return res;
    }, function (xhr) {
      if (xhr.status === 401) {
        location.hash = "#/login";
      } else {
        toast("网络异常，请稍后重试", "error");
      }
      return $.Deferred().reject(xhr).promise();
    });
  }

  function hashRoute() {
    var h = location.hash.replace(/^#/, "") || "/login";
    var parts = h.split("?")[0].split("/").filter(Boolean);
    return { path: "/" + parts.join("/"), parts: parts, raw: h };
  }

  function go(path) {
    location.hash = "#" + path;
  }

  function optionHtml(list, valueKey, labelKey, selected, emptyLabel) {
    var html = emptyLabel ? '<option value="">' + emptyLabel + "</option>" : "";
    (list || []).forEach(function (item) {
      var val = item[valueKey];
      html += '<option value="' + val + '"' + (String(val) === String(selected) ? " selected" : "") + ">" + item[labelKey] + "</option>";
    });
    return html;
  }

  function nav(active) {
    var items = [
      ["entrance", "导航页", "#/entrance"],
      ["projects", "首页", "#/projects"],
      ["basic", "基础信息管理", "#/basic/grades"],
      ["logs", "操作日志", "#/logs"],
      ["teachers", "教师信息总台", "#/teachers"],
      ["students", "学生信息总台", "#/students"]
    ];
    var lis = items.map(function (it) {
      return '<li class="' + (active === it[0] ? "active" : "") + '"><a href="' + it[2] + '">' + it[1] + "</a></li>";
    }).join("");
    return (
      '<nav class="navbar navbar-default navbar-fixed-top page-banner">' +
        '<div class="container-fluid"><div class="navbar-header">' +
          '<button type="button" class="navbar-toggle collapsed" data-toggle="collapse" data-target="#nav-main">' +
            '<span class="icon-bar"></span><span class="icon-bar"></span><span class="icon-bar"></span>' +
          "</button>" +
          '<a class="navbar-brand" href="#/projects"><img src="/img/logo.png" alt="云阅卷"></a>' +
        "</div>" +
        '<div class="collapse navbar-collapse" id="nav-main">' +
          '<ul class="nav navbar-nav">' + lis + "</ul>" +
          '<ul class="nav navbar-nav navbar-right"><li class="dropdown">' +
            '<a href="#" class="dropdown-toggle" data-toggle="dropdown">' + (state.user ? state.user.name : "") + ' <b class="caret"></b></a>' +
            '<ul class="dropdown-menu">' +
              '<li><a href="#/account">账号管理</a></li>' +
              '<li><a href="#/sheets">答题卡管理</a></li>' +
              '<li><a href="javascript:;" id="btn-logout">退出登录</a></li>' +
            "</ul>" +
          "</li></ul>" +
        "</div></div>" +
      "</nav>"
    );
  }

  function layout(active, inner) {
    return nav(active) + '<div class="main-wrap">' + inner + '<div class="footer-copy">云阅卷平台 · 制卷 / 阅卷 / 报表 / 错题全流程</div></div>' +
      '<div class="help-fab" id="help-fab">使用帮助</div>';
  }

  function modal(id, title, body, footer) {
    return (
      '<div class="modal fade" id="' + id + '" tabindex="-1"><div class="modal-dialog"><div class="modal-content">' +
        '<div class="modal-header"><button type="button" class="close" data-dismiss="modal">×</button><h4 class="modal-title">' + title + "</h4></div>" +
        '<div class="modal-body">' + body + "</div>" +
        '<div class="modal-footer">' + (footer || '<button class="btn btn-default" data-dismiss="modal">退出</button><button class="btn btn-pri" id="' + id + '-ok">确认</button>') + "</div>" +
      "</div></div></div>"
    );
  }

  function ensureBoot() {
    if (state.boot) return $.Deferred().resolve(state.boot).promise();
    return api("/api/bootstrap").then(function (res) {
      state.boot = res;
      return res;
    });
  }

  function renderLogin() {
    $("#app").html(
      '<div class="login-page"><div class="login-card">' +
        '<img class="logo" src="/img/logo.png" alt="云阅卷">' +
        "<h1>云阅卷平台</h1>" +
        '<p class="hint">智能判分，随时随地网上阅卷</p>' +
        '<div class="form-group"><input class="form-control" id="login-user" placeholder="用户名" value="admin"></div>' +
        '<div class="form-group"><input class="form-control" id="login-pass" type="password" placeholder="密码" value="123456"></div>' +
        '<button class="btn btn-pri btn-block" id="btn-login">登录</button>' +
        '<p class="muted" style="margin-top:14px;">演示账号 admin / teacher / math，密码均为 123456</p>' +
      "</div></div>"
    );
  }

  function renderEntrance() {
    $("#app").html(
      '<div class="entrance-page">' +
        '<img class="entrance-logo" src="/img/logo.png" alt="">' +
        '<div class="entrance-copy">' +
          "<p>我们用心服务学校考试，争做优秀的云阅卷平台</p>" +
          "<p>智能判分，随时随地网上阅卷，阅卷更自由、评分更轻松</p>" +
          "<p>云端整理并存储考试数据，存储更长久、查找更方便</p>" +
          "<p>生成各种考试数据分析报表，分析更轻易、报表更全面</p>" +
        "</div>" +
        '<div class="entrance-actions">' +
          '<div class="entrance-card" data-go="#/projects"><img src="/img/entrance-make.png"><p>制卷端</p></div>' +
          '<div class="entrance-card" data-go="#/marking"><img src="/img/entrance-marking.png"><p>阅卷端</p></div>' +
          '<div class="entrance-card" data-go="#/reports"><img src="/img/entrance-report.png"><p>报表端</p></div>' +
          '<div class="entrance-card" data-go="#/wrong"><img src="/img/entrance-wrong.png"><p>错题端</p></div>' +
        "</div>" +
        '<div style="position:absolute;right:24px;top:24px;"><a href="#/projects">' + (state.user ? state.user.name : "") + '</a> · <a href="javascript:;" id="btn-logout">退出</a></div>' +
      "</div>"
    );
  }

  function renderProjects() {
    api("/api/exams").then(function (res) {
      var cards = "";
      if (!res.data.length) {
        cards = '<div class="empty-box"><img src="/img/empty.png"><p>暂时没有数据</p></div>';
      } else {
        cards = res.data.map(function (exam) {
          return (
            '<div class="exam-card">' +
              '<a class="title" href="#/exam/' + exam.id + '">' + exam.name + "</a>" +
              '<span class="col-pri" style="margin-left:12px;">' + exam.itemType + "</span>" +
              '<span style="margin-left:12px;color:#f0b400;">' + exam.examMode + "</span>" +
              '<div class="exam-meta">考试时间：' + exam.startDate + " ~ " + exam.endDate +
                "　年级：" + exam.gradeName +
                "　科目：" + (exam.subjectNames || "未设置") +
                "　阅卷模式：" + exam.markingMode +
                "　进度：" + exam.progress.markedCount + "/" + exam.progress.paperCount +
              "</div>" +
              '<div class="exam-actions">' +
                '<button class="btn btn-pri btn-sm btn-toggle" data-id="' + exam.id + '">' + (exam.markingOpen ? "关闭阅卷" : "开启阅卷") + "</button>" +
                '<a class="btn btn-pri btn-sm" href="#/exam/' + exam.id + '">进入</a>' +
                '<button class="btn btn-warning btn-sm btn-del-exam" data-id="' + exam.id + '">删除</button>' +
              "</div>" +
            "</div>"
          );
        }).join("");
      }
      $("#app").html(layout("projects",
        '<ol class="breadcrumb"><li class="active">考试管理</li></ol>' +
        '<div class="panel-card" style="padding:20px 16px 16px;position:relative;min-height:420px;">' +
          '<div style="text-align:center;margin-bottom:16px;"><a class="btn btn-pri" href="#/exam-create">创建考试</a></div>' +
          cards +
        "</div>"
      ));
    });
  }

  function renderExamCreate(editId) {
    ensureBoot().then(function (boot) {
      var loadExam = editId ? api("/api/exams/" + editId) : $.Deferred().resolve({ data: {} }).promise();
      loadExam.then(function (examRes) {
        var exam = examRes.data || {};
        var subjects = exam.subjects || [];
        $("#app").html(layout("projects",
          '<ol class="breadcrumb"><li><a href="#/projects">考试管理</a></li><li class="active">' + (editId ? "编辑考试" : "创建校考考试") + "</li></ol>" +
          '<div class="panel-card" style="padding:20px;"><form class="form-horizontal" id="exam-form">' +
            field("考试名称", '<input class="form-control" name="name" value="' + (exam.name || "") + '">') +
            radios("考试模式", "itemType", ["新高考", "普通", "文理"], exam.itemType || "普通") +
            radios("考试类型", "examMode", ["日清任务", "章节检测", "普通", "段考", "月考"], exam.examMode || "普通") +
            radios("阅卷模式", "markingMode", ["先扫后阅", "先阅后扫"], exam.markingMode || "先扫后阅") +
            radios("成绩位数", "decimalType", ["整数", "一位小数", "两位小数"], exam.decimalType || "两位小数") +
            field("考试时间", '<div class="row"><div class="col-sm-5"><input class="form-control" type="date" name="startDate" value="' + (exam.startDate || "") + '"></div><div class="col-sm-1" style="line-height:34px;">至</div><div class="col-sm-5"><input class="form-control" type="date" name="endDate" value="' + (exam.endDate || "") + '"></div></div>') +
            field("年级管理", '<select class="form-control" name="gradeId">' + optionHtml(boot.grades, "id", "name", exam.gradeId) + "</select>") +
            field("科目管理", '<div id="subject-box">' + boot.subjects.map(function (s) {
              var on = subjects.some(function (x) { return x.subjectId === s.id; });
              return '<span class="subject-chip' + (on ? " active" : "") + '" data-id="' + s.id + '">' + s.name + "</span>";
            }).join("") + "</div>") +
            '<div class="form-group"><div class="col-sm-offset-2 col-sm-9"><button type="button" class="btn btn-pri" id="btn-save-exam">保存</button> <a class="btn btn-default" href="#/projects">取消</a></div></div>' +
          "</form></div>"
        ));
        $("#btn-save-exam").on("click", function () {
          var body = formData($("#exam-form"));
          body.subjects = [];
          $(".subject-chip.active").each(function () {
            body.subjects.push({ subjectId: $(this).data("id"), assignedScore: false });
          });
          if (!body.subjects.length) return toast("请至少选择一个科目", "error");
          var req = editId ? api("/api/exams/" + editId, { method: "PUT", body: body }) : api("/api/exams", { method: "POST", body: body });
          req.then(function (r) {
            toast("保存成功");
            go("/exam/" + r.data.id);
          });
        });
      });
    });
  }

  function field(label, control) {
    return '<div class="form-group"><label class="col-sm-2 control-label required">' + label + '</label><div class="col-sm-9">' + control + "</div></div>";
  }
  function radios(label, name, list, current) {
    return field(label, list.map(function (v) {
      return '<label class="radio-inline"><input type="radio" name="' + name + '" value="' + v + '"' + (v === current ? " checked" : "") + "> " + v + "</label>";
    }).join(""));
  }
  function formData($form) {
    var obj = {};
    $form.serializeArray().forEach(function (it) { obj[it.name] = it.value; });
    return obj;
  }

  function renderExamDetail(id) {
    $.when(api("/api/exams/" + id), api("/api/sheets?examId=" + id), api("/api/papers?examId=" + id), ensureBoot()).then(function (examRes, sheetRes, paperRes, boot) {
      var exam = examRes.data;
      var sheets = sheetRes.data;
      var papers = paperRes.data;
      var subjectRows = (exam.subjects || []).map(function (s) {
        var subName = (boot.subjects.find(function (x) { return x.id === s.subjectId; }) || {}).name || s.subjectId;
        var sheet = sheets.find(function (x) { return x.subjectId === s.subjectId; });
        var count = papers.filter(function (p) { return p.subjectId === s.subjectId; }).length;
        return "<tr><td>" + subName + "</td><td>" + (sheet ? sheet.name : "未创建") + "</td><td>" + count + "</td><td>" +
          (sheet ? '<a href="#/sheet/' + sheet.id + '">编辑答题卡</a>' : '<a href="#/sheets?examId=' + exam.id + "&subjectId=" + s.subjectId + '">创建答题卡</a>') +
          '　<button class="btn btn-xs btn-pri btn-gen" data-sid="' + s.subjectId + '">生成答卷</button>' +
          '　<button class="btn btn-xs btn-pri btn-scan" data-sid="' + s.subjectId + '">模拟扫描</button>' +
          '　<a href="#/marking?examId=' + exam.id + "&subjectId=" + s.subjectId + '">去阅卷</a>' +
          "</td></tr>";
      }).join("");
      $("#app").html(layout("projects",
        '<ol class="breadcrumb"><li><a href="#/projects">考试管理</a></li><li class="active">' + exam.name + "</li></ol>" +
        '<div class="panel-card" style="padding:16px;margin-bottom:12px;">' +
          "<h4 style='margin-top:0;'>" + exam.name + "</h4>" +
          "<p>年级：" + exam.gradeName + "　模式：" + exam.itemType + " / " + exam.examMode + "　阅卷：" + (exam.markingOpen ? "已开启" : "未开启") + "</p>" +
          '<a class="btn btn-pri" href="#/exam-edit/' + exam.id + '">编辑考试</a> ' +
          '<button class="btn btn-pri" id="btn-toggle-detail">' + (exam.markingOpen ? "关闭阅卷" : "开启阅卷") + "</button> " +
          '<a class="btn btn-default" href="#/reports?examId=' + exam.id + '">查看报表</a>' +
        "</div>" +
        '<div class="panel-card" style="padding:16px;"><table class="table table-bordered"><thead><tr><th>科目</th><th>答题卡</th><th>答卷数</th><th>操作</th></tr></thead><tbody>' +
          (subjectRows || '<tr><td colspan="4">请先编辑考试并添加科目</td></tr>') +
        "</tbody></table></div>"
      ));
      $("#btn-toggle-detail").on("click", function () {
        api("/api/exams/" + id + "/toggle-marking", { method: "POST", body: {} }).then(function () { renderExamDetail(id); });
      });
      $(".btn-gen").on("click", function () {
        api("/api/exams/" + id + "/generate-papers", { method: "POST", body: { subjectId: $(this).data("sid") } }).then(function (r) {
          toast("已生成 " + r.created + " 份答卷");
          renderExamDetail(id);
        });
      });
      $(".btn-scan").on("click", function () {
        api("/api/exams/" + id + "/simulate-scan", { method: "POST", body: { subjectId: $(this).data("sid") } }).then(function (r) {
          toast("已识别 " + r.count + " 份客观题");
          renderExamDetail(id);
        });
      });
    });
  }

  function basicTabs(active) {
    var tabs = [
      ["grades", "年级管理"],
      ["ranks", "年级等级区间管理"],
      ["departments", "级部管理"],
      ["series", "系列管理"],
      ["classes", "班级管理"],
      ["subjects", "科目管理"],
      ["indexes", "报表指标管理"],
      ["qtypes", "题型管理"]
    ];
    return '<ul class="nav nav-tabs">' + tabs.map(function (t) {
      return '<li class="' + (active === t[0] ? "active" : "") + '"><a href="#/basic/' + t[0] + '">' + t[1] + "</a></li>";
    }).join("") + "</ul>";
  }

  function renderBasic(tab) {
    tab = tab || "grades";
    ensureBoot().then(function (boot) {
      var inner = "";
      if (tab === "grades") inner = tablePage("新增", ["序号", "类别", "年级名称", "操作"], boot.grades.map(function (g, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + g.category + "</td><td>" + g.name + '</td><td><a class="col-del btn-del" data-url="/api/grades/' + g.id + '">删除</a></td></tr>';
      }).join(""), "grade");
      if (tab === "ranks") inner = tablePage("新增", ["序号", "年级", "等级区间名称", "开始区间", "结束区间", "转换分上限", "转换分下限", "操作"], boot.gradeRanks.map(function (g, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + nameOf(boot.grades, g.gradeId) + "</td><td>" + g.name + "</td><td>" + g.start + "</td><td>" + g.end + "</td><td>" + g.scoreHigh + "</td><td>" + g.scoreLow + '</td><td><a class="col-del btn-del" data-url="/api/grade-ranks/' + g.id + '">删除</a></td></tr>';
      }).join(""), "rank");
      if (tab === "departments") inner = tablePage("新增", ["序号", "年级", "级部名称", "操作"], boot.departments.map(function (g, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + nameOf(boot.grades, g.gradeId) + "</td><td>" + g.name + '</td><td><a class="col-del btn-del" data-url="/api/departments/' + g.id + '">删除</a></td></tr>';
      }).join(""), "dep");
      if (tab === "series") inner = tablePage("新增", ["序号", "系列名称", "操作"], boot.series.map(function (g, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + g.name + '</td><td><a class="col-del btn-del" data-url="/api/series/' + g.id + '">删除</a></td></tr>';
      }).join(""), "series");
      if (tab === "classes") inner = tablePage("新增", ["序号", "年级", "班级", "级部", "系列", "操作"], boot.classes.map(function (g, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + nameOf(boot.grades, g.gradeId) + "</td><td>" + g.name + "</td><td>" + nameOf(boot.departments, g.departmentId) + "</td><td>" + nameOf(boot.series, g.seriesId) + '</td><td><a class="col-del btn-del" data-url="/api/classes/' + g.id + '">删除</a></td></tr>';
      }).join(""), "class");
      if (tab === "subjects") inner = tablePage("新增", ["序号", "科目名称", "操作"], boot.subjects.map(function (g, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + g.name + '</td><td><a class="col-del btn-del" data-url="/api/subjects/' + g.id + '">删除</a></td></tr>';
      }).join(""), "subject");
      if (tab === "indexes") inner = tablePage("新增", ["序号", "指标名称", "计算方式", "备注", "操作"], boot.reportIndexes.map(function (g, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + g.name + "</td><td>" + g.formula + "</td><td>" + g.remark + '</td><td><a class="col-del btn-del" data-url="/api/report-indexes/' + g.id + '">删除</a></td></tr>';
      }).join(""), "index");
      if (tab === "qtypes") inner = tablePage("新增", ["序号", "年级", "科目", "题型名称", "操作"], boot.questionTypes.map(function (g, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + nameOf(boot.grades, g.gradeId) + "</td><td>" + nameOf(boot.subjects, g.subjectId) + "</td><td>" + g.name + '</td><td><a class="col-del btn-del" data-url="/api/question-types/' + g.id + '">删除</a></td></tr>';
      }).join(""), "qtype");

      $("#app").html(layout("basic",
        '<ol class="breadcrumb"><li><a href="#/projects">考试管理</a></li><li class="active">基础信息管理</li></ol>' +
        '<div class="panel-card">' + basicTabs(tab) + inner + "</div>" +
        basicModals(boot)
      ));
    });
  }

  function nameOf(list, id) {
    var row = (list || []).find(function (x) { return x.id === id; });
    return row ? row.name : "";
  }

  function tablePage(addText, heads, rows, kind) {
    return '<div class="toolbar"><a href="javascript:;" class="btn-open-add" data-kind="' + kind + '">＋ ' + addText + "</a></div>" +
      '<div style="padding:0 16px 16px;"><table class="table table-bordered table-striped table-hover text-center"><thead><tr>' +
      heads.map(function (h) { return "<th class='text-center'>" + h + "</th>"; }).join("") +
      "</tr></thead><tbody>" + (rows || '<tr><td colspan="' + heads.length + '">暂无数据</td></tr>') + "</tbody></table></div>";
  }

  function basicModals(boot) {
    return modal("m-grade", "添加年级",
      '<div class="form-group"><label>类别</label><select class="form-control" id="f-grade-cat"><option>小学</option><option>初中</option><option selected>高中</option></select></div>' +
      '<div class="form-group"><label>年级名称</label><input class="form-control" id="f-grade-name"></div>'
    ) + modal("m-rank", "添加等级区间",
      '<div class="form-group"><label>年级</label><select class="form-control" id="f-rank-grade">' + optionHtml(boot.grades, "id", "name") + "</select></div>" +
      '<div class="form-group"><label>等级区间名称</label><input class="form-control" id="f-rank-name"></div>' +
      '<div class="form-group"><label>开始区间</label><input class="form-control" id="f-rank-start"></div>' +
      '<div class="form-group"><label>结束区间</label><input class="form-control" id="f-rank-end"></div>' +
      '<div class="form-group"><label>转换分上限</label><input class="form-control" id="f-rank-high"></div>' +
      '<div class="form-group"><label>转换分下限</label><input class="form-control" id="f-rank-low"></div>'
    ) + modal("m-dep", "添加级部",
      '<div class="form-group"><label>年级</label><select class="form-control" id="f-dep-grade">' + optionHtml(boot.grades, "id", "name") + "</select></div>" +
      '<div class="form-group"><label>级部名称</label><input class="form-control" id="f-dep-name"></div>'
    ) + modal("m-series", "添加系列",
      '<div class="form-group"><label>系列名称</label><input class="form-control" id="f-series-name"></div>'
    ) + modal("m-class", "添加班级",
      '<div class="form-group"><label>年级</label><select class="form-control" id="f-class-grade">' + optionHtml(boot.grades, "id", "name") + "</select></div>" +
      '<div class="form-group"><label>班级名称</label><input class="form-control" id="f-class-name"></div>' +
      '<div class="form-group"><label>级部</label><select class="form-control" id="f-class-dep">' + optionHtml(boot.departments, "id", "name", "", "无") + "</select></div>" +
      '<div class="form-group"><label>系列</label><select class="form-control" id="f-class-series">' + optionHtml(boot.series, "id", "name", "", "无") + "</select></div>"
    ) + modal("m-subject", "添加科目",
      '<div class="form-group"><label>科目名称</label><input class="form-control" id="f-subject-name"></div>'
    ) + modal("m-index", "添加报表指标",
      '<div class="form-group"><label>指标名称</label><input class="form-control" id="f-index-name"></div>' +
      '<div class="form-group"><label>计算方式</label><input class="form-control" id="f-index-formula"></div>' +
      '<div class="form-group"><label>备注</label><input class="form-control" id="f-index-remark"></div>'
    ) + modal("m-qtype", "添加题型",
      '<div class="form-group"><label>年级</label><select class="form-control" id="f-q-grade">' + optionHtml(boot.grades, "id", "name") + "</select></div>" +
      '<div class="form-group"><label>科目</label><select class="form-control" id="f-q-sub">' + optionHtml(boot.subjects, "id", "name") + "</select></div>" +
      '<div class="form-group"><label>题型名称</label><input class="form-control" id="f-q-name"></div>'
    );
  }

  function renderTeachers() {
    $.when(api("/api/teachers"), ensureBoot()).then(function (res, boot) {
      var rows = res.data.map(function (t) {
        return "<tr><td>" + t.username + "</td><td>" + t.name + "</td><td>" + t.role + "</td><td>" + (t.gradeName || "") + "</td><td>" + (t.classNames || "") + "</td><td>" + (t.manageClassNames || "") + "</td><td>" + (t.subjectName || "") + "</td><td>" + (t.phone || "") + "</td><td>" +
          '<a href="javascript:;" class="btn-reset-t" data-id="' + t.id + '">重置密码</a>　<a class="col-del btn-del" data-url="/api/teachers/' + t.id + '">删除</a></td></tr>';
      }).join("");
      $("#app").html(layout("teachers",
        '<ol class="breadcrumb"><li class="active">教师信息总台</li></ol>' +
        '<div class="panel-card"><div class="toolbar"><a href="javascript:;" id="btn-add-teacher">＋ 新增</a></div>' +
        '<div style="padding:0 16px 16px;"><table class="table table-bordered table-striped text-center"><thead><tr>' +
        ["用户名", "姓名", "角色", "年级", "任课班级", "管理班级", "科目", "手机号", "操作"].map(function (h) { return "<th class='text-center'>" + h + "</th>"; }).join("") +
        "</tr></thead><tbody>" + rows + "</tbody></table></div></div>" +
        modal("m-teacher", "新增教师",
          '<div class="form-group"><label>用户名</label><input class="form-control" id="f-t-user"></div>' +
          '<div class="form-group"><label>密码</label><input class="form-control" id="f-t-pass" value="123456"></div>' +
          '<div class="form-group"><label>姓名</label><input class="form-control" id="f-t-name"></div>' +
          '<div class="form-group"><label>手机号</label><input class="form-control" id="f-t-phone"></div>' +
          '<div class="form-group"><label>角色</label><select class="form-control" id="f-t-role"><option>学校管理员</option><option selected>任课教师</option><option>班主任</option></select></div>' +
          '<div class="form-group"><label>年级</label><select class="form-control" id="f-t-grade">' + optionHtml(boot.grades, "id", "name") + "</select></div>" +
          '<div class="form-group"><label>科目</label><select class="form-control" id="f-t-sub">' + optionHtml(boot.subjects, "id", "name", "", "无") + "</select></div>" +
          '<div class="form-group"><label>任课班级</label><select class="form-control" id="f-t-class">' + optionHtml(boot.classes, "id", "name", "", "无") + "</select></div>"
        )
      ));
    });
  }

  function renderStudents() {
    $.when(api("/api/students"), ensureBoot()).then(function (res, boot) {
      var rows = res.data.map(function (s) {
        return "<tr><td>" + s.name + "</td><td>" + s.uniqueNo + "</td><td>" + s.examNo + "</td><td>" + s.gradeName + "</td><td>" + s.className + "</td><td>" + (s.remark || "") + "</td><td>" + (s.departmentName || "") + "</td><td>" + (s.seriesName || "") + "</td><td>" + (s.subjectCategory || "") + "</td><td>" +
          '<a href="javascript:;" class="btn-reset-s" data-id="' + s.id + '">重置密码</a>　<a class="col-del btn-del" data-url="/api/students/' + s.id + '">删除</a></td></tr>';
      }).join("");
      $("#app").html(layout("students",
        '<ol class="breadcrumb"><li class="active">学生信息总台</li></ol>' +
        '<div class="panel-card"><div class="toolbar">' +
          '<a href="javascript:;" id="btn-add-student">＋ 新增</a>' +
          '<a href="javascript:;" id="btn-import-student">导入数据</a>' +
          '<a href="javascript:;" id="btn-reset-grade">年级学生密码重置</a>' +
        "</div>" +
        '<div style="padding:0 16px 16px;"><table class="table table-bordered table-striped text-center"><thead><tr>' +
        ["姓名", "唯一号", "考号", "年级", "班级", "备注", "级部", "系列", "科目类别", "操作"].map(function (h) { return "<th class='text-center'>" + h + "</th>"; }).join("") +
        "</tr></thead><tbody>" + rows + "</tbody></table></div></div>" +
        modal("m-student", "新增学生",
          '<div class="form-group"><label>姓名</label><input class="form-control" id="f-s-name"></div>' +
          '<div class="form-group"><label>唯一号</label><input class="form-control" id="f-s-no"></div>' +
          '<div class="form-group"><label>年级</label><select class="form-control" id="f-s-grade">' + optionHtml(boot.grades, "id", "name") + "</select></div>" +
          '<div class="form-group"><label>班级</label><select class="form-control" id="f-s-class">' + optionHtml(boot.classes, "id", "name") + "</select></div>"
        ) +
        modal("m-import", "导入学生",
          '<p class="muted">每行：姓名,唯一号,年级名称,班级名称。例如：张三,20260999,高一,1班</p>' +
          '<textarea class="form-control" id="f-import" rows="8"></textarea>'
        )
      ));
    });
  }

  function renderSheets(query) {
    $.when(api("/api/sheets"), api("/api/exams"), ensureBoot()).then(function (sheetRes, examRes, boot) {
      var rows = sheetRes.data.map(function (s) {
        return "<tr><td>" + s.examName + "</td><td>" + s.subjectName + "</td><td>" + s.name + "</td><td>" + s.questionCount + "</td><td>" + s.totalScore + "</td><td>" + s.paperSize + "</td><td>" + s.layout + "</td><td>" +
          '<a href="#/sheet/' + s.id + '">编辑</a>　<a class="col-del btn-del" data-url="/api/sheets/' + s.id + '">删除</a></td></tr>';
      }).join("");
      $("#app").html(layout("projects",
        '<ol class="breadcrumb"><li class="active">答题卡</li></ol>' +
        '<div class="panel-card"><div class="toolbar"><a href="javascript:;" id="btn-add-sheet">＋ 创建新的答题卡</a></div>' +
        '<div style="padding:0 16px 16px;"><table class="table table-bordered table-striped text-center"><thead><tr>' +
        ["考试项目", "科目", "试卷名称", "题目数", "满分", "纸张大小", "题卡布局", "操作"].map(function (h) { return "<th class='text-center'>" + h + "</th>"; }).join("") +
        "</tr></thead><tbody>" + (rows || '<tr><td colspan="8">暂无答题卡</td></tr>') + "</tbody></table></div></div>" +
        modal("m-sheet", "创建答题卡",
          '<div class="form-group"><label>考试项目</label><select class="form-control" id="f-sh-exam">' + optionHtml(examRes.data, "id", "name", query.examId) + "</select></div>" +
          '<div class="form-group"><label>考试科目</label><select class="form-control" id="f-sh-sub">' + optionHtml(boot.subjects, "id", "name", query.subjectId) + "</select></div>" +
          '<div class="form-group"><label>试卷名称</label><input class="form-control" id="f-sh-name"></div>' +
          '<div class="form-group"><label>纸张大小</label><select class="form-control" id="f-sh-size"><option>A4</option><option>A3</option><option>B4</option></select></div>' +
          '<div class="form-group"><label>题卡布局</label><select class="form-control" id="f-sh-layout"><option>两栏</option><option>三栏</option></select></div>' +
          '<div class="checkbox"><label><input type="checkbox" id="f-sh-secret" checked> 密封线</label></div>'
        )
      ));
      if (query.examId) $("#m-sheet").modal("show");
    });
  }

  function renderSheetEdit(id) {
    api("/api/sheets").then(function (res) {
      var sheet = res.data.find(function (s) { return s.id === id; });
      if (!sheet) return toast("答题卡不存在", "error");
      var qRows = (sheet.questions || []).map(function (q, i) {
        return "<tr data-i='" + i + "'>" +
          "<td><input class='form-control input-sm q-no' value='" + q.no + "'></td>" +
          "<td><select class='form-control input-sm q-type'><option" + (q.type === "客观题" ? " selected" : "") + ">客观题</option><option" + (q.type === "主观题" ? " selected" : "") + ">主观题</option></select></td>" +
          "<td><input class='form-control input-sm q-qtype' value='" + (q.qType || "") + "'></td>" +
          "<td><input class='form-control input-sm q-score' value='" + q.score + "'></td>" +
          "<td><input class='form-control input-sm q-answer' value='" + (q.answer || "") + "'></td>" +
          "<td><input class='form-control input-sm q-know' value='" + (q.knowledge || "") + "'></td>" +
          "<td><a class='col-del btn-del-q'>删除</a></td></tr>";
      }).join("");
      var preview = (sheet.questions || []).map(function (q) {
        if (q.type === "客观题") {
          return '<div class="q-block">' + q.no + ". " + ["A", "B", "C", "D"].map(function (x) { return '<span class="bubble">' + x + "</span>"; }).join("") + " （" + q.score + "分）</div>";
        }
        return '<div class="q-block">' + q.no + ". " + (q.qType || "主观题") + " （" + q.score + "分）<div style='height:48px;border-bottom:1px solid #ccc;margin-top:8px;'></div></div>";
      }).join("");
      $("#app").html(layout("projects",
        '<ol class="breadcrumb"><li><a href="#/sheets">答题卡</a></li><li class="active">' + sheet.name + "</li></ol>" +
        '<div class="row"><div class="col-sm-7"><div class="panel-card" style="padding:16px;">' +
          "<p>考试：" + sheet.examName + "　科目：" + sheet.subjectName + "　布局：" + sheet.layout + "　纸张：" + sheet.paperSize + "</p>" +
          '<button class="btn btn-pri btn-sm" id="btn-add-q">添加题目</button> <button class="btn btn-pri btn-sm" id="btn-save-sheet">保存答题卡</button>' +
          '<table class="table table-bordered" style="margin-top:12px;" id="q-table"><thead><tr><th>题号</th><th>类型</th><th>题型</th><th>分值</th><th>答案</th><th>知识点</th><th></th></tr></thead><tbody>' + qRows + "</tbody></table>" +
        '</div></div><div class="col-sm-5"><div class="sheet-preview"><h3>' + sheet.name + "</h3>" + preview + "</div></div></div>"
      ));
      $("#btn-add-q").on("click", function () {
        var n = $("#q-table tbody tr").length + 1;
        $("#q-table tbody").append("<tr><td><input class='form-control input-sm q-no' value='" + n + "'></td><td><select class='form-control input-sm q-type'><option>客观题</option><option>主观题</option></select></td><td><input class='form-control input-sm q-qtype' value='选择题'></td><td><input class='form-control input-sm q-score' value='3'></td><td><input class='form-control input-sm q-answer' value='A'></td><td><input class='form-control input-sm q-know'></td><td><a class='col-del btn-del-q'>删除</a></td></tr>");
      });
      $("#btn-save-sheet").on("click", function () {
        var questions = [];
        $("#q-table tbody tr").each(function (i) {
          questions.push({
            id: (sheet.questions[i] && sheet.questions[i].id) || ("q_" + Date.now() + "_" + i),
            no: Number($(this).find(".q-no").val()),
            type: $(this).find(".q-type").val(),
            qType: $(this).find(".q-qtype").val(),
            score: Number($(this).find(".q-score").val()),
            answer: $(this).find(".q-answer").val(),
            options: "A,B,C,D",
            knowledge: $(this).find(".q-know").val()
          });
        });
        api("/api/sheets/" + id, { method: "PUT", body: { questions: questions } }).then(function () {
          toast("答题卡已保存");
          renderSheetEdit(id);
        });
      });
    });
  }

  function queryOf() {
    var q = {};
    var s = (location.hash.split("?")[1] || "");
    s.split("&").forEach(function (p) {
      if (!p) return;
      var kv = p.split("=");
      q[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || "");
    });
    return q;
  }

  function renderMarking() {
    var q = queryOf();
    api("/api/marking/tasks").then(function (res) {
      var tasks = res.data;
      if (q.examId) tasks = tasks.filter(function (t) { return t.examId === q.examId; });
      if (q.subjectId) tasks = tasks.filter(function (t) { return t.subjectId === q.subjectId; });
      var rows = tasks.map(function (t) {
        return "<tr><td>" + t.examName + "</td><td>" + t.subjectName + "</td><td>第" + t.questionNo + "题</td><td>" + t.qType + "</td><td>" + t.score + "</td><td>" + t.pending + "/" + t.total + "</td><td>" +
          (t.pending ? '<a class="btn btn-pri btn-xs" href="#/marking-do?examId=' + t.examId + "&subjectId=" + t.subjectId + "&questionId=" + t.questionId + '">开始阅卷</a>' : "已完成") +
          "</td></tr>";
      }).join("");
      $("#app").html(layout("projects",
        '<ol class="breadcrumb"><li class="active">阅卷端</li></ol>' +
        '<div class="panel-card" style="padding:16px;"><p class="muted">仅显示已开启阅卷的考试。请先在制卷端生成答卷、模拟扫描并开启阅卷。</p>' +
        '<table class="table table-bordered table-striped text-center"><thead><tr><th>考试</th><th>科目</th><th>题目</th><th>题型</th><th>满分</th><th>待阅/总数</th><th>操作</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="7">暂无待阅任务</td></tr>') + "</tbody></table></div>"
      ));
    });
  }

  function renderMarkingDo() {
    var q = queryOf();
    api("/api/marking/next", { query: q }).then(function (res) {
      if (res.done) {
        $("#app").html(layout("projects", '<div class="panel-card empty-box"><p>本题已全部阅完</p><a class="btn btn-pri" href="#/marking">返回任务列表</a></div>'));
        return;
      }
      var d = res.data;
      var max = Number(d.question.score);
      var btns = "";
      for (var i = 0; i <= max; i++) btns += '<button class="btn btn-default btn-score" data-score="' + i + '">' + i + "</button>";
      $("#app").html(layout("projects",
        '<ol class="breadcrumb"><li><a href="#/marking">阅卷端</a></li><li class="active">第' + d.question.no + "题</li></ol>" +
        '<div class="mark-layout"><div class="mark-paper">' +
          "<h4>" + d.examName + " · " + d.subjectName + "</h4>" +
          "<p>考号：" + d.examNo + "　班级：" + d.className + "　（阅卷时隐去姓名）</p>" +
          "<hr><p><b>第" + d.question.no + "题　" + d.question.qType + "　满分 " + d.question.score + "</b></p>" +
          "<p>知识点：" + (d.question.knowledge || "未标注") + "</p>" +
          '<div style="min-height:180px;border:1px dashed #d8c98a;padding:12px;background:#fff;">考生作答区域（演示环境以题块代替扫描图像）</div>' +
        '</div><div class="mark-side">' +
          "<p>给分</p><div class='score-btns'>" + btns + "</div>" +
          '<div class="form-group"><input class="form-control" id="mark-score" placeholder="输入分数"></div>' +
          '<div class="form-group"><textarea class="form-control" id="mark-comment" placeholder="评语（可选）"></textarea></div>' +
          '<button class="btn btn-pri btn-block" id="btn-submit-score">提交并下一份</button>' +
        "</div></div>"
      ));
      $(".btn-score").on("click", function () { $("#mark-score").val($(this).data("score")); });
      $("#btn-submit-score").on("click", function () {
        api("/api/marking/score", { method: "POST", body: { paperId: d.paperId, questionId: d.question.id, score: $("#mark-score").val(), comment: $("#mark-comment").val() } }).then(function () {
          toast("已提交");
          renderMarkingDo();
        });
      });
    });
  }

  function renderReports() {
    var q = queryOf();
    api("/api/exams").then(function (examRes) {
      var examId = q.examId || ((examRes.data[0] || {}).id);
      if (!examId) {
        $("#app").html(layout("projects", '<div class="empty-box">暂无考试</div>'));
        return;
      }
      var exam = examRes.data.find(function (e) { return e.id === examId; }) || examRes.data[0];
      var subjectId = q.subjectId || ((exam.subjects[0] || {}).subjectId) || "";
      api("/api/reports/" + exam.id + (subjectId ? "?subjectId=" + subjectId : "")).then(function (res) {
        var d = res.data;
        var examOpts = optionHtml(examRes.data, "id", "name", exam.id);
        $("#app").html(layout("projects",
          '<ol class="breadcrumb"><li class="active">报表端</li></ol>' +
          '<div class="panel-card" style="padding:16px;margin-bottom:12px;">' +
            '<select class="form-control" id="rep-exam" style="width:280px;display:inline-block;">' + examOpts + "</select> " +
            "<span class='muted'>科目：" + d.subjectName + "</span>" +
          "</div>" +
          '<div class="stat-grid">' +
            stat("参考人数", d.summary.count) + stat("平均分", d.summary.avg) + stat("最高分", d.summary.max) +
            stat("最低分", d.summary.min) + stat("及格率", d.summary.passRate + "%") + stat("优秀率", d.summary.excellentRate + "%") +
          "</div>" +
          '<div class="panel-card" style="padding:16px;margin-bottom:12px;"><h4>班级统计</h4><table class="table table-bordered text-center"><thead><tr><th>班级</th><th>人数</th><th>平均分</th><th>最高分</th><th>最低分</th><th>及格率</th><th>优秀率</th></tr></thead><tbody>' +
            d.classStats.map(function (c) { return "<tr><td>" + c.className + "</td><td>" + c.count + "</td><td>" + c.avg + "</td><td>" + c.max + "</td><td>" + c.min + "</td><td>" + c.passRate + "%</td><td>" + c.excellentRate + "%</td></tr>"; }).join("") +
          "</tbody></table></div>" +
          '<div class="panel-card" style="padding:16px;"><h4>成绩明细</h4><table class="table table-bordered table-striped text-center"><thead><tr><th>排名</th><th>姓名</th><th>考号</th><th>班级</th><th>客观分</th><th>主观分</th><th>总分</th><th>状态</th></tr></thead><tbody>' +
            d.rows.map(function (r, i) { return "<tr><td>" + (i + 1) + "</td><td>" + r.name + "</td><td>" + r.examNo + "</td><td>" + r.className + "</td><td>" + r.objectiveScore + "</td><td>" + r.subjectiveScore + "</td><td>" + r.totalScore + "</td><td>" + r.status + "</td></tr>"; }).join("") +
          "</tbody></table></div>"
        ));
        $("#rep-exam").on("change", function () { go("/reports?examId=" + $(this).val()); });
      });
    });
  }

  function stat(label, value) {
    return '<div class="stat-item"><span class="muted">' + label + "</span><b>" + value + "</b></div>";
  }

  function renderWrong() {
    var q = queryOf();
    api("/api/exams").then(function (examRes) {
      var examId = q.examId || ((examRes.data[0] || {}).id);
      if (!examId) {
        $("#app").html(layout("projects", '<div class="empty-box">暂无考试</div>'));
        return;
      }
      api("/api/wrong/" + examId).then(function (res) {
        var rows = res.data.items.map(function (it) {
          return "<tr><td>" + it.studentName + "</td><td>" + it.className + "</td><td>第" + it.questionNo + "题</td><td>" + it.qType + "</td><td>" + (it.knowledge || "") + "</td><td>" + (it.answer || "") + "</td><td>" + (it.key || "") + "</td><td>" + it.score + "/" + it.fullScore + "</td></tr>";
        }).join("");
        $("#app").html(layout("projects",
          '<ol class="breadcrumb"><li class="active">错题端</li></ol>' +
          '<div class="panel-card" style="padding:16px;margin-bottom:12px;"><select class="form-control" id="wrong-exam" style="width:280px;">' + optionHtml(examRes.data, "id", "name", examId) + "</select></div>" +
          '<div class="panel-card" style="padding:16px;"><table class="table table-bordered table-striped text-center"><thead><tr><th>姓名</th><th>班级</th><th>题号</th><th>题型</th><th>知识点</th><th>作答/评语</th><th>正确答案</th><th>得分</th></tr></thead><tbody>' +
          (rows || '<tr><td colspan="8">暂无错题，完成扫描和阅卷后会自动汇总</td></tr>') +
          "</tbody></table></div>"
        ));
        $("#wrong-exam").on("change", function () { go("/wrong?examId=" + $(this).val()); });
      });
    });
  }

  function renderLogs() {
    api("/api/logs").then(function (res) {
      var rows = res.data.map(function (l) {
        return "<tr><td>" + l.time + "</td><td>" + l.user + "</td><td>" + l.action + "</td><td>" + l.detail + "</td></tr>";
      }).join("");
      $("#app").html(layout("logs",
        '<ol class="breadcrumb"><li class="active">操作日志</li></ol>' +
        '<div class="panel-card" style="padding:16px;"><table class="table table-bordered table-striped"><thead><tr><th>时间</th><th>用户</th><th>动作</th><th>详情</th></tr></thead><tbody>' + rows + "</tbody></table></div>"
      ));
    });
  }

  function renderAccount() {
    $("#app").html(layout("projects",
      '<ol class="breadcrumb"><li class="active">账号管理</li></ol>' +
      '<div class="panel-card" style="padding:20px;max-width:520px;">' +
        "<p>当前账号：" + state.user.username + "</p>" +
        "<p>姓名：" + state.user.name + "</p>" +
        "<p>角色：" + (state.user.role === "admin" ? "学校管理员" : "教师") + "</p>" +
        "<p>学校：" + state.school.name + "</p>" +
        '<button class="btn btn-warning" id="btn-reset-demo">恢复演示数据</button>' +
      "</div>"
    ));
  }

  function bindGlobal() {
    $(document).off(".yyj");
    $(document).on("click.yyj", "#btn-login", function () {
      api("/api/login", { method: "POST", body: { username: $("#login-user").val(), password: $("#login-pass").val() } }).then(function (res) {
        state.user = res.user;
        state.school = res.school;
        state.boot = null;
        go("/entrance");
      });
    });
    $(document).on("click.yyj", "#btn-logout", function () {
      api("/api/logout", { method: "POST", body: {} }).then(function () {
        state.user = null;
        go("/login");
      });
    });
    $(document).on("click.yyj", ".entrance-card", function () { location.hash = $(this).data("go"); });
    $(document).on("click.yyj", ".subject-chip", function () { $(this).toggleClass("active"); });
    $(document).on("click.yyj", ".btn-toggle", function () {
      var id = $(this).data("id");
      api("/api/exams/" + id + "/toggle-marking", { method: "POST", body: {} }).then(renderProjects);
    });
    $(document).on("click.yyj", ".btn-del-exam", function () {
      if (!confirm("确定删除该考试？")) return;
      api("/api/exams/" + $(this).data("id"), { method: "DELETE" }).then(renderProjects);
    });
    $(document).on("click.yyj", ".btn-del", function () {
      if (!confirm("确定删除？")) return;
      var url = $(this).data("url");
      api(url, { method: "DELETE" }).then(function () {
        state.boot = null;
        render();
      });
    });
    $(document).on("click.yyj", ".btn-open-add", function () {
      var map = { grade: "#m-grade", rank: "#m-rank", dep: "#m-dep", series: "#m-series", class: "#m-class", subject: "#m-subject", index: "#m-index", qtype: "#m-qtype" };
      $(map[$(this).data("kind")]).modal("show");
    });
    $(document).on("click.yyj", "#m-grade-ok", function () {
      api("/api/grades", { method: "POST", body: { category: $("#f-grade-cat").val(), name: $("#f-grade-name").val() } }).then(afterSave);
    });
    $(document).on("click.yyj", "#m-rank-ok", function () {
      api("/api/grade-ranks", { method: "POST", body: { gradeId: $("#f-rank-grade").val(), name: $("#f-rank-name").val(), start: $("#f-rank-start").val(), end: $("#f-rank-end").val(), scoreHigh: $("#f-rank-high").val(), scoreLow: $("#f-rank-low").val() } }).then(afterSave);
    });
    $(document).on("click.yyj", "#m-dep-ok", function () {
      api("/api/departments", { method: "POST", body: { gradeId: $("#f-dep-grade").val(), name: $("#f-dep-name").val() } }).then(afterSave);
    });
    $(document).on("click.yyj", "#m-series-ok", function () {
      api("/api/series", { method: "POST", body: { name: $("#f-series-name").val() } }).then(afterSave);
    });
    $(document).on("click.yyj", "#m-class-ok", function () {
      api("/api/classes", { method: "POST", body: { gradeId: $("#f-class-grade").val(), name: $("#f-class-name").val(), departmentId: $("#f-class-dep").val(), seriesId: $("#f-class-series").val() } }).then(afterSave);
    });
    $(document).on("click.yyj", "#m-subject-ok", function () {
      api("/api/subjects", { method: "POST", body: { name: $("#f-subject-name").val() } }).then(afterSave);
    });
    $(document).on("click.yyj", "#m-index-ok", function () {
      api("/api/report-indexes", { method: "POST", body: { name: $("#f-index-name").val(), formula: $("#f-index-formula").val(), remark: $("#f-index-remark").val() } }).then(afterSave);
    });
    $(document).on("click.yyj", "#m-qtype-ok", function () {
      api("/api/question-types", { method: "POST", body: { gradeId: $("#f-q-grade").val(), subjectId: $("#f-q-sub").val(), name: $("#f-q-name").val() } }).then(afterSave);
    });
    $(document).on("click.yyj", "#btn-add-teacher", function () { $("#m-teacher").modal("show"); });
    $(document).on("click.yyj", "#m-teacher-ok", function () {
      var classId = $("#f-t-class").val();
      api("/api/teachers", { method: "POST", body: { username: $("#f-t-user").val(), password: $("#f-t-pass").val(), name: $("#f-t-name").val(), phone: $("#f-t-phone").val(), role: $("#f-t-role").val(), gradeId: $("#f-t-grade").val(), subjectId: $("#f-t-sub").val(), classIds: classId ? [classId] : [], manageClassIds: [] } }).then(afterSave);
    });
    $(document).on("click.yyj", ".btn-reset-t", function () {
      api("/api/teachers/" + $(this).data("id") + "/reset-password", { method: "POST", body: {} }).then(function () { toast("密码已重置为 123456"); });
    });
    $(document).on("click.yyj", "#btn-add-student", function () { $("#m-student").modal("show"); });
    $(document).on("click.yyj", "#m-student-ok", function () {
      api("/api/students", { method: "POST", body: { name: $("#f-s-name").val(), uniqueNo: $("#f-s-no").val(), gradeId: $("#f-s-grade").val(), classId: $("#f-s-class").val() } }).then(afterSave);
    });
    $(document).on("click.yyj", ".btn-reset-s", function () {
      api("/api/students/" + $(this).data("id") + "/reset-password", { method: "POST", body: {} }).then(function () { toast("密码已重置为 123456"); });
    });
    $(document).on("click.yyj", "#btn-reset-grade", function () {
      api("/api/students/reset-grade-password", { method: "POST", body: {} }).then(function () { toast("已重置全部学生密码"); });
    });
    $(document).on("click.yyj", "#btn-import-student", function () { $("#m-import").modal("show"); });
    $(document).on("click.yyj", "#m-import-ok", function () {
      var rows = $("#f-import").val().split(/\n/).map(function (line) {
        var p = line.split(/,|，/);
        return { name: (p[0] || "").trim(), uniqueNo: (p[1] || "").trim(), gradeName: (p[2] || "").trim(), className: (p[3] || "").trim() };
      }).filter(function (r) { return r.name && r.uniqueNo; });
      api("/api/students/import", { method: "POST", body: { rows: rows } }).then(function (r) {
        toast("成功导入 " + r.count + " 人");
        afterSave();
      });
    });
    $(document).on("click.yyj", "#btn-add-sheet", function () { $("#m-sheet").modal("show"); });
    $(document).on("click.yyj", "#m-sheet-ok", function () {
      api("/api/sheets", { method: "POST", body: { examId: $("#f-sh-exam").val(), subjectId: $("#f-sh-sub").val(), name: $("#f-sh-name").val() || "答题卡", paperSize: $("#f-sh-size").val(), layout: $("#f-sh-layout").val(), secretLine: $("#f-sh-secret").is(":checked") } }).then(function (r) {
        toast("答题卡已创建");
        go("/sheet/" + r.data.id);
      });
    });
    $(document).on("click.yyj", ".btn-del-q", function () { $(this).closest("tr").remove(); });
    $(document).on("click.yyj", "#btn-reset-demo", function () {
      if (!confirm("恢复演示数据将清空当前操作，确定继续？")) return;
      api("/api/reset-demo", { method: "POST", body: {} }).then(function () {
        state.boot = null;
        toast("已恢复演示数据");
        go("/projects");
      });
    });
    $(document).on("click.yyj", "#help-fab", function () {
      alert("全流程：基础信息 → 创建考试 → 答题卡 → 生成答卷 → 模拟扫描 → 开启阅卷 → 阅卷给分 → 报表 / 错题");
    });
  }

  function closeModals() {
    $(".modal").modal("hide");
    $(".modal-backdrop").remove();
    $("body").removeClass("modal-open").css("padding-right", "");
  }

  function afterSave() {
    closeModals();
    state.boot = null;
    toast("保存成功");
    render();
  }

  function render() {
    var route = hashRoute();
    var parts = route.parts;
    if (!state.user && parts[0] !== "login") {
      api("/api/me").then(function (res) {
        state.user = res.user;
        state.school = res.school;
        render();
      }, function () {
        renderLogin();
      });
      return;
    }
    if (parts[0] === "login") return renderLogin();
    if (parts[0] === "entrance") return renderEntrance();
    if (parts[0] === "projects") return renderProjects();
    if (parts[0] === "exam-create") return renderExamCreate();
    if (parts[0] === "exam-edit") return renderExamCreate(parts[1]);
    if (parts[0] === "exam") return renderExamDetail(parts[1]);
    if (parts[0] === "basic") return renderBasic(parts[1]);
    if (parts[0] === "teachers") return renderTeachers();
    if (parts[0] === "students") return renderStudents();
    if (parts[0] === "sheets") return renderSheets(queryOf());
    if (parts[0] === "sheet") return renderSheetEdit(parts[1]);
    if (parts[0] === "marking") return renderMarking();
    if (parts[0] === "marking-do") return renderMarkingDo();
    if (parts[0] === "reports") return renderReports();
    if (parts[0] === "wrong") return renderWrong();
    if (parts[0] === "logs") return renderLogs();
    if (parts[0] === "account") return renderAccount();
    renderEntrance();
  }

  bindGlobal();
  $(window).on("hashchange", render);
  if (!location.hash) location.hash = "#/login";
  else render();
})();
