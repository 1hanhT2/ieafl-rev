"""Rebuild the matched Cambridge 17/21 and NEC 2024–25 assets from the study archive.

Run from the repo root: python scripts/import-papers.py "D:\\(03) Study\\RESTORED_Material"
Requires PyMuPDF and FFmpeg. Answer keys are verified separately against the PDFs.
"""
from pathlib import Path
import subprocess, json, re, sys, pymupdf

root = Path(sys.argv[1]).resolve()
ielts = root/'2 IELTS'
nec = root/'1 HSG/1 - Exams/1 - Actual events/3 - HSGQG/2024 - 2025'
assets = Path('public/papers')
assets.mkdir(exist_ok=True)
Path('public/audio').mkdir(exist_ok=True)
meta = []

def pages(pdf, folder, start, end):
    folder = assets/folder
    folder.mkdir(exist_ok=True)
    for n in range(start,end+1):
        out = folder/f'{n}.jpg'
        if not out.exists():
            pdf[n-1].get_pixmap(dpi=144, colorspace=pymupdf.csGRAY).save(out, jpg_quality=86)

def audio(name, files):
    dest = Path(f'public/audio/{name}.m4a')
    if not dest.exists():
        inputs = [arg for f in files for arg in ['-i',str(f)]]
        concat = ['-filter_complex', ''.join(f'[{i}:a]' for i in range(len(files))) + f'concat=n={len(files)}:v=0:a=1'] if len(files)>1 else []
        subprocess.run(['ffmpeg','-loglevel','error',*inputs,*concat,'-vn','-ac','1','-c:a','aac','-b:a','64k','-movflags','+faststart',str(dest)],check=True)
    duration = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(dest)]))
    print(name,round(duration),flush=True)
    return round(duration)

pdf = pymupdf.open(next(nec.glob('NEC_2425*')))
pages(pdf,'nec25',1,10)
summary = ' '.join(pdf[9].get_text().split('150 words.')[1].split('Page 10')[0].split())
summary = summary.replace('arewarning','are warning').replace('wewill','we will').replace('bea third','be a third')
Path('src/data/nec25Summary.json').write_text(json.dumps(summary,ensure_ascii=False),encoding='utf8')
old = nec.parent/'2017 - 2018'
pdf = pymupdf.open(old/'HSGQG 2018.pdf')
pages(pdf,'nec18',1,11)
stress = ' '.join(pdf[9].get_text().split('words long.')[1].split('.....')[0].split()).replace('ﬁ','fi')
Path('src/data/nec18Summary.json').write_text(json.dumps(stress,ensure_ascii=False),encoding='utf8')
audio('nec18-official',[old/'Audio_HSGQG2018.webm'])
provincial = pymupdf.open(next((root/'1 HSG/1 - Exams/2 - Mock/đề Anh').glob('*TINH-BINH-PHUOC-2023-2024*pdf')))
provincial[8].get_pixmap(dpi=135).save(assets/'binh-phuoc.jpg')
dhbb = pymupdf.open(next((root/'1 HSG/1 - Exams/1 - Actual events/1 - DHBB').rglob('TIẾNG ANH 11 - LE KHIET.pdf')))
dhbb[23].get_pixmap(dpi=144).save(assets/'le-khiet.jpg')
audio('dhbb24-30-le-khiet',[Path(dhbb.name).parent/f'PART {n}.webm' for n in range(1,5)])
for b, starts, scripts in [(17,[10,31,53,75],[96,101,107,113,119]),(21,[11,33,55,76],[98,103,108,113,118])]:
    pdf = pymupdf.open(next((ielts/f'03 Official Cambridge/Cambridge IELTS {b}').glob('*.pdf')))
    for i, start in enumerate(starts):
        folder = f'cam{b}'
        writing = ([28,50,72,93] if b==17 else [30,52,73,95])[i]
        pages(pdf,folder,start,writing+1)
        pages(pdf,folder,scripts[i],scripts[i+1]-1)
        tasks = [' '.join(pdf[n-1].get_text().split()) for n in [writing,writing+1]]
        t1 = re.split(r'(?i)on this task\.',tasks[0])[-1].split('Write at least')[0].strip()
        t2 = tasks[1].split('following topic:')[-1].strip().removeprefix('Writing ').split('Give reasons')[0].strip()
        speaking = ' '.join(pdf[writing+1].get_text().replace('\x07','').split())
        interview = speaking.split('EXAMPLE')[1].split('PART 2')[0].split('•')[1:]
        interview = [q.strip().replace('[Why/Why not?]', 'Why or why not?').replace('[Why?]', 'Why?') for q in interview]
        discussion = re.sub(r'You will have to talk.*?you wish\.', '', speaking.split('PART 3')[1]).replace('you wish.', '')
        followups = []
        for topic in discussion.split('Example questions:')[1:]:
            followups.extend(q.strip()+'?' for q in topic.split('?')[:-1])
        assert len(interview)==4 and len(followups)==6, (b,i,interview,followups)
        meta.append(dict(book=b,test=i+1,start=start,writing=writing,script=[scripts[i],scripts[i+1]-1],
                         task1=t1.replace('Writing Summarise','Summarise'),task2=t2,interview=interview,discussion=followups))
for item in meta:
    b,i=item['book'],item['test']
    files=sorted((ielts/f'Extracted_Exercises/Cambridge IELTS {b}/Test {i}').glob('*.mp3'))
    assert len(files)==(4 if b==17 else 1)
    item['seconds']=audio(f'cam{b}-t{i}',files)
audio('nec25-official',list(nec.glob('*.webm')))
Path('src/data/cambridgePapers.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf8')
