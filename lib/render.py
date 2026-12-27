"""Rasterize locally, retaining text coordinates for teacher review."""
import json
import sys
from pathlib import Path
import pymupdf

target = Path(sys.argv[1])
pages = []
data = sys.stdin.buffer.read()
engine = kind = None
pdf = target / "original.pdf"
if len(sys.argv) > 2:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from word_import import prepare
    try:
        previous = Path(sys.argv[3]) if len(sys.argv)>3 else None
        engine, kind = prepare(target, data, previous)
    except ValueError as error:
        print(json.dumps({"message": str(error)}))
        sys.exit(0)
else:
    pdf.write_bytes(data)
with pymupdf.open(pdf, filetype="pdf") as doc:
    if doc.needs_pass or not 1 <= len(doc) <= 40:
        sys.exit(2)
    for i, page in enumerate(doc):
        rect = page.rect
        if not 0.25 <= rect.width / rect.height <= 4:
            sys.exit(2)
        image = page.get_pixmap(matrix=pymupdf.Matrix(2000 / max(rect.width, rect.height), 2000 / max(rect.width, rect.height)))
        image.save(str(target / f"{i}.png"))
        lines = []
        for block in page.get_text("dict", flags=pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES)["blocks"]:
            for line in block.get("lines", []):
                text = "".join(span["text"] for span in line["spans"]).strip()
                box = pymupdf.Rect(line["bbox"]) * page.rotation_matrix
                if text:
                    lines.append([text[:500], round(box.x0 / rect.width, 5), round(box.y0 / rect.height, 5)])
        boxes = []
        for item in page.get_drawings():
            r = item["rect"] * page.rotation_matrix
            if rect.width * .11 < r.width < rect.width * .99 and r.height > rect.height * .035 and rect.contains(r):
                boxes.append([r.x0 / rect.width, r.y0 / rect.height, r.width / rect.width, r.height / rect.height])
        mm = f"{rect.width * 25.4 / 72:.2f}mm {rect.height * 25.4 / 72:.2f}mm"
        pages.append(dict(engine=engine, kind=kind, mm=mm, width=image.width, height=image.height, lines=lines[:1500], boxes=boxes[:1000]))
(target / "pages.json").write_text(json.dumps([{k:p[k] for k in ("engine", "kind", "width", "height", "mm")} for p in pages]))
print(json.dumps(pages))
