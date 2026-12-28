"""Produce a vector PDF from the editor's physical layout and original page objects."""
import json
from pathlib import Path
import sys
import pymupdf as pdf

MM = 72 / 25.4
RED = (0.75, 0.12, 0.12)
GRAY = (0.55, 0.55, 0.55)


def text(page, x, y, value, size, limit, center=False, color=(0, 0, 0)):
    width = len(value) * size
    size *= min(1, limit / max(.01, width))
    if center:
        x -= len(value) * size / 2
    page.insert_text((x, y), value, fontsize=size, fontname="china-s", color=color)


def marks(page, w, h):
    s = 5.2 * MM
    inset = 3.2 * MM
    boxes = [
        (inset, inset), (w - inset - s, inset),
        (inset, h - inset - s), (w - inset - s, h - inset - s),
    ]
    for x, y in boxes:
        page.draw_rect(pdf.Rect(x, y, x + s, y + s), fill=(0, 0, 0), width=0)
    # mid marks between thirds on long edge
    for frac in (1 / 3, 2 / 3):
        x = w * frac - s / 2
        page.draw_rect(pdf.Rect(x, inset, x + s, inset + s * .45), fill=(0, 0, 0), width=0)
        page.draw_rect(pdf.Rect(x, h - inset - s * .45, x + s, h - inset), fill=(0, 0, 0), width=0)


def column_frames(page, cols, width, height):
    margin_x, margin_y, gap, footer = 9 * MM, 7 * MM, 3.5 * MM, 10 * MM
    col_w = (width - 2 * margin_x - (cols - 1) * gap) / cols
    warn = "请在各题目的答题区域内作答，超出黑色矩形边框限定区域的答案无效！"
    for i in range(cols):
        x0 = margin_x + i * (col_w + gap)
        box = pdf.Rect(x0, margin_y, x0 + col_w, height - footer)
        page.draw_rect(box, color=RED, width=1.1)
        text(page, x0 + 2 * MM, margin_y + 4.2 * MM, warn, 7.2, col_w - 4 * MM, color=RED)
        text(page, x0 + col_w / 2, height - footer + 6.5 * MM,
             f"第{i + 1}页", 8, col_w * .8, True)


def header_template(page, sheet, width, height, cols):
    margin_x, gap = 9 * MM, 3.5 * MM
    col_w = (width - 2 * margin_x - (cols - 1) * gap) / cols
    x0, y0 = margin_x, 7 * MM
    text(page, x0 + col_w / 2, y0 + 8 * MM, sheet.get("name") or "答题卡", 13, col_w - 4 * MM, True)
    y = y0 + 14 * MM
    text(page, x0 + 2 * MM, y, "姓名", 9, 20)
    for i in range(8):
        r = pdf.Rect(x0 + 14 * MM + i * 5.2 * MM, y - 3.2 * MM, x0 + 18.6 * MM + i * 5.2 * MM, y + 2.2 * MM)
        page.draw_rect(r, width=.6)
    y += 8 * MM
    text(page, x0 + 2 * MM, y, "准考证号", 9, 30)
    for i in range(12):
        r = pdf.Rect(x0 + 20 * MM + i * 4.6 * MM, y - 3.2 * MM, x0 + 24.2 * MM + i * 4.6 * MM, y + 2.2 * MM)
        page.draw_rect(r, width=.6)
    # barcode / sample / missing
    bar = pdf.Rect(x0 + col_w * .55, y0 + 12 * MM, x0 + col_w - 2 * MM, y0 + 28 * MM)
    page.draw_rect(bar, dashes="[2 2] 0", width=.7)
    text(page, (bar.x0 + bar.x1) / 2, (bar.y0 + bar.y1) / 2 + 2, "贴条形码区", 9, bar.width - 4, True)
    text(page, x0 + 2 * MM, y0 + 36 * MM, "填涂样例", 8, 30)
    page.draw_rect(pdf.Rect(x0 + 22 * MM, y0 + 32.5 * MM, x0 + 27 * MM, y0 + 37.5 * MM), fill=(0, 0, 0), width=0)
    text(page, x0 + 29 * MM, y0 + 36 * MM, "正确填涂", 8, 40)
    miss = pdf.Rect(x0 + col_w * .55, y0 + 30 * MM, x0 + col_w - 2 * MM, y0 + 40 * MM)
    page.draw_rect(miss, width=.7)
    text(page, (miss.x0 + miss.x1) / 2, miss.y0 + 6.5 * MM, "贴缺考标识", 8, miss.width - 3, True)
    text(page, x0 + 2 * MM, y0 + 46 * MM, "注意事项", 9, 40)
    notes = [
        "1.答题前填写姓名、准考证号，并贴好条形码。",
        "2.选择题用2B铅笔填涂；非选择题用黑色签字笔作答。",
        "3.在答题区域内作答，超出边框无效。",
        "4.保持卡面清洁，考试结束一并上交。",
    ]
    for i, line in enumerate(notes):
        text(page, x0 + 2 * MM, y0 + 52 * MM + i * 5 * MM, line, 7.2, col_w - 4 * MM)


