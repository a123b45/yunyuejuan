"""Preserve uploaded OOXML. Convert a private copy with a local layout engine."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import zipfile
from lxml import etree as ET

HERE = Path(__file__).resolve().parent
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
MC = "{http://schemas.openxmlformats.org/markup-compatibility/2006}"


def check_docx(archive):
    entries = archive.infolist()
    if len(entries) > 3000 or sum(i.file_size for i in entries) > 100 * 1024**2:
        raise ValueError("文档解压后过大")
    if len(set(archive.namelist())) != len(entries) or "word/document.xml" not in archive.namelist():
        raise ValueError("DOCX 结构无效")
    for info in entries:
        name = info.filename.lower()
        if any(t in name for t in ("vbaproject", "/activex/", "/embeddings/", "../")):
            raise ValueError("请移除宏和嵌入对象后导入")
        if name.endswith((".rels", ".xml")):
            raw = archive.read(info)
            if b"<!DOCTYPE" in raw or b"<!ENTITY" in raw:
                raise ValueError("不支持带实体声明的文件")
            xml = ET.fromstring(raw, ET.XMLParser(resolve_entities=False, no_network=True))
            if name.endswith(".rels"):
                for rel in xml:
                    if rel.get("TargetMode") == "External" and not rel.get("Type", "").endswith("/hyperlink"):
                        raise ValueError("请将链接图片或外部模板嵌入文档后再导入")
            elif name.startswith("word/"):
                fields = "".join(n.text or "" for n in xml.iter(W+"instrText"))
                if re.search(r"\b(DDE(?:AUTO)?|INCLUDETEXT|INCLUDEPICTURE|LINK|DATABASE)\b", fields, re.I):
                    raise ValueError("不支持引用外部数据的域")


def paragraphs(xml):
    # Assign nested text boxes to their own paragraph, never the anchor paragraph.
    groups = {}
    for node in xml.iter(W+"t"):
        parent = next(node.iterancestors(W+"p"), None)
        if parent is not None:
            groups.setdefault(parent, []).append(node)
    for parent, nodes in groups.items():
        text = "".join(n.text or "" for n in nodes)
        if text.strip() and not re.fullmatch(r"[\s_]+", text):
            yield parent, nodes, text


def replace_text(nodes, old, new):
    # Keep runs outside the changed substring and their original formatting.
    a = 0
    while a < min(len(old), len(new)) and old[a] == new[a]:
        a += 1
    b = 0
    while b < min(len(old), len(new))-a and old[-1-b] == new[-1-b]:
        b += 1
    pos, inserted = 0, False
    for n in nodes:
        value = n.text or ""
        end = pos + len(value)
        result = value[:max(0, a-pos)]
        if not inserted and end >= a:
            result += new[a:len(new)-b]
            inserted = True
        result += value[max(0, len(old)-b-pos):]
        if result != value:
            n.text = result
            n.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
        pos = end


def read_word(source, target, edits):
    fields, matched = [], set()
    with zipfile.ZipFile(source) as archive:
        check_docx(archive)
        updated = {}
        for name in archive.namelist():
            if not re.fullmatch(r"word/(document|header\d+|footer\d+)\.xml", name):
                continue
            xml = ET.fromstring(archive.read(name))
            changed = False
            alternates = {}
            for i, (para, nodes, text) in enumerate(paragraphs(xml)):
                key = f"{name}:{i}"
                group = next(para.iterancestors(MC+"AlternateContent"), None)
                if next(para.iterancestors(MC+"Fallback"), None) is not None:
                    mirrors = alternates.get((group, text), [])
                    if mirrors:
                        new = mirrors.pop(0)
                        if new != text:
                            replace_text(nodes, text, new)
                    continue
                new = edits.get(key, text)
                if not isinstance(new, str) or (key in edits and len(new)>5000):
                    raise ValueError("段落内容无效或过长")
                if group is not None:
                    alternates.setdefault((group, text), []).append(new)
                if key in edits:
                    matched.add(key)
                    replace_text(nodes, text, new)
                    changed = True
                fields.append({"key": key, "text": new})
            if changed:
                updated[name] = ET.tostring(xml, encoding="UTF-8", xml_declaration=True, standalone=True)
        if matched != set(edits):
            raise ValueError("原文已变化，请重新打开编辑器")
        if source != target:
            with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED) as out:
                for name in archive.namelist():
                    out.writestr(name, updated[name] if name in updated else archive.read(name))
    return fields


def run(args, seconds, env=None):
    subprocess.run([str(a) for a in args], check=True, timeout=seconds, env=env,
                   stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                   creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))


def keep_rules(xml):
    """Writer trims trailing spaces. Underlined tabs end at a measured stop."""
    sect = xml.find(".//"+W+"sectPr")
    if sect is None:
        return False
    size, margins, cols = (sect.find(W+k) for k in ("pgSz", "pgMar", "cols"))
    if size is None or margins is None:
        return False
    count = max(1,int(cols.get(W+"num",1))) if cols is not None else 1
    gap = int(cols.get(W+"space",720)) if cols is not None else 0
    width = (int(size.get(W+"w",0))-sum(int(margins.get(W+k,0)) for k in ("left","right"))-gap*(count-1))//count
    changed = False
    for para in xml.iter(W+"p"):
        runs = para.findall(W+"r")
        if not runs or any(r.find(W+"tab") is not None for r in runs):
            continue
        tail = []
        for run in reversed(runs):
            node = run.find(W+"t")
            u = run.find(W+"rPr/"+W+"u")
            if node is None or u is None or u.get(W+"val")=="none" or not (node.text or "").isspace():
                break
            tail.append(node)
        # Some answer lines end in literal underscores after the padded run.
        texts = [node for r in runs for node in r.findall(W+"t")]
        raw = "".join(t.text or "" for t in texts)
        if (len(raw)>=35 and re.fullmatch(r"[ _]+",raw) and "_" in raw
                and any(r.find(W+"rPr/"+W+"u") is not None and len(r.findtext(W+"t",""))>20
                        and r.findtext(W+"t","").isspace() for r in runs)):
            tail = list(reversed(texts))
        length = sum(len(t.text) for t in tail)
        # Skip short inline blanks and table cells with independent widths.
        if length < 8 or next(para.iterancestors(W+"tc"),None) is not None:
            continue
        available = width
        frame = next(para.iterancestors("{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}anchor"),None)
        if frame is not None:
            ext=frame.find("{*}extent")
            if ext is not None:
                available=int(ext.get("cx"))//635-288
        if available < 1200:
            continue
        props=para.find(W+"pPr")
        if props is None:
            props=ET.Element(W+"pPr")
            para.insert(0,props)
        if props.find(W+"tabs") is not None:
            continue
        # A hanging indent acts as an implicit first tab in Writer. Keep
        # the first-line origin and remove this extra stop on one-line rules.
        ind=props.find(W+"ind")
        if ind is not None and ind.get(W+"hanging"):
            left=int(ind.get(W+"left","0"))-int(ind.get(W+"hanging"))
            ind.set(W+"left",str(max(0,left)))
            for key in ("hanging","hangingChars","leftChars"):
                ind.attrib.pop(W+key,None)
        tabs=ET.SubElement(props,W+"tabs")
        ET.SubElement(tabs,W+"tab",{W+"val":"left",W+"pos":str(available-100)})
        for t in tail:
            t.text=""
        ET.SubElement(tail[-1].getparent(),W+"tab")
        changed=True
    return changed

def with_rules(source,directory):
    if source.suffix!=".docx":
        return source
    with zipfile.ZipFile(source) as archive:
        part="word/document.xml"
        xml=ET.fromstring(archive.read(part))
        if not keep_rules(xml):
            return source
        path=Path(directory)/"ruled"/source.name
        path.parent.mkdir()
        with zipfile.ZipFile(path,"w",compression=zipfile.ZIP_DEFLATED) as out:
            for name in archive.namelist():
                out.writestr(name,ET.tostring(xml,encoding="utf-8",xml_declaration=True) if name==part else archive.read(name))
        return path


def column_count(source):
    with zipfile.ZipFile(source) as archive:
        xml=ET.fromstring(archive.read("word/document.xml"))
        counts={int(c.get(W+"num","1")) for c in xml.iter(W+"cols")}
        if len(counts)==1 and counts.issubset({2,3}):
            return counts.pop()
    return None


def compatibility_copy(source, directory):
    """Constrain tall column frames to the print area on a temporary LO copy.

    Word positions these shapes at the first line of a column. Writer can flow
    the empty anchor paragraph lower, placing the bottom of a grid off-page.
    Avoid touching general documents, inline drawings or the editable source.
    """
    if source.suffix != ".docx":
        return source
    with zipfile.ZipFile(source) as archive:
        name = "word/document.xml"
        xml = ET.fromstring(archive.read(name))
        sections = list(xml.iter(W+"sectPr"))
        if len(sections) != 1:
            return source
        cols = sections[0].find(W+"cols")
        size = sections[0].find(W+"pgSz")
        margin = sections[0].find(W+"pgMar")
        if cols is None or size is None or margin is None:
            return source
        count = int(cols.get(W+"num","1"))
        width = int(size.get(W+"w","0"))*635
        height = int(size.get(W+"h","0"))*635
        top = int(margin.get(W+"top","0"))*635
        if count < 2 or width <= height or height <= 0:
            return source
        changed = False
        columns = []
        for para in xml.find(W+"body").findall(W+"p"):
            # Remember paired outer/inner borders including a shorter first column.
            if sum(int(e.get("cy")) > height*.45 for e in para.findall(".//{*}anchor/{*}extent")) >= 2:
                columns.append(para)
            frames = []
            for shape in para.findall(".//{*}anchor"):
                v, h, extent = (shape.find("{*}"+tag) for tag in ("positionV","positionH","extent"))
                if v is None or h is None or extent is None or v.get("relativeFrom")!="paragraph" or h.get("relativeFrom")!="column":
                    continue
                off = v.find("{*}posOffset")
                if off is None or abs(int(off.text))>height*.06 or int(extent.get("cx"))>width/count:
                    continue
                if int(extent.get("cy")) > height*.75:
                    frames.append((v,off,int(extent.get("cy"))))
            if len(frames)<2:
                continue
            start = min(int(off.text) for v,off,cy in frames)
            end = max(int(off.text)+cy for v,off,cy in frames)
            if end-start > height*.96:
                continue
            anchor = max(-start+height*.025, min(top,height*.975-end))
            for v, off, cy in frames:
                v.set("relativeFrom","page")
                off.text = str(int(anchor)+int(off.text))
                changed = True
        if not changed:
            return source
        # Move repeated footer notices out of the ruled writing area when
        # their anchor paragraph has flowed to the next column in Writer.
        notices = {}
        for shape in xml.find(W+"body").findall(".//{*}anchor"):
            text = "".join(n.text or "" for n in shape.iter(W+"t")).strip()
            if "答题区域" in text and len(text)<100:
                notices.setdefault(text, []).append(shape)
        for repeated in notices.values():
            small = [s for s in repeated if s.find("{*}extent") is not None
                     and int(s.find("{*}extent").get("cy")) < height*.04]
            if len(columns)<count or len(small) not in (len(columns),len(columns)+1):
                continue
            for index, shape in enumerate(small):
                v = shape.find("{*}positionV")
                run = next(shape.iterancestors(W+"r"),None)
                if run is None or v is None or v.get("relativeFrom")!="paragraph":
                    continue
                off = v.find("{*}posOffset")
                if off is None or run.find(W+"t") is not None:
                    continue
                if index==len(columns):
                    # A second identical notice in a single column collides with
                    # its first copy. Keep only one on the temporary layout.
                    run.getparent().remove(run)
                    continue
                columns[index].append(run)
                v.set("relativeFrom","page")
                off.text = str(round(height*.89))
        copy = Path(directory)/source.name
        with zipfile.ZipFile(copy, "w", compression=zipfile.ZIP_DEFLATED) as out:
            for part in archive.namelist():
                out.writestr(part, ET.tostring(xml,encoding="utf-8",xml_declaration=True) if part==name else archive.read(part))
        return copy


def convert(source):
    pdf = source.with_suffix(".pdf")
    if os.name == "nt" and source.suffix == ".docx" and os.getenv("YYJ_WORD_ENGINE") != "libreoffice":
        try:
            run(["powershell.exe", "-NoProfile", "-NonInteractive", "-File",
                 HERE/"word.ps1", source, pdf], 65)
            if pdf.is_file() and pdf.stat().st_size:
                return "Microsoft Word"
        except (OSError, subprocess.SubprocessError):
            pass
        pdf.unlink(missing_ok=True)
    office = os.getenv("YYJ_SOFFICE") or shutil.which("soffice")
    if not office and os.name == "nt":
        path = Path(os.environ["ProgramFiles"])/"LibreOffice/program/soffice.exe"
        if path.exists():
            office = path
    with tempfile.TemporaryDirectory(dir=source.parent) as tmp:
        layout = with_rules(compatibility_copy(source, tmp),tmp)
        if office:
            run([office, "-env:UserInstallation="+Path(tmp).as_uri(), "--headless", "--convert-to",
                 "pdf", "--outdir", source.parent, layout], 60)
        else:
            config = HERE.parent/"data/word-engine.json"
            kit = os.getenv("YYJ_OFFICE_KIT") or (json.loads(config.read_text("utf-8-sig")).get("kit") if config.exists() else None)
            if not kit:
                raise ValueError("Word 排版服务不可用。请配置 Word 或 LibreOffice，也可导入 Word 导出的 PDF")
            base = Path(kit)
            args = [base/"bin/libreoffice-kit.exe", "--program-directory", base/"program/program",
                    "--profile-directory", tmp, "--input-path", layout, "--output-path", pdf,
                    "--max-output-bytes", 80000000, "--max-image-resolution", 300,
                    "--format", "pdf", "--recalculate", "false"]
            for name in ("simsun.ttc", "simhei.ttf", "simfang.ttf", "simkai.ttf", "msyh.ttc",
                         "times.ttf", "timesbd.ttf", "arial.ttf", "calibri.ttf"):
                font = Path(os.environ.get("WINDIR", "C:/Windows"))/"Fonts"/name
                if font.is_file():
                    args.extend(["--font-file", font])
            run(args, 60, dict(os.environ, SAL_DISABLE_PRINTERLIST="1", SAL_DISABLE_DEFAULTPRINTER="1"))
    if not pdf.is_file():
        raise ValueError("转换失败，请检查文档是否受保护")
    return "LibreOffice"


def prepare(folder, data, previous=None):
    fields = []
    if previous:
        source = folder/"original.docx"
        fields = read_word(previous/source.name, source, json.loads(data))
    elif data.startswith(b"PK"):
        source = folder/"original.docx"
        source.write_bytes(data)
        fields = read_word(source, source, {})
    elif data.startswith(bytes.fromhex("d0cf11e0a1b11ae1")):
        source = folder/"original.doc"
        source.write_bytes(data)
    else:
        raise ValueError("请选择有效的 DOCX 或 DOC 文件")
    engine = convert(source)
    (folder/"fields.json").write_text(json.dumps(fields), encoding="utf-8")
    return engine, source.suffix[1:]
