"""Register an exam, editable answer card and approved print PDF locally."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import uuid
from contextlib import ExitStack

base = Path(__file__).resolve().parent
root = Path(os.environ.get("YYJ_DATA") or base.parent / "data").resolve() / "documents"


def prepare(path, stack):
    data = path.read_bytes()
    if not 0 < len(data) <= 25 * 1024 ** 2:
        raise ValueError("文件应在 25 MB 以内")
    folder = Path(stack.enter_context(tempfile.TemporaryDirectory(dir=root)))
    args = [sys.executable, "-I", "-B", str(base / "render.py"), str(folder)]
    if path.suffix.lower() in (".docx", ".doc"):
        args.append("word")
    elif path.suffix.lower() != ".pdf":
        raise ValueError("请选择 Word 或 PDF 文件")
    pages = json.loads(subprocess.check_output(args, input=data, timeout=180))
    if not isinstance(pages, list):
        raise ValueError(pages["message"])
    (folder / "analysis.json").write_text(json.dumps(pages), encoding="utf8")
    return folder, str(uuid.uuid4()), hashlib.sha256(data).hexdigest(), pages


def register(exam, card, proof):
    if proof.suffix.lower() != ".pdf":
        raise ValueError("定稿必须是 PDF")
    root.mkdir(parents=True, exist_ok=True)
    with ExitStack() as stack:
        source, background, print_file = [prepare(p, stack) for p in (exam, card, proof)]
        if len(background[3]) != len(print_file[3]):
            raise ValueError("答题卡与定稿页数不同，请先检查分页")
        if source[2] in (background[2], print_file[2]):
            raise ValueError("请分别提供试卷和答题卡")
        index = root / "pairs.json"
        pairs = json.loads(index.read_text(encoding="utf8")) if index.exists() else {}
        entry = dict(source=source[1], background=background[1], proof=print_file[1])
        for role, doc in (("source", source), ("card", background)):
            pairs[role + ":" + doc[2]] = entry
        for folder, identifier, _, _ in (source, background, print_file):
            folder.rename(root / identifier)
        tmp = root / (str(uuid.uuid4()) + ".tmp")
        tmp.write_text(json.dumps(pairs, indent=2), encoding="utf8")
        tmp.replace(index)
        print("Registered", len(source[3]), "exam pages,", len(print_file[3]), "print pages")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit("python lib/pair.py exam.docx card.docx proof.pdf")
    register(*map(Path, sys.argv[1:]))
