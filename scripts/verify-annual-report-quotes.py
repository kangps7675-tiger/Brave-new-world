#!/usr/bin/env python3
"""연례 보고서 노트의 인용이 원문 PDF에 실제로 있는지 대조한다.

쓰는 법: python3 -I scripts/verify-annual-report-quotes.py <원문.pdf> <노트 데이터 .ts>
PDF는 저장소에 두지 않는다(저작권·크기). pdftotext가 필요하다.
각 줄의 `quote`(별표 두 개 `**` 제거)가 pdfPage 쪽 텍스트에 들어 있는지, 인용이 15낱말 이하인지 본다.
"""
import re
import subprocess
import sys


def norm(s: str) -> str:
    s = s.replace("\u00ad ", "").replace("\u00ad", "")  # 줄바꿈용 소프트 하이픈
    s = s.replace("\u2019", "'").replace("\u2018", "'").replace("\u201c", '"').replace("\u201d", '"')
    return " ".join(s.split()).lower()


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    pdf, ts = sys.argv[1], sys.argv[2]
    raw = subprocess.run(["pdftotext", pdf, "-"], capture_output=True, text=True, check=True).stdout
    pages = [norm(p) for p in raw.split("\f")]
    src = open(ts, encoding="utf-8").read()
    bad = 0
    n = 0
    for m in re.finditer(r'quote:\s*"((?:[^"\\]|\\.)*)",\s*\n\s*pdfPage:\s*(\d+)', src):
        quote = m.group(1).replace("**", "")
        page = int(m.group(2))
        n += 1
        words = len(quote.split())
        ok_len = words <= 15
        ok_page = 1 <= page <= len(pages) and norm(quote) in pages[page - 1]
        status = "OK " if ok_len and ok_page else "BAD"
        if status == "BAD":
            bad += 1
        print(f"{status} p{page} {words}w  {quote}")
    print(f"인용 {n}건, 불일치 {bad}건")
    return 1 if bad or n == 0 else 0


if __name__ == "__main__":
    sys.exit(main())
