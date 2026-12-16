#!/usr/bin/env python3
"""Write one entry to Context/Edit-Log.md.

Keeps the latest 10 quests, 3 lines each. Older entries move to
Context/archive/edit-log/YYYY-MM.md. The same Quest ID updates its entry.
Safe for several agents: an exclusive lock file plus atomic replace.

Usage:
  python tools/context/log-edit.py --quest Q-20261216-name \
      --files "path/a, path/b" --summary "what and why" --validation "checks"

Dev tool only. Not part of the game build.
"""
import argparse
import datetime as dt
import os
import re
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CONTEXT = ROOT / "Context"
LOG_NAME = "Edit-Log.md"
LOCK_NAME = ".edit-log.lock"
MAX_ENTRIES = 10
MAX_TEXT = 300
MAX_FILES = 20
LOCK_TIMEOUT_S = 30.0
LOCK_POLL_S = 0.2
START = "<!-- entries:start -->"
END = "<!-- entries:end -->"

QUEST_RE = re.compile(r"^Q-\d{8}-[a-z0-9]+(?:-[a-z0-9]+)*$")
HEAD_RE = re.compile(r"^- \*\*(Q-[^*]+)\*\*")
SECRET_RE = re.compile(
    r"(?i)\b(password|passwd|secret|api[_-]?key|access[_-]?key|token)\s*[:=]\s*\S+"
    r"|sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}"
    r"|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY"
)

TEMPLATE = (
    "# Edit Log — การแก้ไขล่าสุด\n\n"
    "เขียนด้วย `python tools/context/log-edit.py` เท่านั้น ห้ามแก้ด้วยมือ "
    "เก็บล่าสุด 10 งาน ที่เก่ากว่าอยู่ใน [archive/edit-log/](archive/edit-log/)\n\n"
    f"{START}\n{END}\n"
)


class InputError(ValueError):
    pass


def fail(msg, code=2):
    print(f"log-edit: {msg}", file=sys.stderr)
    sys.exit(code)


def clean_text(name, value):
    text = " ".join((value or "").split())  # newlines and tabs become one space
    if not text:
        raise InputError(f"--{name} must not be empty")
    if len(text) > MAX_TEXT:
        raise InputError(f"--{name} is {len(text)} chars; max {MAX_TEXT}. Put long evidence in a linked file")
    if SECRET_RE.search(text):
        raise InputError(f"--{name} looks like it contains a secret; remove it")
    if "`" in text or "<!--" in text or "-->" in text:
        raise InputError(f"--{name} must not contain backticks or HTML comments")
    return text


def clean_files(value):
    parts = [p.strip().replace("\\", "/") for p in (value or "").split(",")]
    parts = [p for p in parts if p]
    if not parts:
        raise InputError("--files must list at least one path")
    if len(parts) > MAX_FILES:
        raise InputError(f"--files lists {len(parts)} paths; max {MAX_FILES}. Use folder paths")
    for p in parts:
        if p.lower() in {"all", "*", "."} or any(c in p for c in "`\n\r*?"):
            raise InputError(f"--files: '{p}' is not an explicit path")
        if os.path.isabs(p) or re.match(r"^[A-Za-z]:", p) or p.startswith("~"):
            raise InputError(f"--files: '{p}' must be relative to the repo root")
        if ".." in Path(p).parts:
            raise InputError(f"--files: '{p}' must stay inside the repo")
        if SECRET_RE.search(p):
            raise InputError(f"--files: '{p}' looks like it contains a secret")
    return parts


def inside(path, base):
    try:
        path.resolve().relative_to(base.resolve())
        return True
    except ValueError:
        return False


