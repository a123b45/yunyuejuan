"""Produce a vector PDF from the editor's physical layout and original page objects."""
import json
from pathlib import Path
import sys
import pymupdf as pdf

MM = 72 / 25.4


def text(page, x, y, value, size, limit, center=False):
    width = len(value)*size
    size *= min(1, limit / max(.01, width))
    if center:
        x -= len(value)*size/2
    page.insert_text((x, y), value, fontsize=size, fontname="china-s")


def draw_block(page, q):
    r = q["region"]
    w, h = page.rect.width, page.rect.height
    x, y, width, height = r["x"]*w, r["y"]*h, r["w"]*w, r["h"]*h
    box = pdf.Rect(x, y, x+width, y+height)
    page.draw_rect(box, fill=(1, 1, 1), width=.55)
    margin = min(4, height*.06, width*.08)
    size = min(9.5, height*.28)
    title = f'{q["no"]}. {q["qType"]}（{q["score"]} 分）'
    text(page, x+margin, y+margin+size, title, size, width-2*margin)
    top, bottom = y+margin+size*1.45, y+height-margin
    left, right = x+margin, x+width-margin
    if q["type"] == "客观题":
        opts = ["√", "×"] if q["qType"] == "判断题" else q["options"].split(",")
        per_row = max(2, int((right-left)/(size*3.4)))
        n = (len(opts)+per_row-1)//per_row
        for i in range(n):
            line = " ".join("〔"+o+"〕" for o in opts[i*per_row:(i+1)*per_row])
            text(page, left, top+(bottom-top)*(i+.8)/n, line,
                 min(size, (bottom-top)/n*.85), right-left)
        return
    grid = "作文" in q["qType"] or "写作" in q["qType"]
    rows = q.get("lines") or 6
    shape = page.new_shape()
    for i in range(0 if grid else 1, rows+1):
        pos = top+(bottom-top)*i/rows
        shape.draw_line((left, pos), (right, pos))
    if grid:
        cols = max(1, round((right-left)/(7*MM)))
        for i in range(cols+1):
            pos = left+(right-left)*i/cols
            shape.draw_line((pos, top), (pos, bottom))
    shape.finish(width=.4, color=(.55,)*3)
    shape.commit()


def export(sheet, folder):
    source = pdf.open(folder/"original.pdf") if folder else None
    if (source and sheet.get("proof") == folder.name and (folder / "analysis.json").is_file()
            and sheet.get("originalSize") and not any(q.get("replace") for q in sheet["questions"])):
        # Preserve original vector coordinates, including fractional page sizes.
        sys.stdout.buffer.write((folder/"original.pdf").read_bytes())
        return
    output = pdf.open()
    for i, spec in enumerate(sheet["outputPages"]):
        w, h = spec["width"]*MM, spec["height"]*MM
        page = output.new_page(width=w, height=h)
        if source:
            if source[i].rotation:
                source[i].remove_rotation()
            if source[i].get_contents():
                page.show_pdf_page(page.rect, source, i, keep_proportion=True)
        else:
            text(page, w/2, 16*MM, sheet["name"], 16, w*.82, True)
            text(page, w/2, 24*MM, f"班级______  姓名______  考号____________  第{i+1}页", 10, w*.85, True)
            if sheet.get("secretLine"):
                page.draw_line((7*MM, 10*MM), (7*MM, h-10*MM), dashes="[4 3] 0", width=.6)
                for j, char in enumerate("密封线"):
                    text(page, 3*MM, h/2+(j-1)*18, char, 9, 10)
        for q in sheet["questions"]:
            if (not source or q.get("replace")) and q.get("region", {}).get("page")==i:
                draw_block(page, q)
    sys.stdout.buffer.write(output.tobytes(garbage=3, deflate=True))


if __name__ == "__main__":
    export(json.loads(sys.stdin.buffer.read()), Path(sys.argv[1]) if len(sys.argv)>1 else None)