def draw_block(page, q, smart=False):
    r = q["region"]
    w, h = page.rect.width, page.rect.height
    x, y, width, height = r["x"] * w, r["y"] * h, r["w"] * w, r["h"] * h
    box = pdf.Rect(x, y, x + width, y + height)
    page.draw_rect(box, fill=(1, 1, 1), width=.55 if not smart else .45)
    margin = min(4, height * .06, width * .08)
    size = min(9.5, height * .28)
    title = f'{q["no"]}.{" " if smart else " "}{q["qType"]}（{q["score"]} 分）' if not smart else (
        f'{q["no"]}.（{q["score"]}分）' if q["type"] != "客观题" else f'{q["no"]}'
    )
    if q["type"] == "客观题" and smart:
        opts = ["√", "×"] if q["qType"] == "判断题" else q["options"].split(",")
        line = f'{q["no"]} ' + " ".join("[" + o + "]" for o in opts)
        text(page, x + margin, y + height * .72, line, min(9, height * .7), width - 2 * margin)
        return
    if smart and ("作文" in q["qType"] or "写作" in q["qType"]):
        text(page, x + margin, y + 5 * MM, f'{q["no"]}.（{q["score"]}分）', 10, width * .4)
        text(page, x + margin, y + 11 * MM, "题目：", 10, 30)
        page.draw_line((x + 14 * MM, y + 11 * MM), (x + width - margin, y + 11 * MM), width=.5)
        top, bottom = y + 14 * MM, y + height - margin
        left, right = x + margin, x + width - margin
        rows = max(8, int(q.get("lines") or 20))
        cols = max(1, round((right - left) / (7 * MM)))
        shape = page.new_shape()
        for i in range(rows + 1):
            pos = top + (bottom - top) * i / rows
            shape.draw_line((left, pos), (right, pos))
        for i in range(cols + 1):
            pos = left + (right - left) * i / cols
            shape.draw_line((pos, top), (pos, bottom))
        shape.finish(width=.35, color=GRAY)
        shape.commit()
        cells = rows * cols
        if cells >= 600:
            text(page, right - 8 * MM, top + (bottom - top) * (600 / cells), "600", 8, 12)
        if cells >= 800:
            text(page, right - 8 * MM, top + (bottom - top) * min(.98, 800 / cells), "800", 8, 12)
        return
    text(page, x + margin, y + margin + size, title, size, width - 2 * margin)
    top, bottom = y + margin + size * 1.45, y + height - margin
    left, right = x + margin, x + width - margin
    if q["type"] == "客观题":
        opts = ["√", "×"] if q["qType"] == "判断题" else q["options"].split(",")
        per_row = max(2, int((right - left) / (size * 3.4)))
        n = (len(opts) + per_row - 1) // per_row
        for i in range(n):
            line = " ".join("〔" + o + "〕" for o in opts[i * per_row:(i + 1) * per_row])
            text(page, left, top + (bottom - top) * (i + .8) / n, line,
                 min(size, (bottom - top) / n * .85), right - left)
        return
    grid = "作文" in q["qType"] or "写作" in q["qType"]
    rows = q.get("lines") or 6
    shape = page.new_shape()
    for i in range(0 if grid else 1, rows + 1):
        pos = top + (bottom - top) * i / rows
        shape.draw_line((left, pos), (right, pos))
    if grid:
        cols = max(1, round((right - left) / (7 * MM)))
        for i in range(cols + 1):
            pos = left + (right - left) * i / cols
            shape.draw_line((pos, top), (pos, bottom))
    shape.finish(width=.4, color=GRAY)
    shape.commit()


def export(sheet, folder):
    source = pdf.open(folder / "original.pdf") if folder else None
    if (source and sheet.get("proof") == folder.name and (folder / "analysis.json").is_file()
            and sheet.get("originalSize") and not any(q.get("replace") for q in sheet["questions"])):
        sys.stdout.buffer.write((folder / "original.pdf").read_bytes())
        return
    output = pdf.open()
    smart = not source and sheet.get("smartTemplate") is not False
    cols = {"单栏": 1, "两栏": 2, "三栏": 3}.get(sheet.get("layout"), 1)
    for i, spec in enumerate(sheet["outputPages"]):
        w, h = spec["width"] * MM, spec["height"] * MM
        page = output.new_page(width=w, height=h)
        if source:
            if source[i].rotation:
                source[i].remove_rotation()
            if source[i].get_contents():
                page.show_pdf_page(page.rect, source, i, keep_proportion=True)
        else:
            if smart:
                marks(page, w, h)
                column_frames(page, cols, w, h)
                if i == 0:
                    header_template(page, sheet, w, h, cols)
                    obj = [q for q in sheet["questions"] if q["type"] == "客观题"]
                    if obj:
                        total = sum(q["score"] for q in obj)
                        margin_x = 9 * MM
                        text(page, margin_x + 2 * MM, 7 * MM + 74 * MM,
                             f"第Ⅰ卷共{total}分（请用2B铅笔填涂）", 10, w * .3, color=RED)
                        text(page, margin_x + 2 * MM, 7 * MM + 80 * MM,
                             "第Ⅱ卷（请在各试题的答题区内作答）", 9, w * .3)
            else:
                text(page, w / 2, 16 * MM, sheet["name"], 16, w * .82, True)
                text(page, w / 2, 24 * MM, f"班级______  姓名______  考号____________  第{i+1}页", 10, w * .85, True)
            if sheet.get("secretLine"):
                page.draw_line((7 * MM, 10 * MM), (7 * MM, h - 10 * MM), dashes="[4 3] 0", width=.6)
                for j, char in enumerate("密封线"):
                    text(page, 3 * MM, h / 2 + (j - 1) * 18, char, 9, 10)
        for q in sheet["questions"]:
            if (not source or q.get("replace")) and q.get("region", {}).get("page") == i:
                draw_block(page, q, smart=smart and not source)
    sys.stdout.buffer.write(output.tobytes(garbage=3, deflate=True))


if __name__ == "__main__":
    export(json.loads(sys.stdin.buffer.read()), Path(sys.argv[1]) if len(sys.argv) > 1 else None)
