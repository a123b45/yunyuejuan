"""Rasterize locally, retaining text coordinates for teacher review."""
import json
import sys
from pathlib import Path
import pymupdf

target = Path(sys.argv[1])
pages = []
data = sys.stdin.buffer.read()
engine = kind = columns = None
pdf = target / "original.pdf"
if len(sys.argv) > 2:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from word_import import prepare, column_count
    try:
        previous = Path(sys.argv[3]) if len(sys.argv)>3 else None
        engine, kind = prepare(target, data, previous)
        if kind == "docx":
            columns = column_count(target/"original.docx")
    except ValueError as error:
        print(json.dumps({"message": str(error)}))
        sys.exit(0)
else:
    pdf.write_bytes(data)
def infer_columns(boxes):
    # Nested borders of the same column should not count twice.
    for count in (3, 2):
        slots = set()
        for x, y, w, h in boxes:
            center = (x + w/2)*count
            if h > .28 and .62 < w*count < 1.05 and .26 < center%1 < .74:
                slots.add(int(center))
        if len(slots)==count:
            return count
    return 1


with pymupdf.open(pdf, filetype="pdf") as doc:
    if doc.needs_pass or not 1 <= len(doc) <= 40:
        sys.exit(2)
    for i, page in enumerate(doc):
        rect = page.rect
        if not 0.25 <= rect.width / rect.height <= 4:
            sys.exit(2)
        image = page.get_pixmap(matrix=pymupdf.Matrix(2000 / max(rect.width, rect.height), 2000 / max(rect.width, rect.height)))
        image.save(str(target / f"{i}.png"))
        lines, rules = [], []
        for block in page.get_text("dict", flags=pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES)["blocks"]:
            for line in block.get("lines", []):
                text = "".join(span["text"] for span in line["spans"]).strip()
                box = pymupdf.Rect(line["bbox"]) * page.rotation_matrix
                if len(text)>=6 and not text.replace("_","").strip():
                    rules.append([box.x0/rect.width,box.y1/rect.height,box.width/rect.width])
                if text:
                    lines.append([text[:500], round(box.x0 / rect.width, 5), round(box.y0 / rect.height, 5),
                                  round(box.width / rect.width, 5), round(box.height / rect.height, 5)])
        boxes = []
        fills = []
        for item in page.get_drawings():
            r = item["rect"] * page.rotation_matrix
            if item["type"] in ("f", "fs") and 1 < r.width < rect.width * .08 and 1 < r.height < rect.height * .08:
                fills.append([round(r.x0 / rect.width, 5), round(r.y0 / rect.height, 5), round(r.width / rect.width, 5), round(r.height / rect.height, 5)])
        for item in page.get_drawings():
            r = item["rect"] * page.rotation_matrix
            if r.height < 1 and r.width > rect.width*.045 and rect.contains(r):
                rules.append([r.x0/rect.width, r.y0/rect.height, r.width/rect.width])
            if item["type"] != "f" and rect.width * .11 < r.width < rect.width * .99 and r.height > rect.height * .035 and rect.contains(r):
                boxes.append([r.x0 / rect.width, r.y0 / rect.height, r.width / rect.width, r.height / rect.height])
        mm = f"{rect.width * 25.4 / 72:.2f}mm {rect.height * 25.4 / 72:.2f}mm"
        pages.append(dict(columns=columns or infer_columns(boxes), rules=rules[:1500], engine=engine, kind=kind, mm=mm, width=image.width, height=image.height, lines=lines[:1500], boxes=boxes[:1000], fills=fills[:500]))
(target / "pages.json").write_text(json.dumps([{k:p[k] for k in ("columns", "engine", "kind", "width", "height", "mm")} for p in pages]))
print(json.dumps(pages))
