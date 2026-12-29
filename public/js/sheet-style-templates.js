/* 学校答题卡样式模板：按科目存放。模板只提供版式外观，不包含具体题目。
 * 来源：湖大附中期中考试高三语文答题卡定稿（附件 PDF，与项目 t1.pdf 逐字节一致；字段对照已保存的 t1）。
 * 以后某科目有自己的定稿时，在 bySubject 里加一项即可。
 */
(function (root) {
  var sharedAppearance = {
    headerStyle: "样例条码",
    examNoMode: "填涂",
    examNoDigits: 11,
    cornerMark: "横块",
    cornerMarkCount: 8,
    pageGap: 8,
    pageMargin: 45,
    pageMarginH: 45,
    pageMarginV: 55,
    pageMarginAxis: "水平",
    choiceGap: 5,
    choiceOptionVGap: 0,
    choiceItemGap: 50,
    choiceItemVGap: 0,
    answerLineGap: 18,
    answerLineStyle: "紧凑",
    fillStyle: "括号",
    sheetColor: "白色",
    redCard: true,
    verticalObj: true,
    abPaper: false,
    pageFill: true
  };
  root.SheetStyleTemplates = {
    sharedName: "学校通用外观（湖大附中语文定稿）",
    shared: sharedAppearance,
    bySubject: {
      "语文": {
        name: "湖大附中高三语文定稿",
        source: "湖大附中期中考试高三语文答题卡",
        appearance: sharedAppearance,
        paper: { paperSize: "A3", layout: "三栏", landscape: true },
        essay: { lineCount: 71, itemCols: 17, essayPageCols: [17, 16, 16], essayStartPage: 4 }
      }
    }
  };
})(typeof window !== "undefined" ? window : this);