def acquire_lock(lock_path):
    deadline = time.monotonic() + LOCK_TIMEOUT_S
    while True:
        try:
            fd = os.open(lock_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except (FileExistsError, PermissionError):
            # Another agent holds the lock. Wait; never delete it.
            if time.monotonic() >= deadline:
                fail(
                    f"lock busy for {LOCK_TIMEOUT_S:.0f}s: {lock_path}. "
                    "Another agent may be writing. Retry later; do not delete the lock "
                    "unless the user confirms no agent is running",
                    code=3,
                )
            time.sleep(LOCK_POLL_S)
            continue
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(f"pid={os.getpid()} since={dt.datetime.now().isoformat(timespec='seconds')}\n")
        return


def release_lock(lock_path):
    try:
        os.remove(lock_path)
    except FileNotFoundError:
        pass


def atomic_write(path, text):
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".edit-log-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(text)
            fh.flush()
            os.fsync(fh.fileno())
        for attempt in range(10):
            try:
                os.replace(tmp, path)
                return
            except PermissionError:
                # Windows / OneDrive can hold the target briefly.
                if attempt == 9:
                    raise
                time.sleep(0.2)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def split_entries(block_lines):
    entries, cur = [], None
    for line in block_lines:
        if HEAD_RE.match(line):
            cur = [line]
            entries.append(cur)
        elif cur is not None and line.strip():
            cur.append(line)
    return entries


def parse_log(text):
    if START not in text or END not in text:
        raise InputError(f"{LOG_NAME} is missing the {START} / {END} markers")
    head, rest = text.split(START, 1)
    body, tail = rest.split(END, 1)
    return head, split_entries(body.strip("\n").splitlines()), tail


def render_log(head, entries, tail):
    body = "\n".join("\n".join(e) for e in entries)
    return f"{head}{START}\n{body + chr(10) if body else ''}{END}{tail}"


def archive_entries(archive_dir, entries, now):
    path = archive_dir / f"{now:%Y-%m}.md"
    if path.exists():
        current = path.read_text(encoding="utf-8").rstrip("\n") + "\n"
    else:
        current = f"# Edit Log archive — {now:%Y-%m}\n\nSnapshot เก่า ไม่ใช้ยืนยันสถานะปัจจุบัน\n\n"
    current += "\n".join("\n".join(e) for e in entries) + "\n"
    atomic_write(path, current)
    return path


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")

    ap = argparse.ArgumentParser(description="Write one Edit Log entry (latest 10 quests).")
    ap.add_argument("--quest", required=True, help="Quest ID, e.g. Q-20261216-short-name")
    ap.add_argument("--files", required=True, help='Comma-separated repo-relative paths, e.g. "src/a.js, docs/b.md"')
    ap.add_argument("--summary", required=True, help="What changed and why (one line)")
    ap.add_argument("--validation", required=True, help="Checks run and limits (one line)")
    ap.add_argument("--context-dir", default=str(DEFAULT_CONTEXT), help=argparse.SUPPRESS)
    args = ap.parse_args(argv)

    try:
        quest = args.quest.strip()
        if not QUEST_RE.match(quest):
            raise InputError(f"--quest '{quest}' must look like Q-YYYYMMDD-short-name (lowercase, digits, hyphens)")
        files = clean_files(args.files)
        summary = clean_text("summary", args.summary)
        validation = clean_text("validation", args.validation)
    except InputError as e:
        fail(str(e))

    ctx = Path(args.context_dir).resolve()
    if not ctx.is_dir():
        fail(f"context dir not found: {ctx}")
    log_path = ctx / LOG_NAME
    archive_dir = ctx / "archive" / "edit-log"
    lock_path = ctx / LOCK_NAME
    for p in (log_path, archive_dir, lock_path):
        if not inside(p, ctx):
            fail(f"refusing path outside {ctx}: {p}")
    archive_dir.mkdir(parents=True, exist_ok=True)

    now = dt.datetime.now()
    entry = [
        f"- **{quest}** · {now:%Y-%m-%d %H:%M} · " + ", ".join(f"`{f}`" for f in files),
        f"  - สรุป: {summary}",
        f"  - ตรวจ: {validation}",
    ]

    acquire_lock(lock_path)
    try:
        text = log_path.read_text(encoding="utf-8") if log_path.exists() else TEMPLATE
        try:
            head, entries, tail = parse_log(text)
        except InputError as e:
            fail(str(e))
        updated = any(HEAD_RE.match(e[0]).group(1) == quest for e in entries)
        entries = [e for e in entries if HEAD_RE.match(e[0]).group(1) != quest]
        entries.insert(0, entry)
        overflow = entries[MAX_ENTRIES:]
        entries = entries[:MAX_ENTRIES]
        if overflow:
            # Archive first: a crash between writes can duplicate, never lose.
            arch = archive_entries(archive_dir, overflow, now)
            print(f"log-edit: archived {len(overflow)} entr{'y' if len(overflow) == 1 else 'ies'} to {arch.relative_to(ctx.parent)}")
        atomic_write(log_path, render_log(head, entries, tail))
    finally:
        release_lock(lock_path)

    print(f"log-edit: {'updated' if updated else 'added'} {quest} ({len(entries)}/{MAX_ENTRIES} entries)")


if __name__ == "__main__":
    main()
