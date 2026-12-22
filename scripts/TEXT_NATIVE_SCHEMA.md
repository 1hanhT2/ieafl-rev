# Text-Native Exam Transcription Spec (for OpenCode / GPT-6 Luna)

Use this specification when transcribing `.pdf`, `.docx`, or `.jpg`/`.png` exam papers from:
- `D:\(03) Study\RESTORED_Material\1 HSG`
- `D:\(03) Study\RESTORED_Material\2 IELTS`
- `public/papers/`

## Dual-Save Rule (Mandatory)
Every transcribed exam JSON MUST be saved to **both** locations:
1. **Archive copy** (mirrored path):
   - `D:\(03) Study\RESTORED_Material\_transcribed\1 HSG\<slug>.json`
   - `D:\(03) Study\RESTORED_Material\_transcribed\2 IELTS\<slug>.json`
2. **App copy** (for `ieafl-rev`):
   - `C:\Users\Thanh12\Documents\Works\ieafl-rev\src\data\transcribed\<slug>.json`

After saving, validate with:
```bash
node scripts/validate_text_native.mjs src/data/transcribed/<slug>.json
```

---

## Format 1: IELTS Listening (`kind: "ielts-listening"`)

```json
{
  "id": "cam21-t1-l",
  "kind": "ielts-listening",
  "source": "Cambridge IELTS 21 · Test 1",
  "parts": [
    {
      "part": 1,
      "title": "PART 1 · Questions 1–10",
      "blocks": []
    }
  ]
}
```

Supported `blocks` inside each part:
1. **`notes`** (note/sentence/summary completion with `{{N}}` inline blanks):
   ```json
   {
     "kind": "notes",
     "instructions": "Complete the notes below. Write ONE WORD AND/OR A NUMBER for each answer.",
     "title": "Notes Title",
     "lead": "Optional intro sentence",
     "groups": [
       {
         "heading": "Group heading",
         "items": [
           { "text": "Line with {{1}} blank", "subitems": ["Sub-bullet with {{2}} blank"] }
         ]
       }
     ]
   }
   ```
2. **`table`** (table completion with `{{N}}` inline blanks):
   ```json
   {
     "kind": "table",
     "instructions": "...",
     "title": "Optional table title",
     "headers": ["Col 1", "Col 2"],
     "rows": [["Row 1 {{8}}", "Text {{9}}"]]
   }
   ```
3. **`choose_two`** (pick TWO letters A–E):
   ```json
   {
     "kind": "choose_two",
     "range": "Questions 11 and 12",
     "instructions": "Choose TWO letters, A–E.",
     "prompt": "Which TWO facts...",
     "qNums": [11, 12],
     "options": [["A", "..."], ["B", "..."]]
   }
   ```
4. **`mcq`** (single-choice A–C or A–D):
   ```json
   {
     "kind": "mcq",
     "range": "Questions 13–15",
     "title": "Optional title",
     "instructions": "Choose the correct letter, A, B or C.",
     "items": [
       { "num": 13, "prompt": "...", "options": [["A", "..."], ["B", "..."], ["C", "..."]] }
     ]
   }
   ```
5. **`match`** (matching list against lettered box):
   ```json
   {
     "kind": "match",
     "range": "Questions 16–20",
     "instructions": "...",
     "boxTitle": "Information",
     "boxOptions": [["A", "..."], ["B", "..."]],
     "items": [{ "num": 16, "label": "Spanish" }]
   }
   ```
6. **`map`** (plan/map/diagram labeling — keep diagram image path if visual):
   ```json
   {
     "kind": "map",
     "range": "Questions 15–20",
     "instructions": "Label the map below. Write the correct letter, A–H, next to Questions 15–20.",
     "title": "Optional map title",
     "image": "/papers/cam21/12.jpg",
     "letters": ["A", "B", "C", "D", "E", "F", "G", "H"],
     "items": [{ "num": 15, "label": "Cafe" }]
   }
   ```

---

## Format 2: HSG / NEC / Chuyên Anh / Olympic 30/4 (`kind: "hsg-paper"`)

Matches `src/examTemplates.ts` sections directly:
```json
{
  "id": "hsg-example-2025",
  "kind": "hsg-paper",
  "examId": "hsg",
  "tier": "tinh_tp",
  "source": "HSG Tỉnh/TP 2025",
  "title": "HSG Tiếng Anh 2025",
  "sections": [
    {
      "id": "sec-mcq",
      "template": "mcq-sheet",
      "shortLabel": "Lexico",
      "title": "Part I · Lexico-Grammar",
      "instructions": "Choose the best answer A, B, C or D.",
      "items": [
        {
          "id": "q1",
          "num": 1,
          "stem": "Sentence with ____ blank.",
          "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
          "answer": "A. ...",
          "explanation": ""
        }
      ]
    }
  ]
}
```

Supported `template` values for HSG/NEC:
- `"mcq-sheet"` (`items`: `{ id, num, stem, options, answer, explanation }`)
- `"word-form-sentences"` (`items`: `{ id, num, before, after, rootWord, answer, acceptedAnswers?, explanation }`)
- `"word-form-passage"` (`passage`, `items`: `{ id, num, rootWord, answer, acceptedAnswers?, explanation }`)
- `"error-correction"` (`passage`, `keys`: `{ id, num, wrongWord, correction, lineHint?, explanation }`)
- `"inline-cloze"` (`mode: "open" | "guided"`, `passage` with `[1]`, `[2]`, `items`: `{ id, num, options?, answer, acceptedAnswers?, explanation }`)
- `"gapped-text"` (`passage` with `[1]`, `paragraphs: { label, text }[]`, `slots`: `{ id, num, answer, explanation }[]`)
- `"multiple-matching"` (`texts: { label, title, text }[]`, `statements`: `{ id, num, prompt, answer, explanation }[]`)
- `"reading-split"` (`passageTitle`, `paragraphs: { label, text }[]`, `questions`: `{ id, num, type, prompt, options?, answer, acceptedAnswers?, evidenceParagraph, explanation }[]`)

## Transcription Rules
- Never invent or paraphrase question text — transcribe verbatim.
- Preserve exact question numbering (`1..40` for IELTS, exact paper numbers for HSG/NEC).
- If answer keys are in a separate file/section, populate `answer` / `answers` and leave `explanation` empty (`""`) if none is provided.
