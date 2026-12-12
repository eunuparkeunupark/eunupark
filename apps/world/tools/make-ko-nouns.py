#!/usr/bin/env python3
"""끝말잇기 사전(apps/world/data/ko-nouns.txt) 만들기.

hunspell 한국어 사전(npm dictionary-ko, 만들어진 사전은 GPL-3.0, 단어 자료는 CC-BY-SA. 라이선스 전문은 data/ko-nouns.LICENSE)의 index.dic 에서
명사 플래그(10, 25)가 붙은 한글 두 글자 이상 단어만 NFC 로 모아 한 줄에 하나씩 쓴다.

  npm pack dictionary-ko && tar xzf dictionary-ko-*.tgz
  python3 apps/world/tools/make-ko-nouns.py package/index.dic
"""
import re, sys, unicodedata, pathlib

src = sys.argv[1] if len(sys.argv) > 1 else 'package/index.dic'
words = set()
for line in open(src, encoding='utf-8'):
    w, _, flag = line.strip().partition('/')
    w = unicodedata.normalize('NFC', w)
    if flag in ('10', '25') and re.fullmatch('[가-힣]{2,}', w):
        words.add(w)
out = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'ko-nouns.txt'
out.write_text('\n'.join(sorted(words)) + '\n', encoding='utf-8')
print(len(words), 'words ->', out)
