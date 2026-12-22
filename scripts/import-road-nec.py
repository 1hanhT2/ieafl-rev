"""Run from repo root with the path to the TLTANC Road to NEC folder."""
import json
from pathlib import Path
import re
import subprocess
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

root = Path(sys.argv[1])
output = Path('public/audio')
output.mkdir(parents=True, exist_ok=True)

# These two Word keys use automatic numbering and run directly into commentary.
manual = {
    4: 'TRUE|NOT GIVEN|FALSE|NOT GIVEN|TRUE|fold space in half|huge warping of spacetime|not eternal|(the same) quantum particles|(a) forever increasing density|B|B|D|C|B|pointed their instruments|outermost layer|sublimates into|twenty-six times/26 times|electromagnetic waves|heat signatures|millimeter-sized grains/millimetre-sized grains|stationary rock|gravitational stirring|interstellar objects',
    5: 'TRUE|FALSE|NOT GIVEN|FALSE|TRUE|civil servants|absolutely draconian|foul, filthy air|PM 2.5/PM2.5|(their) crop stubble|B|A|C|A|D|upside down slingshot|voice box|vocal folds|span of pitches|lyrebird|captivity|wired for speech|manipulate their vocal tract|esophageal speech/oesophageal speech|beak opening',
}


def read_keys(n, block):
    if n in manual:
        return manual[n].split('|')
    keys = ['TRUE', 'FALSE', 'FALSE', 'NOT GIVEN', 'TRUE'] if n == 9 else []
    for line in block.splitlines():
        match = re.match(r'^(\d+)\.\s+(.+)', line)
        if match and int(match[1]) == len(keys) + 1:
            keys.append(re.sub(r'\s+\d+\.\d\d$', '', match[2]).strip())
    assert len(keys) == 25, (n, keys)
    return keys


def variants(key):
    key = key.replace('(-)', ' ').replace('decarbonise/ decarbonize electricity',
        'decarbonise electricity/to decarbonize electricity').replace(
        'aging/ageing population', 'aging population/ageing population').replace(
        'LFP batteries/battery', 'LFP batteries/LFP battery')
    optional = re.search(r'\(([^)]+)\)', key)
    if optional:
        return variants(key.replace(optional[0], '')) + variants(key.replace(optional[0], optional[1]))
    choices = [' '.join(s.split()) for s in key.split('/')]
    return list(dict.fromkeys(v for s in choices for v in
        [s, s.replace(',', ''), s.replace('’', "'"), s.replace('WIFI', 'Wi-Fi')]))


def sections(n, text, keys):
    rows = text.strip().splitlines()[:-1]
    result = []
    for part, start in enumerate([0, 12, 24, 56], 1):
        assert rows[start].startswith(f'Part {part}')
        instruction = re.sub(r'^Part \d[.:\s]+', '', rows[start]).replace('\ufeff', '')
        questions = []
        section = dict(instructions=instruction, questions=questions)
        if part == 4:
            passage = re.sub(r'_+', '______', '\n'.join(rows[start+1:]))
            assert all(str(i) in passage for i in range(16, 26)), (n, passage)
            section['passage'] = passage
        for i in range(10 if part == 4 else 5):
            num = 5 * (part - 1) + i + 1
            key = keys[num-1]
            row = start + 1 + (5 if part == 3 else 1) * i
            prompt = f'Blank {num}' if part == 4 else re.sub(rf'^{num}\.\s*', '', rows[row])
            q = dict(num=num, prompt=prompt)
            if part == 1:
                q['options'] = ['TRUE', 'FALSE', 'NOT GIVEN']
                q['answers'] = [{'T':'TRUE', 'F':'FALSE', 'NG':'NOT GIVEN'}.get(key.upper(), key.upper())]
            elif part == 3:
                q['options'] = [letter + '. ' + re.sub(rf'^{letter}(?:\.|\s{{2}})\s*', '', choice)
                                for letter, choice in zip('ABCD', rows[row+1:row+5])]
                q['answers'] = [q['options']['ABCD'.index(key)]]
            else:
                q['answers'] = variants(key)
                if n == 3 and num == 19:
                    q['prompt'] = 'Blank 19 · Enter both words, separated by a comma.'
                    q['answers'].append('corrode or rust')
            assert all(q['answers']) and ('options' not in q or q['answers'][0] in q['options'])
            questions.append(q)
        result.append(section)
    return result


def recording(n, parts):
    files = sorted((root/'Audio'/f'test {n}').glob('*.webm'))
    assert len(files) == 4
    elapsed = 0
    for i, path in enumerate(files, 1):
        assert re.search(rf'part[ -]{i}$', path.stem, re.I)
        parts[i-1]['start'] = round(elapsed)
        elapsed += float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries',
            'format=duration', '-of', 'csv=p=0', str(path)]))
    name = f'nec-road-{n:02}-l.m4a'
    dest = output/name
    if not dest.exists():
        inputs = [arg for path in files for arg in ['-i', str(path)]]
        tmp = dest.with_suffix('.tmp.m4a')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-filter_complex',
            '[0:a][1:a][2:a][3:a]concat=n=4:v=0:a=1', '-vn', '-ac', '1', '-c:a', 'aac',
            '-b:a', '64k', '-movflags', '+faststart', str(tmp)], check=True)
        tmp.replace(dest)
    return round(elapsed)


papers = []
for first in (1, 6):
    with ZipFile(root/f'Mock test {first} to {first+4}.docx') as archive:
        doc = ElementTree.fromstring(archive.read('word/document.xml'))
    lines = [''.join(t.text or '' for t in p.findall('.//{*}t')).strip() for p in doc.findall('.//{*}p')]
    blocks = '\n'.join(filter(None, lines)).split('I. LISTENING (50 POINTS)')[1:]
    assert len(blocks) == 10
    for i in range(5):
        n = first+i
        text, key = [x.split('LEXICO')[0] for x in blocks[2*i:2*i+2]]
        parts = sections(n, text, read_keys(n, key))
        papers.append(dict(test=n, parts=parts))

for paper in papers:
    paper['seconds'] = recording(paper['test'], paper['parts'])
Path('src/data/roadNecListening.json').write_text(json.dumps(papers, ensure_ascii=False, indent=2), encoding='utf8')
