"""Spread ruled rows inside individual answer frames without stretching glyphs."""
import json
import sys
from pathlib import Path

import pymupdf as pdf


def candidates(page, protected):
    bounds = page.rect
    marks = page.get_drawings()
    frames, rules, vertical = [], [], []
    for mark in marks:
        box = mark["rect"]
        if mark["type"] == "f":
            continue
        if box.height < 1 and box.width > bounds.width*.04:
            rules.append(box)
        elif box.width < 1 and box.height > 12:
            vertical.append(box)
        elif (box.width > bounds.width*.13 and box.height > bounds.height*.15
              and bounds.contains(box) and box.get_area() < bounds.get_area()*.95):
            frames.append(box)
    # Process innermost rectangles first, never both the black and red outlines.
    used = []
    for box in sorted(frames, key=lambda b: b.get_area()):
        if any(box.intersects(b) for b in used + protected):
            continue
        used.append(box)
        if sum(box.x0+2 < v.x0 < box.x1-2 and v.y1 > box.y0 and v.y0 < box.y1
               for v in vertical) >= 5:
            continue
        inner = box + (2, 2, -2, -2)
        if inner.is_empty:
            continue
        rows = sorted({round(r.y0, 1) for r in rules if inner.y0 < r.y0 < inner.y1
                       and box.x0-1 <= r.x0 and r.x1 <= box.x1+1 and r.width > box.width*.32})
        if len(rows) < 3 or inner.y1-rows[-1] < max(15, box.height*.065):
            continue
        yield inner, rows


def distribute(page, out, box, rows):
    # Whitespace between ink bands is the only space we enlarge. Never move
    # the frame, the first row, registration marks, or anything below the frame.
    scale = 2
    pix = page.get_pixmap(matrix=pdf.Matrix(scale, scale), clip=box,
                          colorspace=pdf.csGRAY, annots=False)
    data = pix.samples
    groups = []
    for y in range(pix.height):
        row = data[y*pix.stride:(y+1)*pix.stride]
        if min(row, default=255) >= 243:
            continue
        if not groups or y-groups[-1][1] > 5:
            groups.append([y,y])
        else:
            groups[-1][1] = y
    if not 3 <= len(groups) <= 160:
        return
    bands = [((a+pix.y-1)/scale,(b+pix.y+2)/scale) for a,b in groups]
    first, last = bands[0][0], bands[-1][1]
    if last > rows[-1]+8 or last-first < 24:
        return
    extra = box.y1 - last - min(18, box.height*.04)
    if extra < 10:
        return
    # Add at most a small amount of leading per gap. Never introduce a
    # giant blank strip on a nearly empty page.
    extra = min(extra, (len(bands)-1)*24)
    out.draw_rect(box, color=None, fill=(1,1,1), width=0)
    points = [[box.y0,box.y0]]
    for index,(top,bottom) in enumerate(bands):
        shift = extra*index/(len(bands)-1)
        clip = pdf.Rect(box.x0,max(box.y0,top),box.x1,min(box.y1,bottom))
        dest = clip + (0,shift,0,shift)
        out.show_pdf_page(dest, page.parent, page.number, clip=clip)
        points.extend([[clip.y0,dest.y0],[clip.y1,dest.y1]])
    points.append([box.y1,box.y1])
    return {"left":box.x0/page.rect.width,"right":box.x1/page.rect.width,
            "points":[[a/page.rect.height,b/page.rect.height] for a,b in points]}


def generate(source, target, exclusions):
    meta = json.loads((source/"pages.json").read_text("utf8"))
    with pdf.open(source/"original.pdf") as doc, pdf.open() as output:
        output.insert_pdf(doc)
        for i,page in enumerate(doc):
            moves = []
            meta[i].update(moves=moves, parent=source.name)
            if page.rotation:
                continue
            w,h = page.rect.width,page.rect.height
            protected = [pdf.Rect(r["x"]*w, r["y"]*h, (r["x"]+r["w"])*w, (r["y"]+r["h"])*h)
                         for r in exclusions if r["page"] == i]
            out = output[i]
            for frame,rows in candidates(page,protected):
                move = distribute(page,out,frame,rows)
                if move:
                    moves.append(move)
            if moves:
                scale = 2000/max(w,h)
                out.get_pixmap(matrix=pdf.Matrix(scale,scale)).save(str(target/f"{i}.png"))
        if any(p["moves"] for p in meta):
            output.save(target/"original.pdf", deflate=True, garbage=3)
            (target/"pages.json").write_text(json.dumps(meta), encoding="utf8")
            return meta
    return []


if __name__ == "__main__":
    print(json.dumps(generate(Path(sys.argv[1]), Path(sys.argv[2]), json.load(sys.stdin))))
