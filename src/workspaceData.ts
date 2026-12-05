import type { SkillId } from './firebase';
import type { ExamId } from './examScoring';
import type { WritingChartSpec } from './charts';
import { WRITING_CHART_PRESETS } from './charts';
import type { SentenceTransformItem } from './sentenceTransform';
import type { ExamSectionBlock } from './examTemplates';
import speakingMonologues from './speakingMonologues.json';

export interface ReadingParagraph {
  label: string;
  text: string;
}

export interface ReadingQuestion {
  id: string;
  num: number;
  type: 'tfng' | 'mc' | 'heading' | 'completion';
  prompt: string;
  options?: string[];
  answer: string;
  evidenceParagraph: string;
  explanation: string;
}

export interface ReadingTest {
  id: string;
  examId: ExamId;
  sectionKey: string;
  isMock?: boolean;
  source: string;
  title: string;
  subtitle: string;
  durationSec: number;
  paragraphs: ReadingParagraph[];
  questions: ReadingQuestion[];
  /** Structured multi-part exam templates (NEC, HSG, Olympic 30/4). */
  sections?: ExamSectionBlock[];
}

export interface ListeningCue {
  speaker: string;
  voiceRole: 'host' | 'guest' | 'lecturer';
  text: string;
  highlightPhrase?: string;
}

export interface ListeningQuestion {
  id: string;
  num: number;
  type: 'completion' | 'mc';
  prompt: string;
  wordLimit?: string;
  options?: string[];
  answers: string[];
  explanation: string;
}

export interface ListeningSectionBlock {
  id: string;
  shortLabel: string;
  title: string;
  instructions: string;
  cues: ListeningCue[];
  questions: ListeningQuestion[];
}

export interface ListeningTest {
  id: string;
  examId: ExamId;
  sectionKey: string;
  isMock?: boolean;
  source: string;
  partLabel: string;
  title: string;
  instructions: string;
  durationSec: number;
  cues: ListeningCue[];
  questions: ListeningQuestion[];
  sections?: ListeningSectionBlock[];
}

export interface WritingTaskBlock {
  id: string;
  shortLabel: string;
  title: string;
  task: 'task1' | 'task2';
  minWords: number;
  prompt: string;
  sourcePassage?: string;
  chartSpec?: WritingChartSpec;
  tableData?: {
    caption: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  };
  transformItems?: SentenceTransformItem[];
}

export interface WritingPrompt {
  id: string;
  examId: ExamId;
  sectionKey: string;
  isMock?: boolean;
  task: 'task1' | 'task2';
  shortLabel?: string;
  groupId?: string;
  source: string;
  title: string;
  durationSec: number;
  minWords: number;
  prompt: string;
  sourcePassage?: string;
  chartSpec?: WritingChartSpec;
  transformItems?: SentenceTransformItem[];
  isCustomLocal?: boolean;
  tableData?: {
    caption: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  };
  tasks?: WritingTaskBlock[];
}

export interface SpeakingTurn {
  part: 1 | 2 | 3;
  label: string;
  prompt: string;
  cueCardBullets?: string[];
  prepSec?: number;
  speakSec: number;
}

export interface SpeakingTest {
  id: string;
  examId: ExamId;
  sectionKey: string;
  isMock?: boolean;
  examMode?: 'ielts' | 'nec' | 'hsg';
  source: string;
  title: string;
  turns: SpeakingTurn[];
}

export const READING_TESTS: ReadingTest[] = [
  {
    id: 'mock-r1',
    examId: 'ielts',
    sectionKey: 'reading',
    isMock: true,
    source: '[MOCK EXAM 01] IELTS Academic Reading',
    title: 'Bioluminescent Streetlights & Microbial Architecture',
    subtitle: 'Full Sandbox Mock · 3 Question-Block Parts (8 Exam Questions)',
    durationSec: 1200,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'mock-r1-p1',
        shortLabel: 'Part 1 · TFNG (1–3)',
        title: 'Part 1. True / False / Not Given (Questions 1–3)',
        instructions: 'Read Paragraphs A–E on the left and decide if each statement matches the passage (TRUE), contradicts it (FALSE), or cannot be verified (NOT GIVEN).',
        pointsLabel: '3 items',
        template: 'reading-split',
        passageTitle: 'Bioluminescent Streetlights & Microbial Architecture',
        paragraphs: [
          {
            label: 'A',
            text: 'Municipal street lighting accounts for nearly nineteen percent of global electricity consumption, prompting urban engineers to search for passive biological alternatives. In coastal pilot zones of France and the Netherlands, designers have begun encasing bioluminescent marine bacteria—primarily Aliivibrio fischeri—inside sealed glass tubes that emit a soft turquoise glow without external wiring.'
          },
          {
            label: 'B',
            text: 'Unlike conventional LEDs, bacterial lamps do not generate intense point-source glare that disrupts nocturnal pollinators or human circadian rhythms. Photometric trials in Rambouillet demonstrated that bioluminescent bollards illuminate pedestrian footpaths clearly while cutting upward skyglow by more than seventy percent compared with standard sodium-vapour fixtures.'
          },
          {
            label: 'C',
            text: 'Scaling living light from gallery installations to municipal streets, however, presents formidable biological hurdles. The bacteria require steady nutrient broth and temperatures above eight degrees Celsius to sustain luminescence; during winter cold snaps, colonies rapidly dim unless insulated with phase-change thermal gels.'
          },
          {
            label: 'D',
            text: 'To extend operational lifespans beyond seventy-two hours, biotechnology startups now circulate liquid nutrients through closed-loop micro-pumps powered by small photovoltaic caps. Every four weeks, technicians flush spent biomass and repurpose it as nitrogen-rich agricultural fertiliser, turning maintenance into a circular resource cycle.'
          },
          {
            label: 'E',
            text: 'Urban lighting specialists caution that living lamps will not replace high-output highway floodlights anytime soon. Rather, their niche lies in historic plazas, botanical parks, and waterfront promenades where atmospheric wayfinding matters more than blinding luminance.'
          }
        ],
        questions: [
          {
            id: 'mq1',
            num: 1,
            type: 'tfng',
            prompt: 'Municipal street lighting represents almost one-fifth of worldwide electrical power usage.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            answer: 'TRUE',
            evidenceParagraph: 'A',
            explanation: 'Paragraph A notes street lighting accounts for "nearly nineteen percent of global electricity consumption."'
          },
          {
            id: 'mq2',
            num: 2,
            type: 'tfng',
            prompt: 'Bioluminescent bollards in Rambouillet produced more upward skyglow than traditional sodium-vapour lamps.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            answer: 'FALSE',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B states the bollards cut upward skyglow by more than 70% compared with standard sodium-vapour fixtures.'
          },
          {
            id: 'mq3',
            num: 3,
            type: 'tfng',
            prompt: 'The Netherlands has already replaced half of its national highway lamps with bacterial tubes.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            answer: 'NOT GIVEN',
            evidenceParagraph: 'A',
            explanation: 'Paragraph A mentions coastal pilot zones in the Netherlands, while Paragraph E notes living lamps will not replace highway floodlights soon.'
          }
        ]
      },
      {
        id: 'mock-r1-p2',
        shortLabel: 'Part 2 · Headings & MCQ (4–6)',
        title: 'Part 2. Paragraph Headings & Multiple Choice (Questions 4–6)',
        instructions: 'Match the paragraph heading and select the best option A–D based on the passage on the left.',
        pointsLabel: '3 items',
        template: 'reading-split',
        passageTitle: 'Bioluminescent Streetlights & Microbial Architecture',
        paragraphs: [
          {
            label: 'A',
            text: 'Municipal street lighting accounts for nearly nineteen percent of global electricity consumption, prompting urban engineers to search for passive biological alternatives. In coastal pilot zones of France and the Netherlands, designers have begun encasing bioluminescent marine bacteria—primarily Aliivibrio fischeri—inside sealed glass tubes that emit a soft turquoise glow without external wiring.'
          },
          {
            label: 'B',
            text: 'Unlike conventional LEDs, bacterial lamps do not generate intense point-source glare that disrupts nocturnal pollinators or human circadian rhythms. Photometric trials in Rambouillet demonstrated that bioluminescent bollards illuminate pedestrian footpaths clearly while cutting upward skyglow by more than seventy percent compared with standard sodium-vapour fixtures.'
          },
          {
            label: 'C',
            text: 'Scaling living light from gallery installations to municipal streets, however, presents formidable biological hurdles. The bacteria require steady nutrient broth and temperatures above eight degrees Celsius to sustain luminescence; during winter cold snaps, colonies rapidly dim unless insulated with phase-change thermal gels.'
          },
          {
            label: 'D',
            text: 'To extend operational lifespans beyond seventy-two hours, biotechnology startups now circulate liquid nutrients through closed-loop micro-pumps powered by small photovoltaic caps. Every four weeks, technicians flush spent biomass and repurpose it as nitrogen-rich agricultural fertiliser, turning maintenance into a circular resource cycle.'
          },
          {
            label: 'E',
            text: 'Urban lighting specialists caution that living lamps will not replace high-output highway floodlights anytime soon. Rather, their niche lies in historic plazas, botanical parks, and waterfront promenades where atmospheric wayfinding matters more than blinding luminance.'
          }
        ],
        questions: [
          {
            id: 'mq4',
            num: 4,
            type: 'heading',
            prompt: 'Choose the best heading for Paragraph C:',
            options: [
              'i. Environmental and thermal limits of living lamps',
              'ii. Why solar micro-pumps fail in coastal cities',
              'iii. Turning bacterial waste into farm fertiliser',
              'iv. Early history of sodium-vapour street lighting'
            ],
            answer: 'i. Environmental and thermal limits of living lamps',
            evidenceParagraph: 'C',
            explanation: 'Paragraph C details the nutrient requirements and winter temperature drop below 8°C that dim bacterial colonies.'
          },
          {
            id: 'mq5',
            num: 5,
            type: 'mc',
            prompt: 'What happens to the spent bacterial biomass collected during monthly maintenance?',
            options: [
              'A. It is incinerated in municipal plants.',
              'B. It is reused as nitrogen-rich fertiliser for agriculture.',
              'C. It is mixed into phase-change thermal gels.',
              'D. It is discharged directly into coastal seawater.'
            ],
            answer: 'B. It is reused as nitrogen-rich fertiliser for agriculture.',
            evidenceParagraph: 'D',
            explanation: 'Paragraph D explains technicians flush spent biomass every four weeks and repurpose it as nitrogen-rich agricultural fertiliser.'
          },
          {
            id: 'mq6',
            num: 6,
            type: 'mc',
            prompt: 'According to Paragraph E, where are bioluminescent lamps most suitable?',
            options: [
              'A. High-speed motorway interchanges',
              'B. Underground subway tunnels',
              'C. Historic plazas, parks, and waterfront promenades',
              'D. Industrial shipping ports'
            ],
            answer: 'C. Historic plazas, parks, and waterfront promenades',
            evidenceParagraph: 'E',
            explanation: 'Paragraph E specifies their niche is historic plazas, botanical parks, and waterfront promenades.'
          }
        ]
      },
      {
        id: 'mock-r1-p3',
        shortLabel: 'Part 3 · Completion (7–8)',
        title: 'Part 3. Summary Completion (Questions 7–8)',
        instructions: 'Complete each sentence using ONE WORD ONLY from the passage on the left.',
        pointsLabel: '2 items',
        template: 'reading-split',
        passageTitle: 'Bioluminescent Streetlights & Microbial Architecture',
        paragraphs: [
          {
            label: 'A',
            text: 'Municipal street lighting accounts for nearly nineteen percent of global electricity consumption, prompting urban engineers to search for passive biological alternatives. In coastal pilot zones of France and the Netherlands, designers have begun encasing bioluminescent marine bacteria—primarily Aliivibrio fischeri—inside sealed glass tubes that emit a soft turquoise glow without external wiring.'
          },
          {
            label: 'B',
            text: 'Unlike conventional LEDs, bacterial lamps do not generate intense point-source glare that disrupts nocturnal pollinators or human circadian rhythms. Photometric trials in Rambouillet demonstrated that bioluminescent bollards illuminate pedestrian footpaths clearly while cutting upward skyglow by more than seventy percent compared with standard sodium-vapour fixtures.'
          },
          {
            label: 'C',
            text: 'Scaling living light from gallery installations to municipal streets, however, presents formidable biological hurdles. The bacteria require steady nutrient broth and temperatures above eight degrees Celsius to sustain luminescence; during winter cold snaps, colonies rapidly dim unless insulated with phase-change thermal gels.'
          },
          {
            label: 'D',
            text: 'To extend operational lifespans beyond seventy-two hours, biotechnology startups now circulate liquid nutrients through closed-loop micro-pumps powered by small photovoltaic caps. Every four weeks, technicians flush spent biomass and repurpose it as nitrogen-rich agricultural fertiliser, turning maintenance into a circular resource cycle.'
          },
          {
            label: 'E',
            text: 'Urban lighting specialists caution that living lamps will not replace high-output highway floodlights anytime soon. Rather, their niche lies in historic plazas, botanical parks, and waterfront promenades where atmospheric wayfinding matters more than blinding luminance.'
          }
        ],
        questions: [
          {
            id: 'mq7',
            num: 7,
            type: 'completion',
            prompt: 'ONE WORD ONLY: Bacterial lamps emit a gentle ________ glow without needing external electrical wiring.',
            answer: 'turquoise',
            evidenceParagraph: 'A',
            explanation: 'Paragraph A describes sealed glass tubes that "emit a soft turquoise glow without external wiring."'
          },
          {
            id: 'mq8',
            num: 8,
            type: 'completion',
            prompt: 'ONE WORD ONLY: Closed-loop micro-pumps are driven by compact ________ caps mounted on the lamps.',
            answer: 'photovoltaic',
            evidenceParagraph: 'D',
            explanation: 'Paragraph D states liquid nutrients circulate through micro-pumps "powered by small photovoltaic caps."'
          }
        ]
      }
    ]
  },
  {
    id: 'nec25-rc1',
    examId: 'nec',
    sectionKey: 'reading',
    isMock: true,
    source: 'NEC (HSGQG) · III. Reading (50 points)',
    title: 'Open Cloze, Gapped Text & Multiple Matching',
    subtitle: 'NEC Part C (5.0 / 20.0 pts) · 3 Official NEC Reading Formats (16 Items)',
    durationSec: 1800,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'nec-rc-p1',
        shortLabel: 'Part 1 · Open Cloze',
        title: 'Part 1. Read the passage and fill each numbered blank with ONE suitable word.',
        instructions: 'Type ONE word directly into each blank inside the passage. Your entries sync automatically to the answer strip below.',
        pointsLabel: '6 items · 1 pt each',
        template: 'inline-cloze',
        clozeMode: 'open',
        passageTitle: 'John Harrison’s Marine Chronometer & the Longitude Problem',
        passageParagraphs: [
          'Few inventions reshaped maritime navigation as decisively as John Harrison’s marine chronometer. Prior to the eighteenth century, sailors could compute latitude with relative ease, yet determining longitude remained an intractable puzzle—so much {{nc1}} that entire fleets routinely drifted off course onto uncharted reefs. In 1714, Parliament offered a staggering £20,000 prize to {{nc2}} could devise a reliable method for measuring east–west position at sea.',
          'Most astronomers assumed the solution lay in lunar-distance tables, dismissing mechanical timekeepers as hopelessly fragile. Harrison, a self-taught Yorkshire carpenter, begged to {{nc3}}. Working in near isolation for three decades, he engineered bimetallic strips to counter temperature swings and frictionless caged roller bearings that required {{nc4}} oil whatsoever.',
          'Even after his pocket-sized H4 watch lost barely five seconds on a transatlantic voyage to Jamaica, the Board of Longitude withheld the full reward, insisting his prototype {{nc5}} replicated by an independent watchmaker. Rarely {{nc6}} a single artisan’s persistence so thoroughly overturned the scientific establishment of an era.'
        ],
        items: [
          {
            id: 'nc1',
            num: 46,
            answer: 'so',
            explanation: 'The fixed correlative structure "so much so that..." intensifies the preceding statement.'
          },
          {
            id: 'nc2',
            num: 47,
            answer: 'whoever',
            acceptedAnswers: ['anyone'],
            explanation: '"Whoever" acts as the object of "to" and subject of "could devise" ("to whoever could devise...").'
          },
          {
            id: 'nc3',
            num: 48,
            answer: 'differ',
            explanation: 'Standard C1–C2 collocation: "beg to differ" (politely disagree).'
          },
          {
            id: 'nc4',
            num: 49,
            answer: 'no',
            explanation: 'Emphatic negation before a noun + "whatsoever": "required no oil whatsoever."'
          },
          {
            id: 'nc5',
            num: 50,
            answer: 'be',
            explanation: 'Mandative subjunctive after "insisting (that) his prototype be replicated."'
          },
          {
            id: 'nc6',
            num: 51,
            answer: 'has',
            acceptedAnswers: ['had'],
            explanation: 'Negative inversion after fronted "Rarely" + singular subject "a single artisan’s persistence" + past participle "overturned" requires "has" (or "had").'
          }
        ]
      },
      {
        id: 'nec-rc-p2',
        shortLabel: 'Part 2 · Gapped Text',
        title: 'Part 2. Four paragraphs have been removed from the article. Choose from A–E the one which fits each gap (52–55).',
        instructions: 'There is ONE extra paragraph which you do not need to use. Select a gap slot on the left, then assign a paragraph from the bank on the right.',
        pointsLabel: '4 gaps · 1 extra distractor',
        template: 'gapped-text',
        articleTitle: 'Why Cognitive Offloading Reshapes Modern Memory',
        articleSubtitle: 'Adapted from Contemporary Cognitive Psychology Review',
        segments: [
          {
            kind: 'paragraph',
            text: 'Psychologists define cognitive offloading as the habit of relying on external artefacts—calendars, GPS routes, or searchable notebooks—to lighten working-memory load. Whenever a commuter checks a transit app instead of rehearsing a route map, mental effort is transferred from biological neurons to silicon storage.'
          },
          { kind: 'gap', slotId: 'ng1' },
          {
            kind: 'paragraph',
            text: 'Controlled laboratory trials complicate that gloomy verdict, however. In a landmark series of memory-load studies, participants who were permitted to save a preliminary list of words to a computer file actually recalled a subsequent, unsaved list with significantly higher accuracy than peers forced to memorize both sets.'
          },
          { kind: 'gap', slotId: 'ng2' },
          {
            kind: 'paragraph',
            text: 'Yet this selective benefit hinges on a fragile boundary. When students outsource not only logistical reminders but the act of summarizing and connecting ideas, they quietly forfeit what learning scientists call "desirable difficulty"—the productive struggle that strengthens neural retrieval pathways.'
          },
          { kind: 'gap', slotId: 'ng3' },
          {
            kind: 'paragraph',
            text: 'Forward-looking educators therefore advocate a hybrid discipline known as memory-first synthesis. Before opening an indexed archive or search bar, learners spend three minutes drafting a bare outline from unaided recall, then verify gaps against their stored notes.'
          },
          { kind: 'gap', slotId: 'ng4' }
        ],
        slots: [
          {
            id: 'ng1',
            num: 52,
            answer: 'C',
            explanation: 'C introduces the "gloomy verdict" ("digital amnesia" / alarming headlines) that the following paragraph directly references ("complicate that gloomy verdict, however").'
          },
          {
            id: 'ng2',
            num: 53,
            answer: 'A',
            explanation: 'A explains why saving the first list helped recall the second ("clearing routine clutter from working memory frees executive bandwidth").'
          },
          {
            id: 'ng3',
            num: 54,
            answer: 'E',
            explanation: 'E illustrates the classroom consequence of forfeiting desirable difficulty ("passive lookup produces an illusion of mastery").'
          },
          {
            id: 'ng4',
            num: 55,
            answer: 'B',
            explanation: 'B concludes the article by confirming the empirical payoff of the "memory-first synthesis" routine just described.'
          }
        ],
        bank: [
          {
            letter: 'A',
            text: 'The mechanism behind this surprising gain is straightforward: clearing routine clutter from working memory frees executive bandwidth for deeper encoding of new, higher-priority material.'
          },
          {
            letter: 'B',
            text: 'Classroom longitudinal studies confirm that this simple sequence delivers the best of both worlds—preserving deep conceptual recall while letting external tools handle exact dates and citations.'
          },
          {
            letter: 'C',
            text: 'Popular commentary frequently greets this trend with alarm, warning that ubiquitous smartphones are inducing a generation-wide "digital amnesia" that erodes every facet of human recall.'
          },
          {
            letter: 'D',
            text: 'By contrast, nineteenth-century telegraph operators developed extraordinary auditory shorthand skills because copper cables could transmit only a handful of words per minute.'
          },
          {
            letter: 'E',
            text: 'Without that effortful reconstruction, passive lookup creates a seductive illusion of mastery: a page looks familiar on screen, yet evaporates the moment the exam booklet opens.'
          }
        ]
      },
      {
        id: 'nec-rc-p3',
        shortLabel: 'Part 3 · Multiple Matching',
        title: 'Part 3. Read the four extracts (A–D) in which architects reflect on concert-hall acoustics. For questions 56–61, choose from sections A–D.',
        instructions: 'The sections may be chosen more than once. Click A, B, C, or D directly in the matching matrix.',
        pointsLabel: '6 statements · A–D',
        template: 'multiple-matching',
        passageTitle: 'Designing Silence and Resonance: Four Acoustic Architects',
        sections: [
          {
            letter: 'A',
            title: 'Clara Lindholm — Timber & Tactile Warmth',
            text: 'Clients are often astonished to learn that an auditorium’s perceived warmth has less to do with high-tech loudspeakers than with the microscopic porosity of kiln-dried spruce. Earlier in my career, I trusted computer ray-tracing models blindly—until a chamber hall we built in Oslo sounded oddly brittle at its inaugural rehearsal. Adding hand-carved oak diffusers along the side balconies rescued the cello register overnight, teaching me to treat acoustic software as an advisor rather than an oracle.'
          },
          {
            letter: 'B',
            title: 'Kenji Takahashi — Eliminating Urban Rumble',
            text: 'Before a single violin note can bloom, a city concert hall must first achieve radical silence. Our Tokyo studio suspended an entire 1,800-seat concrete shell on laminated rubber bearings to isolate it from a subway tunnel running twelve metres underneath. People assume acoustic isolation is purely an engineering calculation, yet the psychological shift when an audience steps from rush-hour clamour into a 15-decibel hush alters how attentively they listen.'
          },
          {
            letter: 'C',
            title: 'Nadia Benali — The Paradox of Adjustable Halls',
            text: 'Municipal councils love multipurpose venues that promise to host symphonies on Friday and amplified lectures on Saturday. Motorized velvet banners and pivoting ceiling canopies can indeed trim reverberation time by nearly a second, though purists grumble that compromise rooms rarely match the bloom of a dedicated shoebox hall. Still, given tight public budgets, designing flexible civic spaces that genuinely serve local schools outweighs chasing acoustic perfection for an elite few.'
          },
          {
            letter: 'D',
            title: 'Tomasz Zieliński — Learning from Historic Errors',
            text: 'Oddly enough, some of the most celebrated nineteenth-century halls owe their lush sound to structural quirks nobody planned. Plaster niches designed purely for ornamental statues happened to scatter harsh high-frequency reflections evenly across the stalls. Today we run 1:10 scale physical models filled with nitrogen gas—replacing air so ultrasonic test pulses mimic real wavelengths—before pouring a single cubic metre of concrete.'
          }
        ],
        statements: [
          {
            id: 'nmm1',
            num: 56,
            statement: 'admits having placed excessive confidence in digital acoustic simulations early in their career?',
            answer: 'A',
            explanation: 'Section A: "Earlier in my career, I trusted computer ray-tracing models blindly..."'
          },
          {
            id: 'nmm2',
            num: 57,
            statement: 'justifies accepting minor acoustic compromises for the sake of wider community access?',
            answer: 'C',
            explanation: 'Section C argues flexible civic spaces serving local schools outweigh chasing perfection for an elite few.'
          },
          {
            id: 'nmm3',
            num: 58,
            statement: 'describes testing a miniature replica of a hall using a modified gas environment?',
            answer: 'D',
            explanation: 'Section D mentions running "1:10 scale physical models filled with nitrogen gas" to test ultrasonic pulses.'
          },
          {
            id: 'nmm4',
            num: 59,
            statement: 'highlights the mental effect that near-total quietness has on listeners entering a venue?',
            answer: 'B',
            explanation: 'Section B notes "the psychological shift when an audience steps from rush-hour clamour into a 15-decibel hush."'
          },
          {
            id: 'nmm5',
            num: 60,
            statement: 'points out that decorative features in older buildings accidentally improved sound distribution?',
            answer: 'D',
            explanation: 'Section D notes "Plaster niches designed purely for ornamental statues happened to scatter harsh high-frequency reflections."'
          },
          {
            id: 'nmm6',
            num: 61,
            statement: 'recounts fixing an overly harsh inaugural sound by installing wooden panels on the sides?',
            answer: 'A',
            explanation: 'Section A describes rescuing the brittle Oslo hall by "Adding hand-carved oak diffusers along the side balconies."'
          }
        ]
      }
    ]
  },
  {
    id: 'cam20-r1',
    examId: 'ielts',
    sectionKey: 'reading',
    source: 'Cambridge IELTS 20 · Reading Passage 1',
    title: 'Urban Microclimates & Vertical Canopy',
    subtitle: 'Academic Reading · 3 Question-Block Parts (8 Exam Questions)',
    durationSec: 1200,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'cam20-r1-p1',
        shortLabel: 'Part 1 · TFNG (1–3)',
        title: 'Part 1. True / False / Not Given (Questions 1–3)',
        instructions: 'Evaluate statements 1–3 against Paragraphs A–E on the left.',
        pointsLabel: '3 items',
        template: 'reading-split',
        passageTitle: 'Urban Microclimates & Vertical Canopy',
        paragraphs: [
          {
            label: 'A',
            text: 'As dense metropolitan districts replace permeable soil with asphalt and glazed facades, daytime surfaces absorb solar radiation and release it slowly after sunset. Meteorologists call this phenomenon the urban heat island effect, which routinely elevates nocturnal city temperatures by three to five degrees Celsius compared with surrounding rural basins. While reflective roof coatings mitigate direct absorption, municipal planners increasingly view multi-layered vegetation as a more durable thermal buffer.'
          },
          {
            label: 'B',
            text: 'In Singapore and Milan, architects have pioneered vertical forests—high-rise residential towers whose cantilevered balconies support hundreds of mature shrubs and medium-sized trees. Early sceptics warned that irrigated soil troughs would overload structural slabs and demand prohibitive maintenance budgets. However, ten-year engineering audits in Milan revealed that reinforced concrete decks experienced negligible fatigue, while residents reported a thirty-percent reduction in summer air-conditioning demand.'
          },
          {
            label: 'C',
            text: 'Beyond cooling interior rooms, vertical foliage alters street-level aerodynamics and acoustic profiles. Dense leaf canopies break up downdraughts that normally funnel wind aggressively around glass skyscrapers, creating calmer pedestrian plazas below. Simultaneously, porous soil beds and irregular leaf surfaces scatter low-frequency traffic rumble, trimming ambient street noise by up to six decibels along busy arterial corridors.'
          },
          {
            label: 'D',
            text: 'Nevertheless, ecological benefits do not emerge automatically from planting greenery on concrete. Botanists emphasize that species selection dictates survival rates: wind-exposed upper storeys suffer rapid moisture loss, killing ornamental plants native to sheltered valleys. Successful projects pair drought-tolerant native species with automated drip irrigation fed by harvested rainwater, eliminating reliance on potable municipal water supplies.'
          },
          {
            label: 'E',
            text: 'Critics still question whether luxury green towers address urban equity. Because structural reinforcement raises initial construction outlays by roughly five percent, early developments have predominantly served affluent buyers rather than public housing estates. Recent pilot schemes in Rotterdam and Vienna aim to reverse that imbalance by retrofitting modular steel trellises onto existing social housing blocks at a fraction of new-build costs.'
          }
        ],
        questions: [
          {
            id: 'q1',
            num: 1,
            type: 'tfng',
            prompt: 'The urban heat island effect causes nighttime temperatures in cities to be noticeably warmer than nearby countryside.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            answer: 'TRUE',
            evidenceParagraph: 'A',
            explanation: 'Paragraph A states the effect "routinely elevates nocturnal city temperatures by three to five degrees Celsius compared with surrounding rural basins."'
          },
          {
            id: 'q2',
            num: 2,
            type: 'tfng',
            prompt: 'Ten-year inspections in Milan confirmed that irrigated balconies caused severe structural damage to concrete slabs.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            answer: 'FALSE',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B contradicts this directly: ten-year audits revealed that reinforced concrete decks "experienced negligible fatigue."'
          },
          {
            id: 'q3',
            num: 3,
            type: 'tfng',
            prompt: 'Singapore currently maintains more vertical forest towers than any other city in Southeast Asia.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            answer: 'NOT GIVEN',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B mentions Singapore as a pioneer alongside Milan, but gives no regional ranking or count comparison.'
          }
        ]
      },
      {
        id: 'cam20-r1-p2',
        shortLabel: 'Part 2 · Headings & MCQ (4–6)',
        title: 'Part 2. Matching Headings & Multiple Choice (Questions 4–6)',
        instructions: 'Select the best heading for Paragraphs C and D, then answer the multiple-choice question.',
        pointsLabel: '3 items',
        template: 'reading-split',
        passageTitle: 'Urban Microclimates & Vertical Canopy',
        paragraphs: [
          {
            label: 'A',
            text: 'As dense metropolitan districts replace permeable soil with asphalt and glazed facades, daytime surfaces absorb solar radiation and release it slowly after sunset. Meteorologists call this phenomenon the urban heat island effect, which routinely elevates nocturnal city temperatures by three to five degrees Celsius compared with surrounding rural basins. While reflective roof coatings mitigate direct absorption, municipal planners increasingly view multi-layered vegetation as a more durable thermal buffer.'
          },
          {
            label: 'B',
            text: 'In Singapore and Milan, architects have pioneered vertical forests—high-rise residential towers whose cantilevered balconies support hundreds of mature shrubs and medium-sized trees. Early sceptics warned that irrigated soil troughs would overload structural slabs and demand prohibitive maintenance budgets. However, ten-year engineering audits in Milan revealed that reinforced concrete decks experienced negligible fatigue, while residents reported a thirty-percent reduction in summer air-conditioning demand.'
          },
          {
            label: 'C',
            text: 'Beyond cooling interior rooms, vertical foliage alters street-level aerodynamics and acoustic profiles. Dense leaf canopies break up downdraughts that normally funnel wind aggressively around glass skyscrapers, creating calmer pedestrian plazas below. Simultaneously, porous soil beds and irregular leaf surfaces scatter low-frequency traffic rumble, trimming ambient street noise by up to six decibels along busy arterial corridors.'
          },
          {
            label: 'D',
            text: 'Nevertheless, ecological benefits do not emerge automatically from planting greenery on concrete. Botanists emphasize that species selection dictates survival rates: wind-exposed upper storeys suffer rapid moisture loss, killing ornamental plants native to sheltered valleys. Successful projects pair drought-tolerant native species with automated drip irrigation fed by harvested rainwater, eliminating reliance on potable municipal water supplies.'
          },
          {
            label: 'E',
            text: 'Critics still question whether luxury green towers address urban equity. Because structural reinforcement raises initial construction outlays by roughly five percent, early developments have predominantly served affluent buyers rather than public housing estates. Recent pilot schemes in Rotterdam and Vienna aim to reverse that imbalance by retrofitting modular steel trellises onto existing social housing blocks at a fraction of new-build costs.'
          }
        ],
        questions: [
          {
            id: 'q4',
            num: 4,
            type: 'heading',
            prompt: 'Choose the best heading for Paragraph C:',
            options: [
              'i. Financial barriers facing social housing upgrades',
              'ii. Wind calming and noise reduction at street level',
              'iii. Rainwater storage failures on upper balconies',
              'iv. Historical origins of reflective roof paints'
            ],
            answer: 'ii. Wind calming and noise reduction at street level',
            evidenceParagraph: 'C',
            explanation: 'Paragraph C focuses on aerodynamics (breaking up downdraughts) and acoustics (trimming ambient street noise by up to 6 dB).'
          },
          {
            id: 'q5',
            num: 5,
            type: 'heading',
            prompt: 'Choose the best heading for Paragraph D:',
            options: [
              'i. Why botanical choice and smart irrigation determine survival',
              'ii. How concrete reinforcement increases energy usage',
              'iii. Public opposition to pedestrian plazas',
              'iv. Comparing Milan and Vienna tax incentives'
            ],
            answer: 'i. Why botanical choice and smart irrigation determine survival',
            evidenceParagraph: 'D',
            explanation: 'Paragraph D explains that drought-tolerant native species paired with rainwater drip irrigation prevent upper-storey plant failure.'
          },
          {
            id: 'q6',
            num: 6,
            type: 'mc',
            prompt: 'Why have early vertical forest developments mainly attracted wealthy buyers?',
            options: [
              'A. Municipalities banned them from public land.',
              'B. Structural reinforcement adds around five percent to construction costs.',
              'C. Air-conditioning units had to be replaced every year.',
              'D. Ornamental plants required imported valley soil.'
            ],
            answer: 'B. Structural reinforcement adds around five percent to construction costs.',
            evidenceParagraph: 'E',
            explanation: 'Paragraph E notes structural reinforcement raises initial construction outlays by roughly 5%, skewing early projects toward affluent buyers.'
          }
        ]
      },
      {
        id: 'cam20-r1-p3',
        shortLabel: 'Part 3 · Summary Completion (7–8)',
        title: 'Part 3. Summary Completion (Questions 7–8)',
        instructions: 'Complete the notes using ONE WORD ONLY from the passage on the left.',
        pointsLabel: '2 items',
        template: 'reading-split',
        passageTitle: 'Urban Microclimates & Vertical Canopy',
        paragraphs: [
          {
            label: 'A',
            text: 'As dense metropolitan districts replace permeable soil with asphalt and glazed facades, daytime surfaces absorb solar radiation and release it slowly after sunset. Meteorologists call this phenomenon the urban heat island effect, which routinely elevates nocturnal city temperatures by three to five degrees Celsius compared with surrounding rural basins. While reflective roof coatings mitigate direct absorption, municipal planners increasingly view multi-layered vegetation as a more durable thermal buffer.'
          },
          {
            label: 'B',
            text: 'In Singapore and Milan, architects have pioneered vertical forests—high-rise residential towers whose cantilevered balconies support hundreds of mature shrubs and medium-sized trees. Early sceptics warned that irrigated soil troughs would overload structural slabs and demand prohibitive maintenance budgets. However, ten-year engineering audits in Milan revealed that reinforced concrete decks experienced negligible fatigue, while residents reported a thirty-percent reduction in summer air-conditioning demand.'
          },
          {
            label: 'C',
            text: 'Beyond cooling interior rooms, vertical foliage alters street-level aerodynamics and acoustic profiles. Dense leaf canopies break up downdraughts that normally funnel wind aggressively around glass skyscrapers, creating calmer pedestrian plazas below. Simultaneously, porous soil beds and irregular leaf surfaces scatter low-frequency traffic rumble, trimming ambient street noise by up to six decibels along busy arterial corridors.'
          },
          {
            label: 'D',
            text: 'Nevertheless, ecological benefits do not emerge automatically from planting greenery on concrete. Botanists emphasize that species selection dictates survival rates: wind-exposed upper storeys suffer rapid moisture loss, killing ornamental plants native to sheltered valleys. Successful projects pair drought-tolerant native species with automated drip irrigation fed by harvested rainwater, eliminating reliance on potable municipal water supplies.'
          },
          {
            label: 'E',
            text: 'Critics still question whether luxury green towers address urban equity. Because structural reinforcement raises initial construction outlays by roughly five percent, early developments have predominantly served affluent buyers rather than public housing estates. Recent pilot schemes in Rotterdam and Vienna aim to reverse that imbalance by retrofitting modular steel trellises onto existing social housing blocks at a fraction of new-build costs.'
          }
        ],
        questions: [
          {
            id: 'q7',
            num: 7,
            type: 'completion',
            prompt: 'Summary Completion (ONE WORD ONLY): Successful high-rise gardens use automated drip systems supplied by collected ________ rather than municipal drinking water.',
            answer: 'rainwater',
            evidenceParagraph: 'D',
            explanation: 'Paragraph D states automated drip irrigation is "fed by harvested rainwater, eliminating reliance on potable municipal water supplies."'
          },
          {
            id: 'q8',
            num: 8,
            type: 'completion',
            prompt: 'Summary Completion (ONE WORD ONLY): Pilots in Rotterdam and Vienna lower retrofit expenses by attaching modular steel ________ to existing social housing.',
            answer: 'trellises',
            evidenceParagraph: 'E',
            explanation: 'Paragraph E explicitly states retrofitting "modular steel trellises onto existing social housing blocks."'
          }
        ]
      }
    ]
  },
  {
    id: 'cam19-r2',
    examId: 'ielts',
    sectionKey: 'reading',
    source: 'Cambridge IELTS 19 · Reading Passage 2',
    title: 'Hydrothermal Vents & Chemosynthetic Ecosystems',
    subtitle: 'Academic Reading · 2 Question-Block Parts (6 Exam Questions)',
    durationSec: 1200,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'cam19-r2-p1',
        shortLabel: 'Part 1 · YNNG (1–3)',
        title: 'Part 1. Yes / No / Not Given (Questions 1–3)',
        instructions: 'Do the following statements agree with the claims of the writer in Paragraphs A–C?',
        pointsLabel: '3 items',
        template: 'reading-split',
        passageTitle: 'Hydrothermal Vents & Chemosynthetic Ecosystems',
        paragraphs: [
          {
            label: 'A',
            text: 'Until 1977, marine biologists assumed that all complex life on Earth depended ultimately on sunlight and photosynthesis. That consensus shattered when the submersible Alvin descended 2,500 metres along the Galápagos Rift and photographed dense colonies of giant tube worms thriving beside superheated mineral chimneys in pitch-black water.'
          },
          {
            label: 'B',
            text: 'Rather than harvesting solar photons, specialized microbes living inside the worms oxidize hydrogen sulfide pouring from volcanic fissures—a biochemical pathway termed chemosynthesis. Because vent plumes cool rapidly on contact with frigid abyssal seawater, ecosystems cluster within tight thermal bands just a few metres wide.'
          },
          {
            label: 'C',
            text: 'Some astrobiologists argue that hydrothermal vents offer the strongest analogue for how early life may have originated on Earth and might persist beneath the icy crusts of Europa or Enceladus. Critics caution that mineral gradients alone cannot prove biological emergence without replicating genetic self-assembly in laboratory pressure chambers.'
          }
        ],
        questions: [
          {
            id: 'q1',
            num: 1,
            type: 'tfng',
            prompt: 'Before 1977, scientists widely believed complex ecosystems required sunlight.',
            options: ['YES', 'NO', 'NOT GIVEN'],
            answer: 'YES',
            evidenceParagraph: 'A',
            explanation: 'Paragraph A confirms biologists assumed all complex life depended ultimately on sunlight and photosynthesis until 1977.'
          },
          {
            id: 'q2',
            num: 2,
            type: 'tfng',
            prompt: 'Hydrothermal vent organisms spread evenly across hundreds of kilometres of abyssal plain.',
            options: ['YES', 'NO', 'NOT GIVEN'],
            answer: 'NO',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B states ecosystems "cluster within tight thermal bands just a few metres wide."'
          },
          {
            id: 'q3',
            num: 3,
            type: 'tfng',
            prompt: 'Space probes have already confirmed living microbes beneath the ice crust of Enceladus.',
            options: ['YES', 'NO', 'NOT GIVEN'],
            answer: 'NOT GIVEN',
            evidenceParagraph: 'C',
            explanation: 'Paragraph C only states life "might persist" beneath Europa or Enceladus; no probe confirmation is mentioned.'
          }
        ]
      },
      {
        id: 'cam19-r2-p2',
        shortLabel: 'Part 2 · MCQ & Summary (4–6)',
        title: 'Part 2. Multiple Choice & Summary Completion (Questions 4–6)',
        instructions: 'Answer Question 4 by selecting A–D, then complete Questions 5–6 using ONE WORD ONLY from the passage.',
        pointsLabel: '3 items',
        template: 'reading-split',
        passageTitle: 'Hydrothermal Vents & Chemosynthetic Ecosystems',
        paragraphs: [
          {
            label: 'A',
            text: 'Until 1977, marine biologists assumed that all complex life on Earth depended ultimately on sunlight and photosynthesis. That consensus shattered when the submersible Alvin descended 2,500 metres along the Galápagos Rift and photographed dense colonies of giant tube worms thriving beside superheated mineral chimneys in pitch-black water.'
          },
          {
            label: 'B',
            text: 'Rather than harvesting solar photons, specialized microbes living inside the worms oxidize hydrogen sulfide pouring from volcanic fissures—a biochemical pathway termed chemosynthesis. Because vent plumes cool rapidly on contact with frigid abyssal seawater, ecosystems cluster within tight thermal bands just a few metres wide.'
          },
          {
            label: 'C',
            text: 'Some astrobiologists argue that hydrothermal vents offer the strongest analogue for how early life may have originated on Earth and might persist beneath the icy crusts of Europa or Enceladus. Critics caution that mineral gradients alone cannot prove biological emergence without replicating genetic self-assembly in laboratory pressure chambers.'
          }
        ],
        questions: [
          {
            id: 'q4',
            num: 4,
            type: 'mc',
            prompt: 'What energy source powers the microbes living inside giant tube worms?',
            options: [
              'A. Filtered surface sunlight',
              'B. Oxidizing hydrogen sulfide from volcanic fissures',
              'C. Freezing abyssal currents',
              'D. Laboratory pressure chambers'
            ],
            answer: 'B. Oxidizing hydrogen sulfide from volcanic fissures',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B specifies microbes "oxidize hydrogen sulfide pouring from volcanic fissures."'
          },
          {
            id: 'q5',
            num: 5,
            type: 'completion',
            prompt: 'ONE WORD ONLY: The dark-ocean biochemical process that replaces photosynthesis at hydrothermal vents is called ________.',
            answer: 'chemosynthesis',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B names this biochemical pathway "chemosynthesis."'
          },
          {
            id: 'q6',
            num: 6,
            type: 'completion',
            prompt: 'ONE WORD ONLY: The research vessel that photographed the Galápagos Rift vent colonies in 1977 was named ________.',
            answer: 'Alvin',
            evidenceParagraph: 'A',
            explanation: 'Paragraph A identifies the submersible as "Alvin."'
          }
        ]
      }
    ]
  },
  {
    id: 'sat25-rwm1',
    examId: 'sat',
    sectionKey: 'rw',
    source: 'Digital SAT · Reading & Writing',
    title: 'SAT R&W: Modules 1 & 2 (Per-Question Bluebook Runner)',
    subtitle: 'Digital SAT Reading & Writing (200–800 scale) · 2 Adaptive Modules · 10 Questions',
    durationSec: 1200,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'sat-rw-m1',
        shortLabel: 'Module 1 · R&W (1–5)',
        title: 'Module 1 · Craft, Structure & Standard English',
        instructions: 'Answer one question per screen. Use Mark for Review, eliminate choices with ✕, or open the Question Navigator below.',
        template: 'sat-module',
        subject: 'rw',
        moduleNumber: 1,
        items: [
          {
            id: 'sr1-1',
            num: 1,
            domain: 'Information & Ideas',
            questionType: 'mc',
            stimulusLabel: 'BOTANY FIELD STUDY',
            stimulusText: 'Botanist Dr. Clara Osei hypothesized that alpine mosses survive winter desiccation not by thickening their cell walls, as long assumed, but by synthesizing trehalose sugars that vitrify cytoplasm into a glass-like matrix. When her team analyzed specimens from 3,400 meters, cell-wall thickness matched lowland relatives while trehalose concentrations surged twelvefold.',
            prompt: 'Which finding most directly supports Dr. Osei’s hypothesis?',
            options: [
              'A. Alpine mosses had thicker cell walls than lowland species.',
              'B. Trehalose concentrations rose twelvefold while cell-wall thickness remained comparable to lowland mosses.',
              'C. Lowland mosses grew faster above 3,400 meters.',
              'D. Cytoplasm dissolved completely during winter frost.'
            ],
            answer: 'B. Trehalose concentrations rose twelvefold while cell-wall thickness remained comparable to lowland mosses.',
            explanation: 'Cell-wall thickness matched lowland relatives while trehalose surged twelvefold, validating Osei’s sugar-vitrification mechanism.'
          },
          {
            id: 'sr1-2',
            num: 2,
            domain: 'Standard English Conventions',
            questionType: 'mc',
            stimulusLabel: 'ARCHITECTURAL MONOGRAPH',
            stimulusText: 'Completed in 1931 and spanning 1,067 meters across the Hudson River, the George Washington Bridge—engineered by Othmar Ammann, whose minimalist suspension design eliminated heavy stone cladding—______ a landmark of twentieth-century structural elegance.',
            prompt: 'Which choice completes the text so that it conforms to the conventions of Standard English?',
            options: ['A. remaining', 'B. have remained', 'C. remains', 'D. to remain'],
            answer: 'C. remains',
            explanation: 'The singular subject "the George Washington Bridge" requires a finite singular main verb ("remains") after the parenthetical em-dash modifier.'
          },
          {
            id: 'sr1-3',
            num: 3,
            domain: 'Craft & Structure · Words in Context',
            questionType: 'mc',
            stimulusLabel: 'MARINE BATHYMETRY',
            stimulusText: 'Early cartographers often treated ocean trenches as featureless voids, yet sonar bathymetry revealed a surprisingly ______ topography of jagged ridges, brine pools, and hydrothermal chimneys.',
            prompt: 'Which choice completes the text with the most logical and precise word?',
            options: ['A. uniform', 'B. intricate', 'C. transient', 'D. obsolete'],
            answer: 'B. intricate',
            explanation: 'Contrast with "featureless voids" plus examples ("jagged ridges, brine pools, hydrothermal chimneys") calls for "intricate."'
          },
          {
            id: 'sr1-4',
            num: 4,
            domain: 'Expression of Ideas · Transitions',
            questionType: 'mc',
            stimulusLabel: 'URBAN CLIMATOLOGY',
            stimulusText: 'Urban tree canopies lower afternoon pavement temperatures by shading asphalt surfaces. ______, leaf transpiration releases water vapor that cools surrounding street air even after direct sunlight shifts.',
            prompt: 'Which choice completes the text with the most logical transition?',
            options: ['A. Nevertheless', 'B. Instead', 'C. Moreover', 'D. Regardless'],
            answer: 'C. Moreover',
            explanation: 'The second sentence adds a complementary cooling mechanism (transpiration), requiring an additive transition ("Moreover").'
          },
          {
            id: 'sr1-5',
            num: 5,
            domain: 'Expression of Ideas · Rhetorical Synthesis',
            questionType: 'mc',
            stimulusLabel: 'RESEARCH NOTES · TIDAL TURBINES',
            stimulusText: 'While researching marine energy, a student recorded these notes: (1) Floating tidal kites harvest energy from slow-moving ocean currents. (2) A 2024 Faroe Islands trial tested a 12-meter carbon-composite kite tethered to the seabed. (3) The kite flies in figure-eight loops underwater, moving faster than the surrounding current. (4) Engineers aim to supply steady baseload power to remote island grids.',
            prompt: 'The student wants to emphasize how the kite’s motion improves energy capture. Which choice most effectively uses relevant information from the notes?',
            options: [
              'A. Tethered to the seabed in the Faroe Islands, a 12-meter carbon-composite kite was tested in 2024.',
              'B. By flying underwater in figure-eight loops, the tidal kite moves faster than the ocean current itself, enabling it to harvest energy from slow-moving water.',
              'C. Engineers hope floating tidal kites will eventually supply steady baseload electricity to remote island grids.',
              'D. The 2024 Faroe Islands trial relied on a carbon-composite frame measuring 12 meters across.'
            ],
            answer: 'B. By flying underwater in figure-eight loops, the tidal kite moves faster than the ocean current itself, enabling it to harvest energy from slow-moving water.',
            explanation: 'Choice B directly connects the figure-eight flight motion (speed exceeding the current) to capturing energy from slow currents.'
          }
        ]
      },
      {
        id: 'sat-rw-m2',
        shortLabel: 'Module 2 · R&W (1–5)',
        title: 'Module 2 · Rhetoric, Punctuation & Evidence Synthesis',
        instructions: 'Higher-difficulty Digital SAT Module 2 items. Review flagged questions using the Question Navigator at the bottom.',
        template: 'sat-module',
        subject: 'rw',
        moduleNumber: 2,
        items: [
          {
            id: 'sr2-1',
            num: 1,
            domain: 'Craft & Structure · Text Structure',
            questionType: 'mc',
            stimulusLabel: 'ECONOMIC HISTORY',
            stimulusText: 'For decades, economic historians attributed the rapid nineteenth-century decline in transatlantic freight rates solely to steamship hulls replacing wooden clippers. Yet shipping ledgers digitized by Dr. Tariq Mansour reveal that nearly half of the cost drop occurred before steam engines dominated oceanic routes—driven instead by standardized port warehousing and telegraph weather alerts that cut idle harbor wait times.',
            prompt: 'Which choice best describes the overall function of the second sentence?',
            options: [
              'A. It dismisses steam propulsion as irrelevant to global trade.',
              'B. It introduces archival evidence that complicates a longstanding technological explanation.',
              'C. It summarizes how nineteenth-century telegraphs transmitted maritime weather forecasts.',
              'D. It compares construction costs of wooden clippers and iron steamships.'
            ],
            answer: 'B. It introduces archival evidence that complicates a longstanding technological explanation.',
            explanation: 'The first sentence states the traditional single-cause view (steamships), while the second presents digitized shipping ledgers showing non-steam factors drove nearly half the decline.'
          },
          {
            id: 'sr2-2',
            num: 2,
            domain: 'Information & Ideas · Quantitative Evidence',
            questionType: 'mc',
            stimulusLabel: 'POLYMERS LAB REPORT',
            stimulusText: 'Biochemists compared tensile strength (in MPa) across three biodegradable packaging films after 60 days of coastal humidity exposure. Film X retained 82% of its initial 54 MPa strength; Film Y dropped from 60 MPa to 24 MPa; and Film Z, reinforced with chitin nanofibers, maintained 48 MPa out of an original 50 MPa.',
            prompt: 'Which claim is best supported by the data in the text?',
            options: [
              'A. Film Y possessed the lowest initial tensile strength before humidity exposure.',
              'B. Film X lost more absolute strength in MPa than Film Y over the 60-day trial.',
              'C. Film Z demonstrated the highest proportional strength retention after 60 days.',
              'D. All three biodegradable films fell below 40 MPa after two months.'
            ],
            answer: 'C. Film Z demonstrated the highest proportional strength retention after 60 days.',
            explanation: 'Film Z retained 48/50 = 96% of its initial strength, outperforming Film X (82%) and Film Y (24/60 = 40%).'
          },
          {
            id: 'sr2-3',
            num: 3,
            domain: 'Standard English Conventions · Boundaries',
            questionType: 'mc',
            stimulusLabel: 'CONSERVATION ARCHAEOLOGY',
            stimulusText: 'Infrared spectroscopy allows conservators to identify faded Maya murals without extracting paint ______ the technique maps pigment chemistry across plaster walls in minutes.',
            prompt: 'Which choice completes the text so that it conforms to the conventions of Standard English?',
            options: [
              'A. samples, moreover,',
              'B. samples; moreover,',
              'C. samples moreover',
              'D. samples, additionally'
            ],
            answer: 'B. samples; moreover,',
            explanation: 'Two independent clauses joined by a conjunctive adverb ("moreover") require a semicolon before the adverb and a comma after it.'
          },
          {
            id: 'sr2-4',
            num: 4,
            domain: 'Information & Ideas · Inferences',
            questionType: 'mc',
            stimulusLabel: 'ORNITHOLOGY STUDY',
            stimulusText: 'Migratory godwits rely on tidal mudflats along the Yellow Sea to double their body mass before flying nonstop across the Pacific. Acoustic surveys recorded steep drops in shorebird density at diked estuaries where seawalls buried clam beds, whereas nearby restored wetlands with gently sloped saltmarshes saw mud-snail biomass rebound within two seasons and godwit stopover counts stabilize.',
            prompt: 'Which conclusion can most reasonably be drawn from the surveys?',
            options: [
              'A. Godwits will stop migrating across the Pacific if mud-snails disappear.',
              'B. Engineering gently sloped saltmarshes can help preserve vital refueling prey for migratory godwits.',
              'C. Seawalls increase clam bed density faster than natural tidal mudflats.',
              'D. Shorebirds prefer noisy urban estuaries over quiet restored wetlands.'
            ],
            answer: 'B. Engineering gently sloped saltmarshes can help preserve vital refueling prey for migratory godwits.',
            explanation: 'Restored wetlands with gently sloped saltmarshes revived mud-snail prey and stabilized godwit stopover counts.'
          },
          {
            id: 'sr2-5',
            num: 5,
            domain: 'Craft & Structure · Words in Context',
            questionType: 'mc',
            stimulusLabel: 'LITERARY CRITICISM',
            stimulusText: 'Unlike her earlier novels, which relied on sprawling multi-generational plots and ornate metaphors, Sato’s latest novella adopts a remarkably ______ style, distilling decades of estrangement into three spare conversations.',
            prompt: 'Which choice completes the text with the most logical and precise word?',
            options: ['A. verbose', 'B. austere', 'C. capricious', 'D. derivative'],
            answer: 'B. austere',
            explanation: 'Contrasted with "sprawling... ornate," "spare conversations" points directly to "austere" (severely simple and unadorned).'
          }
        ]
      }
    ]
  },
  {
    id: 'sat25-math1',
    examId: 'sat',
    sectionKey: 'math',
    source: 'Digital SAT · Math',
    title: 'SAT Math: Modules 1 & 2 (Per-Question Bluebook Runner)',
    subtitle: 'Digital SAT Math (200–800 scale · Reference Sheet Included) · 2 Modules · 10 Questions',
    durationSec: 1500,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'sat-m-m1',
        shortLabel: 'Module 1 · Math (1–5)',
        title: 'Module 1 · Algebra, Linear Systems & Quadratics',
        instructions: 'Use the (Reference Sheet) button in the module bar anytime for geometry formulas. Both multiple-choice and Student-Produced Response (grid-in) items appear below.',
        template: 'sat-module',
        subject: 'math',
        moduleNumber: 1,
        items: [
          {
            id: 'sm1-1',
            num: 1,
            domain: 'Algebra · Linear Systems',
            questionType: 'mc',
            stimulusLabel: 'BUDGET CONSTRAINTS',
            stimulusText: 'A robotics team budgets $420 for microcontrollers ($24 each) and sensors ($12 each). They order exactly 25 components in total. Let m represent the number of microcontrollers and s represent the number of sensors, so m + s = 25 and 24m + 12s = 420.',
            prompt: 'How many microcontrollers (m) did the robotics team purchase?',
            options: ['A. 8', 'B. 10', 'C. 15', 'D. 18'],
            answer: 'B. 10',
            explanation: 'Substitute s = 25 − m into 24m + 12(25 − m) = 420 → 12m + 300 = 420 → m = 10.'
          },
          {
            id: 'sm1-2',
            num: 2,
            domain: 'Algebra · Linear Systems',
            questionType: 'spr',
            stimulusLabel: 'BUDGET CONSTRAINTS',
            stimulusText: 'A robotics team orders m microcontrollers ($24 each) and s sensors ($12 each), spending $420 on 25 total components: m + s = 25 and 24m + 12s = 420.',
            prompt: 'How many sensors (s) did the team buy?',
            answer: '15',
            explanation: 'Since m = 10 and m + s = 25, s = 15 sensors.'
          },
          {
            id: 'sm1-3',
            num: 3,
            domain: 'Advanced Math · Quadratics',
            questionType: 'spr',
            stimulusLabel: 'VERTEX FORM PARABOLA',
            stimulusText: 'In the xy-plane, the parabola given by y = a(x − 3)² + 5 passes through the point (5, 17), where a is a nonzero constant.',
            prompt: 'What is the value of a?',
            answer: '3',
            explanation: 'Plug in (5, 17): 17 = a(5 − 3)² + 5 → 12 = 4a → a = 3.'
          },
          {
            id: 'sm1-4',
            num: 4,
            domain: 'Problem Solving & Data Analysis',
            questionType: 'spr',
            stimulusLabel: 'CONSTANT RATE',
            stimulusText: 'A student completes 18 practice problems in 24 minutes at a constant pace and continues working at the exact same rate throughout a 27-question module.',
            prompt: 'How many minutes will it take the student to finish all 27 questions?',
            answer: '36',
            explanation: 'Pace = 24 / 18 = 4/3 minutes per problem. 27 × (4/3) = 36 minutes.'
          },
          {
            id: 'sm1-5',
            num: 5,
            domain: 'Algebra · Linear Functions',
            questionType: 'spr',
            stimulusLabel: 'SOLAR MICROGRID MODEL',
            stimulusText: 'A solar microgrid stores energy modeled by the linear function E(t) = 140 + 35t kilowatt-hours after t hours of peak sunlight.',
            prompt: 'How many hours t of peak sunlight are required for stored energy to reach 490 kWh?',
            answer: '10',
            explanation: '140 + 35t = 490 → 35t = 350 → t = 10 hours.'
          }
        ]
      },
      {
        id: 'sat-m-m2',
        shortLabel: 'Module 2 · Math (1–5)',
        title: 'Module 2 · Geometry, Trigonometry & Advanced Functions',
        instructions: 'Includes diagram-based Geometry/Trig items and fraction-equivalent Student-Produced Response items. Open (Reference Sheet) anytime.',
        template: 'sat-module',
        subject: 'math',
        moduleNumber: 2,
        items: [
          {
            id: 'sm2-1',
            num: 1,
            domain: 'Geometry & Trigonometry',
            questionType: 'mc',
            stimulusLabel: 'RIGHT TRIANGLE DIAGRAM (NOT DRAWN TO SCALE)',
            stimulusText: 'In right triangle ABC shown below, angle B = 90°, angle A = 30°, and hypotenuse AC has length 18 units.',
            diagramSvg: '<svg viewBox="0 0 240 130" width="240" height="130" role="img" aria-label="Right triangle ABC with angle A 30 degrees and hypotenuse 18"><polygon points="28,104 202,104 202,26" fill="#FAF8F5" stroke="#0A0A0A" stroke-width="2"/><rect x="190" y="92" width="12" height="12" fill="none" stroke="#0A0A0A" stroke-width="1.6"/><text x="14" y="114" font-size="12" font-weight="700" fill="#0A0A0A">A</text><text x="206" y="114" font-size="12" font-weight="700" fill="#0A0A0A">B</text><text x="206" y="24" font-size="12" font-weight="700" fill="#0A0A0A">C</text><text x="54" y="98" font-size="11" font-weight="700" fill="#2370E8">30°</text><text x="98" y="56" font-size="12" font-weight="700" fill="#0A0A0A">18</text></svg>',
            prompt: 'What is the length of side BC?',
            options: ['A. 6', 'B. 9', 'C. 9√2', 'D. 9√3'],
            answer: 'B. 9',
            explanation: 'In a 30°–60°–90° right triangle (see Reference Sheet), the side opposite 30° (BC) is half the hypotenuse AC: 18 / 2 = 9.'
          },
          {
            id: 'sm2-2',
            num: 2,
            domain: 'Geometry & Trigonometry',
            questionType: 'mc',
            stimulusLabel: 'CIRCLE SECTOR GEOMETRY',
            stimulusText: 'Circle O has radius r = 6. Points P and Q lie on the circle such that central angle POQ measures 60°.',
            diagramSvg: '<svg viewBox="0 0 180 140" width="180" height="140" role="img" aria-label="Circle O with radius 6 and 60 degree central angle POQ"><circle cx="90" cy="72" r="52" fill="#FAF8F5" stroke="#0A0A0A" stroke-width="2"/><path d="M90,72 L142,72 A52,52 0 0,0 116,27 Z" fill="#E6FF00" fill-opacity="0.55" stroke="#0A0A0A" stroke-width="2"/><circle cx="90" cy="72" r="3" fill="#0A0A0A"/><text x="76" y="76" font-size="11" font-weight="700" fill="#0A0A0A">O</text><text x="146" y="76" font-size="11" font-weight="700" fill="#0A0A0A">P</text><text x="118" y="22" font-size="11" font-weight="700" fill="#0A0A0A">Q</text><text x="112" y="85" font-size="10" font-weight="700" fill="#0A0A0A">6</text><text x="102" y="64" font-size="10" font-weight="700" fill="#2370E8">60°</text></svg>',
            prompt: 'What is the area of shaded sector POQ?',
            options: ['A. 3π', 'B. 6π', 'C. 12π', 'D. 36π'],
            answer: 'B. 6π',
            explanation: 'Full circle area = πr² = 36π. Sector fraction = 60° / 360° = 1/6, so sector area = (1/6)(36π) = 6π.'
          },
          {
            id: 'sm2-3',
            num: 3,
            domain: 'Algebra · Perpendicular Lines',
            questionType: 'spr',
            stimulusLabel: 'COORDINATE GEOMETRY',
            stimulusText: 'Line k in the xy-plane has equation 4x + 3y = 18. Line m is perpendicular to line k and passes through the origin (0, 0).',
            prompt: 'What is the slope of line m? (Enter a fraction or decimal.)',
            answer: '3/4',
            acceptedAnswers: ['0.75', '.75'],
            explanation: 'Rewrite line k as y = −(4/3)x + 6, so slope = −4/3. The negative reciprocal perpendicular slope is 3/4 (or 0.75).'
          },
          {
            id: 'sm2-4',
            num: 4,
            domain: 'Advanced Math · Exponential Models',
            questionType: 'mc',
            stimulusLabel: 'MICROBIAL GROWTH MODEL',
            stimulusText: 'A laboratory colony starts with 400 cells and triples every 5 hours. Which function models the number of cells N(t) after t hours?',
            prompt: 'Select the equation that models N(t):',
            options: [
              'A. N(t) = 400(3)^(5t)',
              'B. N(t) = 400(3)^(t/5)',
              'C. N(t) = 400(5)^(t/3)',
              'D. N(t) = 1200(3)^t'
            ],
            answer: 'B. N(t) = 400(3)^(t/5)',
            explanation: 'At t = 5, exponent t/5 = 1 so N(5) = 400(3)^1 = 1200, matching a tripling period of 5 hours.'
          },
          {
            id: 'sm2-5',
            num: 5,
            domain: 'Advanced Math · Quadratics Discriminant',
            questionType: 'spr',
            stimulusLabel: 'EXACTLY ONE SOLUTION',
            stimulusText: 'The quadratic equation x² − 14x + c = 0 has exactly one distinct real solution, where c is a constant.',
            prompt: 'What is the value of c?',
            answer: '49',
            explanation: 'For one real solution, the discriminant b² − 4ac = (−14)² − 4(1)(c) = 0 → 196 = 4c → c = 49.'
          }
        ]
      }
    ]
  },
  {
    id: 'nec25-r1',
    examId: 'nec',
    sectionKey: 'lexico',
    source: 'NEC (HSGQG) · II. Lexico-Grammar (20 points)',
    title: 'C1–C2 Lexico-Grammar MCQ & Sentence Word Formation',
    subtitle: 'NEC Part B (2.0 / 20.0 pts) · Part 1 Standalone MCQ (8) & Part 2 Sentence Word Formation (6)',
    durationSec: 1200,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'nec-lg-p1',
        shortLabel: 'Part 1 · MCQ (26–33)',
        title: 'Part 1. Choose the correct answer A, B, C, or D to each of the following questions.',
        instructions: 'Select one option for each sentence. No passage is required—use full sheet width and strike out distractors with ✕.',
        pointsLabel: '8 items',
        template: 'mcq-sheet',
        items: [
          {
            id: 'nlg1',
            num: 26,
            tag: 'Idiom',
            stem: 'After three failed prototypes, the engineering lead refused to throw in the ________ and redesigned the actuator overnight.',
            options: ['A. sponge', 'B. towel', 'C. cloth', 'D. blanket'],
            answer: 'B. towel',
            explanation: '"Throw in the towel" is the standard C1–C2 idiom meaning to admit defeat or give up.'
          },
          {
            id: 'nlg2',
            num: 27,
            tag: 'Inversion',
            stem: 'Not until the archival letters were cross-referenced against port ledgers ________ that the expedition had been financed clandestinely.',
            options: [
              'A. historians realized',
              'B. had historians realize',
              'C. did historians realize',
              'D. were historians realizing'
            ],
            answer: 'C. did historians realize',
            explanation: 'Fronted "Not until + subordinate clause" triggers auxiliary inversion in the main clause ("did historians realize").'
          },
          {
            id: 'nlg3',
            num: 28,
            tag: 'Collocation',
            stem: 'The minister’s off-the-cuff remark at the summit poured oil on ________ waters rather than soothing regional tensions.',
            options: ['A. troubled', 'B. stirred', 'C. turbulent', 'D. restless'],
            answer: 'A. troubled',
            explanation: 'Fixed idiom: "pour oil on troubled waters" (try to calm a difficult or tense situation).'
          },
          {
            id: 'nlg4',
            num: 29,
            tag: 'Phrasal Verb',
            stem: 'Several witnesses initially offered bold testimony, but they quickly ________ when forensic timestamps contradicted their timeline.',
            options: ['A. backed down', 'B. bore out', 'C. fell through', 'D. set aside'],
            answer: 'A. backed down',
            explanation: '"Back down" means to withdraw a claim or retreat from a previously held position.'
          },
          {
            id: 'nlg5',
            num: 30,
            tag: 'Syntax',
            stem: '________, the manuscript would have remained unread in the monastery vault for another century.',
            options: [
              'A. Had it not been for her persistence',
              'B. Were it not for her persistence',
              'C. Should it not be for her persistence',
              'D. If it has not been for her persistence'
            ],
            answer: 'A. Had it not been for her persistence',
            explanation: 'Third-conditional inverted counterfactual ("would have remained") requires "Had it not been for..."'
          },
          {
            id: 'nlg6',
            num: 31,
            tag: 'Vocabulary',
            stem: 'Because the committee’s report contained only ________ references to cost overruns, reporters pressed the chair for concrete figures.',
            options: ['A. oblique', 'B. obtuse', 'C. obdurate', 'D. obsolete'],
            answer: 'A. oblique',
            explanation: '"Oblique references" means indirect or veiled allusions rather than explicit statements.'
          },
          {
            id: 'nlg7',
            num: 32,
            tag: 'Idiom',
            stem: 'With both negotiators refusing to budge on tariff quotas, the trade talks have reached a complete ________.',
            options: ['A. impasse', 'B. recess', 'C. hiatus', 'D. moratorium'],
            answer: 'A. impasse',
            explanation: '"Reach an impasse" means a deadlock where no progress is possible.'
          },
          {
            id: 'nlg8',
            num: 33,
            tag: 'Preposition',
            stem: 'The revised zoning charter is wholly incompatible ________ the preservation goals drafted by the heritage council.',
            options: ['A. to', 'B. from', 'C. with', 'D. against'],
            answer: 'C. with',
            explanation: 'Standard adjective–preposition collocation: "incompatible with."'
          }
        ]
      },
      {
        id: 'nec-lg-p2',
        shortLabel: 'Part 2 · Word Form (34–39)',
        title: 'Part 2. Write the correct form of each bracketed word in each sentence.',
        instructions: 'Type the transformed word directly inside each sentence blank. Spelling variants (UK/US) are accepted.',
        pointsLabel: '6 items',
        template: 'word-form-sentences',
        items: [
          {
            id: 'nwf1',
            num: 34,
            sentence: 'Modern urban policy demands not merely short-term fiscal fixes, but {{blank}} planning that anticipates demographic shifts decades ahead.',
            rootWord: 'VISION',
            answer: 'visionary',
            explanation: 'Adjective modifying "planning" in contrast to "short-term": "visionary" (forward-looking).'
          },
          {
            id: 'nwf2',
            num: 35,
            sentence: 'When municipalities act with reckless {{blank}}, transit corridors saturate almost as soon as they open.',
            rootWord: 'SIGHT',
            answer: 'shortsightedness',
            acceptedAnswers: ['short-sightedness'],
            explanation: 'Abstract noun describing lack of foresight: "shortsightedness" (or "short-sightedness").'
          },
          {
            id: 'nwf3',
            num: 36,
            sentence: 'Years of bitter litigation left the two co-founders completely {{blank}}, communicating solely through corporate counsel.',
            rootWord: 'STRANGE',
            answer: 'estranged',
            explanation: 'Past-participle adjective meaning alienated or no longer on friendly terms: "estranged."'
          },
          {
            id: 'nwf4',
            num: 37,
            sentence: 'Had the committee reviewed the acoustic audit earlier, the reverberation flaw would never have {{blank}} into a multi-million-dollar delay.',
            rootWord: 'MATERIAL',
            answer: 'materialized',
            acceptedAnswers: ['materialised'],
            explanation: 'Past participle after "would never have": "materialized" (developed into an actual event/problem).'
          },
          {
            id: 'nwf5',
            num: 38,
            sentence: 'Her {{blank}} composure during the three-hour parliamentary grilling won grudging admiration even from opposition benches.',
            rootWord: 'FALTER',
            answer: 'unfaltering',
            explanation: 'Negative participial adjective meaning steady and resolute: "unfaltering."'
          },
          {
            id: 'nwf6',
            num: 39,
            sentence: 'The observatory’s automated cameras recorded {{blank}} migrations of songbirds crossing the strait at altitudes above 1,200 metres.',
            rootWord: 'NIGHT',
            answer: 'nocturnal',
            explanation: 'Adjective relating to nighttime activity (Latinate derivative of NIGHT): "nocturnal."'
          }
        ]
      }
    ]
  },
  {
    id: 'hsg25-r1',
    examId: 'hsg',
    sectionKey: 'lexico',
    source: 'HSG Tiếng Anh (Tỉnh / TP) · Part II Lexico-Grammar (30 points)',
    title: 'HSG MCQ, Passage Word Formation & Error Correction',
    subtitle: 'HSG Part II (4.0 / 20.0 pts) · 3 Official Provincial/THHV Sections (19 Items)',
    durationSec: 1500,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'hsg-lg-s1',
        shortLabel: 'Sec 1 · MCQ (1–8)',
        title: 'Section 1. Choose the best option A, B, C, or D to complete each sentence.',
        instructions: 'Standalone grammar, phrasal verbs, and collocations—answer directly across the full sheet.',
        pointsLabel: '8 items',
        template: 'mcq-sheet',
        items: [
          {
            id: 'hsgq1',
            num: 1,
            tag: 'Subjunctive',
            stem: 'The provincial board insisted that every laboratory instrument ________ recalibrated before the finals.',
            options: ['A. is', 'B. be', 'C. was', 'D. has been'],
            answer: 'B. be',
            explanation: 'After "insisted that," the formal mandative subjunctive takes the bare infinitive "be."'
          },
          {
            id: 'hsgq2',
            num: 2,
            tag: 'Phrasal Verb',
            stem: 'Because the guest adjudicator fell ill, the moderators had to ________ the closing debate until Friday.',
            options: ['A. put off', 'B. call on', 'C. carry out', 'D. turn in'],
            answer: 'A. put off',
            explanation: '"Put off" means to postpone to a later time.'
          },
          {
            id: 'hsgq3',
            num: 3,
            tag: 'Idiom',
            stem: 'Although the startup’s quarterly figures look impressive on paper, a closer audit may reveal skeletons in the ________.',
            options: ['A. drawer', 'B. cupboard', 'C. attic', 'D. cellar'],
            answer: 'B. cupboard',
            explanation: 'Standard British/HSG idiom: "skeletons in the cupboard" (hidden embarrassing secrets).'
          },
          {
            id: 'hsgq4',
            num: 4,
            tag: 'Participle',
            stem: '________ by months of coastal drought, the reservoir dropped to its lowest level since 1984.',
            options: ['A. Depleting', 'B. Having depleted', 'C. Depleted', 'D. To deplete'],
            answer: 'C. Depleted',
            explanation: 'Passive past participle clause ("Depleted by...") matches the subject "the reservoir."'
          },
          {
            id: 'hsgq5',
            num: 5,
            tag: 'Collocation',
            stem: 'The botanical expedition returned with a ________ of rare orchid specimens previously unrecorded in the highlands.',
            options: ['A. plethora', 'B. paucity', 'C. trickle', 'D. sliver'],
            answer: 'A. plethora',
            explanation: '"A plethora of" means a large or excessive amount; fits "rare orchid specimens."'
          },
          {
            id: 'hsgq6',
            num: 6,
            tag: 'Phrasal Verb',
            stem: 'We tried to dissuade him from investing his entire stipend in a volatile token, but he refused to ________ reason.',
            options: ['A. listen to', 'B. abide by', 'C. give in', 'D. come across'],
            answer: 'A. listen to',
            explanation: 'Fixed collocation: "listen to reason" (be persuaded by sensible arguments).'
          },
          {
            id: 'hsgq7',
            num: 7,
            tag: 'Grammar',
            stem: 'Scarcely had the curtain risen on the opening act ________ a power surge plunged the theatre into darkness.',
            options: ['A. than', 'B. when', 'C. while', 'D. that'],
            answer: 'B. when',
            explanation: 'Correlative inversion pair: "Scarcely / Hardly ... when ..." (whereas "No sooner ... than ...").'
          },
          {
            id: 'hsgq8',
            num: 8,
            tag: 'Vocabulary',
            stem: 'The historian’s biography offers a ________ account of the treaty, neither glorifying nor unfairly condemning its signatories.',
            options: ['A. balanced', 'B. partisan', 'C. cursory', 'D. derivative'],
            answer: 'A. balanced',
            explanation: '"Neither glorifying nor unfairly condemning" defines an impartial, "balanced" account.'
          }
        ]
      },
      {
        id: 'hsg-lg-s2',
        shortLabel: 'Sec 2 · Passage Word Form (9–14)',
        title: 'Section 2. Read the text and use the word given in capitals on the right to form a word that fits each numbered gap.',
        instructions: 'Authentic HSG 2-column passage format. Click any root word in the right rail to jump to its inline blank.',
        pointsLabel: '6 items',
        template: 'word-form-passage',
        passageTitle: 'Rethinking Accessibility in Historic Cities',
        passageParagraphs: [
          'For decades, heritage planners treated wheelchair ramps and mechanical lifts as awkward afterthoughts bolted onto stone staircases. Today, a new generation of civic architects demonstrates {{hwf1}} dedication to universal design—crafting sloped courtyards and recessed lifts that feel {{hwf2}} from the original masonry.',
          'The committee recently commended one rural preservation guild whose volunteers showed {{hwf3}} generosity across three consecutive winters, retrofitting twelve hillside community halls. Before their intervention, upper-floor reading rooms remained practically {{hwf4}} to elderly residents.',
          'Critics initially warned that custom stonework would prove {{hwf5}} expensive for small townships. Yet modular limestone blocks cut labour hours in half, proving that inclusive public architecture need not entail the {{hwf6}} of historical character.'
        ],
        items: [
          {
            id: 'hwf1',
            num: 9,
            rootWord: 'PERSIST',
            answer: 'persistent',
            explanation: 'Adjective modifying "dedication": "persistent."'
          },
          {
            id: 'hwf2',
            num: 10,
            rootWord: 'DISTINGUISH',
            answer: 'indistinguishable',
            explanation: 'Negative adjective with "from": "indistinguishable from the original masonry."'
          },
          {
            id: 'hwf3',
            num: 11,
            rootWord: 'STINT',
            answer: 'unstinting',
            explanation: 'Classic C1–C2 HSG collocation: "unstinting generosity" (given without limit).'
          },
          {
            id: 'hwf4',
            num: 12,
            rootWord: 'ACCESS',
            answer: 'inaccessible',
            explanation: 'Negative adjective required after "Before their intervention ... to elderly residents": "inaccessible."'
          },
          {
            id: 'hwf5',
            num: 13,
            rootWord: 'PROHIBIT',
            answer: 'prohibitively',
            explanation: 'Adverb modifying adjective "expensive": "prohibitively expensive."'
          },
          {
            id: 'hwf6',
            num: 14,
            rootWord: 'ERODE',
            answer: 'erosion',
            explanation: 'Noun after "entail the ... of": "erosion."'
          }
        ]
      },
      {
        id: 'hsg-lg-s3',
        shortLabel: 'Sec 3 · Error Correction (15–19)',
        title: 'Section 3. There are FIVE mistakes in the following passage. Identify each mistake, write its line number, and supply the correction.',
        instructions: 'Read the line-numbered passage carefully. Click any line to insert its number, then enter the Mistake and Correction in the table below (any row order accepted).',
        pointsLabel: '5 mistakes · 11 lines',
        template: 'error-correction',
        passageTitle: 'Urban Pollinator Corridors',
        lines: [
          { lineNum: 1, text: 'As metropolitan skylines expand outward, native bee populations face severe habitat' },
          { lineNum: 2, text: 'fragmentation. Ecologists once assumed that manicured city parks were too noisy and' },
          { lineNum: 3, text: 'polluted to sustain diverse insect colonies, a belief that recent rooftop surveys have' },
          { lineNum: 4, text: 'thoroughly overturned. Despite of limited green space, cities that replace sterile turf' },
          { lineNum: 5, text: 'with native wildflower strips attract remarkable numbers of solitary pollinators.' },
          { lineNum: 6, text: 'A particularly promising strategy involves to link pocket gardens along tramways so' },
          { lineNum: 7, text: 'that bees can forage continuous without crossing wide stretches of bare asphalt.' },
          { lineNum: 8, text: 'Data collected from forty European municipalities indicate that nectar-rich corridors' },
          { lineNum: 9, text: 'not only boost insect diversity but also improves fruit yields in nearby allotments.' },
          { lineNum: 10, text: 'Equally vital is educating residents to refrain to use chemical pesticides during' },
          { lineNum: 11, text: 'peak bloom, as even trace residues can impair a bee’s navigation memory for weeks.' }
        ],
        keys: [
          {
            id: 'hec1',
            num: 15,
            lineNum: 4,
            mistake: 'Despite of',
            acceptedMistakes: ['of'],
            correction: 'Despite',
            acceptedCorrections: ['In spite of'],
            explanation: '"Despite" is never followed by "of" (use "Despite limited green space" or "In spite of").'
          },
          {
            id: 'hec2',
            num: 16,
            lineNum: 6,
            mistake: 'to link',
            acceptedMistakes: ['involves to link'],
            correction: 'linking',
            acceptedCorrections: ['involves linking'],
            explanation: 'The verb "involve" takes a gerund (-ing): "involves linking pocket gardens."'
          },
          {
            id: 'hec3',
            num: 17,
            lineNum: 7,
            mistake: 'continuous',
            correction: 'continuously',
            explanation: 'An adverb ("continuously") is required to modify the verb "forage."'
          },
          {
            id: 'hec4',
            num: 18,
            lineNum: 9,
            mistake: 'improves',
            correction: 'improve',
            explanation: 'Parallel agreement with plural subject "nectar-rich corridors ... not only boost ... but also improve."'
          },
          {
            id: 'hec5',
            num: 19,
            lineNum: 10,
            mistake: 'to use',
            acceptedMistakes: ['refrain to use'],
            correction: 'from using',
            acceptedCorrections: ['refrain from using'],
            explanation: 'Fixed verb–preposition pattern: "refrain from + V-ing" ("refrain from using").'
          }
        ]
      }
    ]
  },
  {
    id: 'hsg25-rc1',
    examId: 'hsg',
    sectionKey: 'reading',
    source: 'HSG Tiếng Anh (Tỉnh / TP) · Part III Reading (60 points)',
    title: 'Guided Cloze, Open Cloze, Headings & Multiple Matching',
    subtitle: 'HSG Part III (5.0 / 20.0 pts) · 4 Authentic HSG Reading Sections (22 Items)',
    durationSec: 2100,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'hsg-rc-s1',
        shortLabel: 'Sec 1 · Guided Cloze (1–6)',
        title: 'Section 1. Read the passage and choose A, B, C, or D to fill each numbered blank.',
        instructions: 'Click any blank inside the passage to jump to its choices, or select A/B/C/D below to preview your word live inside the text.',
        pointsLabel: '6 items',
        template: 'inline-cloze',
        clozeMode: 'guided',
        passageTitle: 'Mangrove Carbon Sinks & Coastal Resilience',
        passageParagraphs: [
          'Coastal mangrove forests {{hgc1}} less than one percent of tropical forest area globally, yet their waterlogged peat soils sequester up to four times as much carbon per hectare as inland rainforests. Because oxygen-poor mud slows microbial {{hgc2}}, fallen roots remain locked underground for centuries unless dredged or drained for aquaculture.',
          'Across the Mekong Delta, community-led restoration is gradually replacing rigid concrete seawalls with multi-row mangrove belts. Hydrological surveys show that a 100-metre fringe of mature Rhizophora trees {{hgc3}} storm-surge wave energy by nearly two-thirds, {{hgc4}} safeguarding adjacent rice paddies from saltwater intrusion.',
          'Beyond coastal defence, tangled submerged roots serve as sheltered nurseries for juvenile shrimp and crabs, directly {{hgc5}} household incomes for small-scale fishers. Planners emphasize, however, that replanting succeeds only when local tidal channels are restored first rather than forcing seedlings into {{hgc6}} mudflats.'
        ],
        items: [
          {
            id: 'hgc1',
            num: 1,
            options: ['A. occupy', 'B. reside', 'C. inhabit', 'D. settle'],
            answer: 'A. occupy',
            explanation: '"Occupy less than one percent of... area" is the precise geographical collocation.'
          },
          {
            id: 'hgc2',
            num: 2,
            options: ['A. erosion', 'B. decay', 'C. collapse', 'D. withdrawal'],
            answer: 'B. decay',
            explanation: '"Microbial decay" refers to biological decomposition of organic matter.'
          },
          {
            id: 'hgc3',
            num: 3,
            options: ['A. dampens', 'B. shrinks', 'C. narrows', 'D. flattens'],
            answer: 'A. dampens',
            explanation: '"Dampen wave energy" is the standard hydrological/physics collocation for reducing wave intensity.'
          },
          {
            id: 'hgc4',
            num: 4,
            options: ['A. whereby', 'B. thereby', 'C. wherein', 'D. thereof'],
            answer: 'B. thereby',
            explanation: '"Thereby + -ing" introduces the direct consequence of the preceding action.'
          },
          {
            id: 'hgc5',
            num: 5,
            options: ['A. bolstering', 'B. inflating', 'C. mounting', 'D. escalating'],
            answer: 'A. bolstering',
            explanation: '"Bolstering household incomes" means strengthening or supporting them.'
          },
          {
            id: 'hgc6',
            num: 6,
            options: ['A. stagnant', 'B. dormant', 'C. motionless', 'D. idle'],
            answer: 'A. stagnant',
            explanation: '"Stagnant mudflats/water" describes waterlogged areas lacking tidal flow.'
          }
        ]
      },
      {
        id: 'hsg-rc-s2',
        shortLabel: 'Sec 2 · Open Cloze (7–11)',
        title: 'Section 2. Fill each numbered blank with ONE suitable word.',
        instructions: 'Type ONE word directly inside each blank in the passage.',
        pointsLabel: '5 items',
        template: 'inline-cloze',
        clozeMode: 'open',
        passageTitle: 'The Hidden Cost of Seawater Desalination',
        passageParagraphs: [
          'In arid coastal metropolises, reverse-osmosis desalination plants provide an indispensable lifeline whenever seasonal reservoirs run {{hoc1}}. By forcing seawater through semi-permeable membranes at immense pressure, modern facilities deliver potable water regardless {{hoc2}} rainfall fluctuations.',
          'Yet every litre of fresh water produced leaves {{hoc3}} roughly one and a half litres of hypersaline brine. If discharged carelessly near shallow reefs, this dense plume sinks to the seabed, depriving benthic organisms of dissolved oxygen. Engineers are now piloting zero-liquid-discharge systems {{hoc4}} recover commercial magnesium and lithium from waste brine, turning an ecological liability {{hoc5}} a revenue stream.'
        ],
        items: [
          {
            id: 'hoc1',
            num: 7,
            answer: 'dry',
            acceptedAnswers: ['low'],
            explanation: 'Standard collocation: "reservoirs run dry" (or "run low").'
          },
          {
            id: 'hoc2',
            num: 8,
            answer: 'of',
            explanation: 'Fixed prepositional phrase: "regardless of."'
          },
          {
            id: 'hoc3',
            num: 9,
            answer: 'behind',
            explanation: 'Phrasal verb: "leave behind" (leave as a residue or byproduct).'
          },
          {
            id: 'hoc4',
            num: 10,
            answer: 'that',
            acceptedAnswers: ['which'],
            explanation: 'Relative pronoun introducing the defining clause modifying "systems": "that" or "which."'
          },
          {
            id: 'hoc5',
            num: 11,
            answer: 'into',
            explanation: 'Verb pattern: "turn [something] into [something else]."'
          }
        ]
      },
      {
        id: 'hsg-rc-s3',
        shortLabel: 'Sec 3 · Headings & Notes (12–17)',
        title: 'Section 3. Choose the correct heading for Paragraphs A–D, then complete the notes using NO MORE THAN ONE WORD.',
        instructions: 'Use the List of Headings box (i–vi) to match paragraphs A–D, then answer the completion items.',
        pointsLabel: '6 items',
        template: 'reading-split',
        passageTitle: 'Subterranean Cooling in Traditional Desert Cities',
        headingsList: [
          { numeral: 'i', text: 'Adapting ancient passive ventilation for modern apartment blocks' },
          { numeral: 'ii', text: 'Why glass curtain walls dominate contemporary desert skylines' },
          { numeral: 'iii', text: 'Harnessing wind towers and underground water channels together' },
          { numeral: 'iv', text: 'Thermal inertia in thick earthen walls across day–night cycles' },
          { numeral: 'v', text: 'Acoustic drawbacks of high-velocity rooftop turbines' },
          { numeral: 'vi', text: 'Economic limits of retrofitting heritage mud-brick quarters' }
        ],
        paragraphs: [
          {
            label: 'A',
            text: 'Centuries before mechanical compressors existed, master builders in Yazd and Kashan kept interior courtyards comfortable through fifty-degree summers by exploiting thermal mass. Thick walls of sun-dried adobe absorb daytime solar radiation slowly, delaying heat transfer until cool desert nights allow the stored warmth to radiate safely outward.'
          },
          {
            label: 'B',
            text: 'Where prevailing breezes blow reliably, tall rectangular shafts known as badgirs—windcatchers—rise above rooftops to funnel high-altitude air downward. When paired with a qanat, a subterranean aqueduct flowing beneath the basement floor, incoming warm air passes over chilled water and enters living rooms through evaporative cooling without consuming a single watt of electricity.'
          },
          {
            label: 'C',
            text: 'Preserving these historic passive districts, however, collides with steep maintenance realities. Earthen plaster must be resurfaced periodically after rare winter cloudbursts, and skilled masons versed in traditional vaulting are scarce—driving repair bills far above standard concrete patching.'
          },
          {
            label: 'D',
            text: 'Rather than abandoning passive principles, architectural labs in Abu Dhabi and Tucson now hybridize them with contemporary materials. Sensor-controlled louvres crown multi-storey residential shafts, automatically opening at dusk to flush heat from concrete floor slabs while trimming peak air-conditioning loads by nearly forty percent.'
          }
        ],
        questions: [
          {
            id: 'hrs1',
            num: 12,
            type: 'heading',
            prompt: 'Choose the best heading for Paragraph A:',
            options: ['i', 'ii', 'iii', 'iv', 'v', 'vi'],
            answer: 'iv',
            evidenceParagraph: 'A',
            explanation: 'Paragraph A explains how thick sun-dried adobe walls delay heat transfer between blazing days and cool nights (thermal inertia).'
          },
          {
            id: 'hrs2',
            num: 13,
            type: 'heading',
            prompt: 'Choose the best heading for Paragraph B:',
            options: ['i', 'ii', 'iii', 'iv', 'v', 'vi'],
            answer: 'iii',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B details pairing windcatchers (badgirs) with underground water channels (qanats).'
          },
          {
            id: 'hrs3',
            num: 14,
            type: 'heading',
            prompt: 'Choose the best heading for Paragraph C:',
            options: ['i', 'ii', 'iii', 'iv', 'v', 'vi'],
            answer: 'vi',
            evidenceParagraph: 'C',
            explanation: 'Paragraph C focuses on steep maintenance costs and scarce traditional masons in heritage mud-brick quarters.'
          },
          {
            id: 'hrs4',
            num: 15,
            type: 'heading',
            prompt: 'Choose the best heading for Paragraph D:',
            options: ['i', 'ii', 'iii', 'iv', 'v', 'vi'],
            answer: 'i',
            evidenceParagraph: 'D',
            explanation: 'Paragraph D shows how modern residential blocks hybridize passive ventilation with sensor-controlled louvres.'
          },
          {
            id: 'hrs5',
            num: 16,
            type: 'completion',
            prompt: 'Note Completion (ONE WORD): Warm air drawn down a badgir is cooled evaporatively by passing over an underground aqueduct called a ________.',
            answer: 'qanat',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B defines a "qanat" as a subterranean aqueduct flowing beneath the basement floor.'
          },
          {
            id: 'hrs6',
            num: 17,
            type: 'completion',
            prompt: 'Note Completion (ONE WORD): In modern hybrid towers, automated ________ open at dusk to flush heat from concrete slabs.',
            answer: 'louvres',
            evidenceParagraph: 'D',
            explanation: 'Paragraph D states "Sensor-controlled louvres crown multi-storey residential shafts, automatically opening at dusk."'
          }
        ]
      },
      {
        id: 'hsg-rc-s4',
        shortLabel: 'Sec 4 · Multiple Matching (18–22)',
        title: 'Section 4. Read four reviews of science-communication books (A–D). Match each statement (18–22) to the correct book.',
        instructions: 'Letters A–D may be chosen more than once.',
        pointsLabel: '5 items · A–D',
        template: 'multiple-matching',
        passageTitle: 'Four New Books on Science & Everyday Systems',
        sections: [
          {
            letter: 'A',
            title: 'The Secret Life of Bridges',
            text: 'Civil engineer Priya Nair demystifies suspension cables and expansion joints with infectious clarity. Her hand-drawn margin diagrams make torque intuitive even for humanities majors, though the final two chapters rush through modern carbon-fibre composites so abruptly that readers are left wishing for an extra fifty pages.'
          },
          {
            letter: 'B',
            title: 'Cold Chain: How Refrigeration Remade Diets',
            text: 'Combining archival shipping manifests with interviews inside Rotterdam’s automated warehouses, historian Owen Park traces how temperature control severed food from local seasons. Its dense statistical footnotes occasionally slow the narrative pace, yet no other recent volume captures the invisible logistics behind a winter supermarket.'
          },
          {
            letter: 'C',
            title: 'Microbes of the Subway',
            text: 'Biologist Elena Kovacs takes readers on midnight swabbing expeditions across four continents’ metro networks. Rather than provoking germophobia, her playful anecdotes celebrate harmless urban bacteria that stabilize indoor ecosystems. She deliberately skips molecular equations, aiming squarely at curious teenagers and commuters.'
          },
          {
            letter: 'D',
            title: 'Maps Without Borders',
            text: 'Cartographer Mateo Silva examines how satellite altimetry overturned centuries-old assumptions about river basins and shifting coastlines. While his prose can turn polemical when criticizing commercial mapping monopolies, the book’s side-by-side historical and radar plates are a visual triumph.'
          }
        ],
        statements: [
          {
            id: 'hmm1',
            num: 18,
            statement: 'avoids technical formulas in order to remain welcoming to younger or casual readers?',
            answer: 'C',
            explanation: 'Review C notes Kovacs "deliberately skips molecular equations, aiming squarely at curious teenagers and commuters."'
          },
          {
            id: 'hmm2',
            num: 19,
            statement: 'ends rather too hastily when covering the latest technological materials?',
            answer: 'A',
            explanation: 'Review A notes "the final two chapters rush through modern carbon-fibre composites so abruptly."'
          },
          {
            id: 'hmm3',
            num: 20,
            statement: 'adopts an overtly critical tone toward certain private-sector firms?',
            answer: 'D',
            explanation: 'Review D says Silva’s prose "can turn polemical when criticizing commercial mapping monopolies."'
          },
          {
            id: 'hmm4',
            num: 21,
            statement: 'sometimes loses momentum because of heavy quantitative documentation?',
            answer: 'B',
            explanation: 'Review B observes "Its dense statistical footnotes occasionally slow the narrative pace."'
          },
          {
            id: 'hmm5',
            num: 22,
            statement: 'uses author-sketched illustrations to clarify mechanical forces for non-specialists?',
            answer: 'A',
            explanation: 'Review A praises Nair’s "hand-drawn margin diagrams" that make torque intuitive for humanities majors.'
          }
        ]
      }
    ]
  },
  {
    id: 'oly25-mcq1',
    examId: 'olympic304',
    sectionKey: 'mcq',
    source: 'Olympic 30/4 Tiếng Anh HCM · Part I MCQ Lexico-Grammar',
    title: 'Olympic 30/4 C2 Idioms, Prepositions & Collocations',
    subtitle: 'Olympic 30/4 MCQ Section (20 / 100 pts) · 8 High-Precision C2 Items (Full-Width Sheet)',
    durationSec: 600,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'oly-mcq-s1',
        shortLabel: 'Part I · MCQ (1–8)',
        title: 'Choose the word or phrase that best completes each sentence.',
        instructions: 'Full-width Olympic 30/4 MCQ sheet—click ✕ to eliminate distractors.',
        pointsLabel: '8 items',
        template: 'mcq-sheet',
        items: [
          {
            id: 'olyq1',
            num: 1,
            tag: 'Idiom',
            stem: 'The newly appointed dean wasted no time in getting ________ to brass tacks during the budget hearing.',
            options: ['A. up', 'B. down', 'C. over', 'D. through'],
            answer: 'B. down',
            explanation: '"Get down to brass tacks" means to focus on the most essential practical facts.'
          },
          {
            id: 'olyq2',
            num: 2,
            tag: 'Collocation',
            stem: 'Her archival discovery cast serious ________ on the longstanding chronology of the dynasty.',
            options: ['A. doubt', 'B. hesitation', 'C. query', 'D. mistrust'],
            answer: 'A. doubt',
            explanation: 'Standard C2 collocation: "cast doubt on something."'
          },
          {
            id: 'olyq3',
            num: 3,
            tag: 'Vocabulary',
            stem: 'No matter how vehemently the defence objected, the judge remained ________ to emotional appeals.',
            options: ['A. impervious', 'B. impenetrable', 'C. intangible', 'D. implausible'],
            answer: 'A. impervious',
            explanation: '"Impervious to" means unable to be affected or swayed by.'
          },
          {
            id: 'olyq4',
            num: 4,
            tag: 'Idiom',
            stem: 'Only by the skin of his ________ did the cyclist avoid colliding with the barrier on the wet descent.',
            options: ['A. fingers', 'B. knuckles', 'C. teeth', 'D. heels'],
            answer: 'C. teeth',
            explanation: '"By the skin of one’s teeth" means by the narrowest possible margin.'
          },
          {
            id: 'olyq5',
            num: 5,
            tag: 'Phrasal Verb',
            stem: 'The committee’s ambitious reform package ________ for want of sustained municipal funding.',
            options: ['A. fell through', 'B. wore off', 'C. came round', 'D. drew up'],
            answer: 'A. fell through',
            explanation: '"Fall through" means to fail to happen or be completed.'
          },
          {
            id: 'olyq6',
            num: 6,
            tag: 'Collocation',
            stem: 'To avoid sparking panic among commuters, officials chose to ________ the severity of the signalling fault.',
            options: ['A. play down', 'B. run down', 'C. turn down', 'D. break down'],
            answer: 'A. play down',
            explanation: '"Play down" means to make something appear less important or serious than it is.'
          },
          {
            id: 'olyq7',
            num: 7,
            tag: 'Idiom',
            stem: 'Having spent a decade auditing offshore trusts, she knew all the regulatory loopholes like the back of her ________.',
            options: ['A. palm', 'B. wrist', 'C. hand', 'D. mind'],
            answer: 'C. hand',
            explanation: 'Fixed idiom: "know something like the back of one’s hand."'
          },
          {
            id: 'olyq8',
            num: 8,
            tag: 'Syntax',
            stem: 'Much ________ I admire the conductor’s tempo, I still prefer the 1963 studio recording of the symphony.',
            options: ['A. as', 'B. although', 'C. despite', 'D. however'],
            answer: 'A. as',
            explanation: 'Concessive fronting structure: "Much as + subject + verb" (= Although I admire... very much).'
          }
        ]
      }
    ]
  },
  {
    id: 'oly25-cloze1',
    examId: 'olympic304',
    sectionKey: 'cloze',
    source: 'Olympic 30/4 Tiếng Anh HCM · Part II Open Cloze & Word Form',
    title: 'Olympic 30/4 Open Cloze & Passage Word Formation',
    subtitle: 'Olympic 30/4 Part II (30 / 100 pts) · Inline Open Cloze (5) & 2-Column Word Formation (5)',
    durationSec: 900,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'oly-cl-p1',
        shortLabel: 'Part II.A · Open Cloze (1–5)',
        title: 'Part II.A. Fill each numbered blank with ONE suitable word.',
        instructions: 'Type ONE word directly into each numbered gap inside the passage.',
        pointsLabel: '5 items',
        template: 'inline-cloze',
        clozeMode: 'open',
        passageTitle: 'Acoustic Architecture & Timber Resonance',
        passageParagraphs: [
          'Concert hall acousticians rarely leave reverberation {{olyc1}} chance. Even a slight shift in timber density can alter how cello overtones carry to the upper balcony, {{olyc2}} alone the subtle balance between strings and brass.',
          'When renovating historic opera houses, engineers must tread carefully: removing gilded plasterwork in {{olyc3}} of sleek glass panels often strips a room of its warmth. Only {{olyc4}} measuring impulse responses across every tier of seating can designers guarantee that an audience hears the orchestra {{olyc5}} its full dynamic range.'
        ],
        items: [
          {
            id: 'olyc1',
            num: 1,
            answer: 'to',
            explanation: 'Fixed expression: "leave something to chance."'
          },
          {
            id: 'olyc2',
            num: 2,
            answer: 'let',
            explanation: 'Fixed negative-emphasis phrase: "let alone."'
          },
          {
            id: 'olyc3',
            num: 3,
            answer: 'favour',
            acceptedAnswers: ['favor'],
            explanation: 'Fixed prepositional phrase: "in favour of" (or US "in favor of").'
          },
          {
            id: 'olyc4',
            num: 4,
            answer: 'by',
            explanation: 'Manner preposition before gerund: "Only by measuring..."'
          },
          {
            id: 'olyc5',
            num: 5,
            answer: 'in',
            acceptedAnswers: ['at'],
            explanation: 'Standard collocation: "in its full dynamic range" (or "at").'
          }
        ]
      },
      {
        id: 'oly-cl-p2',
        shortLabel: 'Part II.B · Word Form (6–10)',
        title: 'Part II.B. Use the root word on the right to form a word that fits each numbered blank.',
        instructions: 'Type each transformed word directly inside the passage; click any root word on the right to jump to its blank.',
        pointsLabel: '5 items',
        template: 'word-form-passage',
        passageTitle: 'The Craft of Live Orchestral Spaces',
        passageParagraphs: [
          'Despite {{olyw1}} investment in digital acoustic modelling, seasoned musicians insist that an auditorium’s warmth remains partially {{olyw2}} until a live orchestra plays inside. Listeners frequently describe great halls in almost {{olyw3}} terms, noting how quiet passages seem to float effortlessly to the back row.',
          'Because air humidity shifts between winter and summer seasons, wooden wall panels undergo subtle expansion that would be {{olyw4}} to untrained ears yet immediately obvious to a solo violinist. Maintaining such precision requires {{olyw5}} climate sensors hidden behind the stage canopy.'
        ],
        items: [
          {
            id: 'olyw1',
            num: 6,
            rootWord: 'PRECEDE',
            answer: 'unprecedented',
            explanation: '"Unprecedented" means never done or known before.'
          },
          {
            id: 'olyw2',
            num: 7,
            rootWord: 'DEFINE',
            answer: 'indefinable',
            explanation: '"Indefinable" means impossible to define or describe precisely.'
          },
          {
            id: 'olyw3',
            num: 8,
            rootWord: 'MYSTERY',
            answer: 'mystical',
            acceptedAnswers: ['mysterious'],
            explanation: '"Mystical" (or "mysterious") fits "almost ... terms" describing intangible warmth.'
          },
          {
            id: 'olyw4',
            num: 9,
            rootWord: 'PERCEIVE',
            answer: 'imperceptible',
            explanation: 'Negative adjective with "to untrained ears": "imperceptible."'
          },
          {
            id: 'olyw5',
            num: 10,
            rootWord: 'OBTRUDE',
            answer: 'unobtrusive',
            explanation: 'Adjective meaning inconspicuous / hidden from sight: "unobtrusive."'
          }
        ]
      }
    ]
  },
  {
    id: 'oly25-r1',
    examId: 'olympic304',
    sectionKey: 'reading',
    source: 'Olympic 30/4 Tiếng Anh HCM · Part III Reading Comprehension',
    title: 'Paleography & Multispectral Palimpsest Recovery',
    subtitle: 'Olympic 30/4 Reading Section (30 / 100 pts) · 2 Question-Block Parts (6 C2 Items)',
    durationSec: 900,
    paragraphs: [],
    questions: [],
    sections: [
      {
        id: 'oly-r1-p1',
        shortLabel: 'Part 1 · MCQ & TFNG (1–3)',
        title: 'Part 1. Multiple Choice & True / False / Not Given (Questions 1–3)',
        instructions: 'Read Paragraphs A–B on the left and answer Questions 1–3.',
        pointsLabel: '3 items',
        template: 'reading-split',
        passageTitle: 'Paleography & Multispectral Palimpsest Recovery',
        paragraphs: [
          {
            label: 'A',
            text: 'During the Middle Ages, parchment was so costly that scribes routinely scraped older manuscripts clean and reused the animal skin—creating layered documents known as palimpsests. To the naked eye, only the newer overwriting survives; yet trace iron-gall residues from the erased text remain embedded in the collagen fibers.'
          },
          {
            label: 'B',
            text: 'Modern paleographers illuminate palimpsests with narrow-band ultraviolet and infrared LEDs, capturing dozens of spectral frames that software recombines to separate the underwriting from later ink. Using this non-invasive method, scholars recovered previously lost treatises by Archimedes without lifting a single flake of fragile parchment.'
          }
        ],
        questions: [
          {
            id: 'olyr1',
            num: 1,
            type: 'mc',
            prompt: 'Why did medieval scribes scrape and reuse parchment?',
            options: [
              'A. To conceal mathematical formulas from rivals',
              'B. Because fresh parchment was prohibitively expensive',
              'C. Because iron-gall ink faded after a few decades',
              'D. To strengthen the collagen fibers of animal skin'
            ],
            answer: 'B. Because fresh parchment was prohibitively expensive',
            evidenceParagraph: 'A',
            explanation: 'Paragraph A states parchment "was so costly that scribes routinely scraped older manuscripts clean and reused the animal skin."'
          },
          {
            id: 'olyr2',
            num: 2,
            type: 'tfng',
            prompt: 'Multispectral imaging requires physically scraping off the newer ink layer to read the underwriting.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'],
            answer: 'FALSE',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B explicitly calls it a "non-invasive method" that works "without lifting a single flake of fragile parchment."'
          },
          {
            id: 'olyr3',
            num: 3,
            type: 'mc',
            prompt: 'What chemical trace lets ultraviolet and infrared cameras detect erased writing?',
            options: [
              'A. Vegetable oil varnish on the animal skin',
              'B. Trace iron-gall residues embedded in collagen fibers',
              'C. Gold leaf applied by medieval illuminators',
              'D. Moisture trapped between parchment sheets'
            ],
            answer: 'B. Trace iron-gall residues embedded in collagen fibers',
            evidenceParagraph: 'A',
            explanation: 'Paragraph A notes "trace iron-gall residues from the erased text remain embedded in the collagen fibers."'
          }
        ]
      },
      {
        id: 'oly-r1-p2',
        shortLabel: 'Part 2 · Completion (4–6)',
        title: 'Part 2. Vocabulary & Summary Completion (Questions 4–6)',
        instructions: 'Complete each note using ONE WORD ONLY from the passage on the left.',
        pointsLabel: '3 items',
        template: 'reading-split',
        passageTitle: 'Paleography & Multispectral Palimpsest Recovery',
        paragraphs: [
          {
            label: 'A',
            text: 'During the Middle Ages, parchment was so costly that scribes routinely scraped older manuscripts clean and reused the animal skin—creating layered documents known as palimpsests. To the naked eye, only the newer overwriting survives; yet trace iron-gall residues from the erased text remain embedded in the collagen fibers.'
          },
          {
            label: 'B',
            text: 'Modern paleographers illuminate palimpsests with narrow-band ultraviolet and infrared LEDs, capturing dozens of spectral frames that software recombines to separate the underwriting from later ink. Using this non-invasive method, scholars recovered previously lost treatises by Archimedes without lifting a single flake of fragile parchment.'
          }
        ],
        questions: [
          {
            id: 'olyr4',
            num: 4,
            type: 'completion',
            prompt: '[ONE WORD] Layered reused manuscripts are known as ________.',
            answer: 'palimpsests',
            evidenceParagraph: 'A',
            explanation: 'Paragraph A defines them as "palimpsests."'
          },
          {
            id: 'olyr5',
            num: 5,
            type: 'completion',
            prompt: '[ONE WORD] Name the ancient thinker whose lost treatises were recovered via this imaging method:',
            answer: 'Archimedes',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B highlights recovered treatises by "Archimedes."'
          },
          {
            id: 'olyr6',
            num: 6,
            type: 'completion',
            prompt: '[ONE WORD] Computer ________ recombines dozens of spectral frames to isolate the hidden underwriting.',
            answer: 'software',
            evidenceParagraph: 'B',
            explanation: 'Paragraph B explains "software recombines" the spectral frames to separate the underwriting from later ink.'
          }
        ]
      }
    ]
  }
];

export const LISTENING_TESTS: ListeningTest[] = [
  {
    id: 'mock-l1',
    examId: 'ielts',
    sectionKey: 'listening',
    isMock: true,
    source: '[MOCK EXAM 01] IELTS Listening Parts 2 & 3',
    partLabel: 'Mock Dialogue · 2 Separated Parts (8 Questions)',
    title: 'Science Museum Renovation & Audio Guide Briefing',
    instructions: 'Switch between Part 1 and Part 2 tabs or select All Parts. Answer with ONE WORD AND/OR A NUMBER, or choose A–C.',
    durationSec: 480,
    sections: [
      {
        id: 'mock-l1-p1',
        shortLabel: 'Part 1 · Gallery Schedule (1–5)',
        title: 'Part 1 · Volunteer Briefing & Astronomy Hall Logistics',
        instructions: 'Answer Questions 1–5 while listening to the curator and volunteer.',
        cues: [
          {
            speaker: 'Curator',
            voiceRole: 'host',
            text: 'Welcome everyone to the volunteer briefing for our renovated Science Pavilion. Before we hand out badges, let us confirm the updated gallery schedule.'
          },
          {
            speaker: 'Volunteer',
            voiceRole: 'guest',
            text: 'Thanks! Does the main Astronomy Hall reopen this Tuesday as printed on the old brochure?'
          },
          {
            speaker: 'Curator',
            voiceRole: 'host',
            text: 'Good catch—Tuesday was our original target, but the planetarium dome calibration runs one extra day, so the doors open to the public on Wednesday.',
            highlightPhrase: 'Wednesday'
          },
          {
            speaker: 'Volunteer',
            voiceRole: 'guest',
            text: 'Got it, Wednesday. And where should school groups store their backpacks while touring the robotics wing?'
          },
          {
            speaker: 'Curator',
            voiceRole: 'host',
            text: 'We moved the free lockers out of the East Atrium. All student bags now go into the Basement cloakroom right beside the ticket desk.',
            highlightPhrase: 'Basement'
          },
          {
            speaker: 'Volunteer',
            voiceRole: 'guest',
            text: 'How many portable audio headsets are assigned to each tour leader?'
          },
          {
            speaker: 'Curator',
            voiceRole: 'host',
            text: 'Each charging tray holds twenty-four headsets, though we reserve four as spares, leaving twenty active units per group.',
            highlightPhrase: '20'
          },
          {
            speaker: 'Volunteer',
            voiceRole: 'guest',
            text: 'And what is the surname of the lead acoustics engineer if a headset channel drops out?'
          },
          {
            speaker: 'Curator',
            voiceRole: 'host',
            text: 'Ask for Priya Kelkar—that is spelled K E L K A R. She is stationed in Control Booth Two.',
            highlightPhrase: 'Kelkar'
          },
          {
            speaker: 'Curator',
            voiceRole: 'host',
            text: 'One final reminder: flash photography is banned inside the Fossil Archive purely because ultraviolet pulses accelerate pigment fading on delicate mineral labels.',
            highlightPhrase: 'pigment fading'
          }
        ],
        questions: [
          {
            id: 'mlq1',
            num: 1,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Confirmed public reopening day of the Astronomy Hall:',
            answers: ['wednesday'],
            explanation: 'Distractor test: Tuesday was the original brochure date, corrected to Wednesday due to dome calibration.'
          },
          {
            id: 'mlq2',
            num: 2,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'New location of school group bag storage (________ cloakroom):',
            answers: ['basement'],
            explanation: 'Lockers moved out of the East Atrium into the Basement cloakroom.'
          },
          {
            id: 'mlq3',
            num: 3,
            type: 'completion',
            wordLimit: 'A NUMBER',
            prompt: 'Active audio headsets allocated per tour group:',
            answers: ['20', 'twenty'],
            explanation: 'Each tray holds 24, minus 4 spares = 20 active units per group.'
          },
          {
            id: 'mlq4',
            num: 4,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Surname of the lead acoustics engineer (Priya ________):',
            answers: ['kelkar'],
            explanation: 'Spelled explicitly in the recording: K-E-L-K-A-R.'
          },
          {
            id: 'mlq5',
            num: 5,
            type: 'mc',
            prompt: 'Why is flash photography prohibited inside the Fossil Archive?',
            options: [
              'A. It interferes with the wireless audio headsets.',
              'B. Ultraviolet light speeds up pigment fading on delicate labels.',
              'C. It distracts school tour groups in the East Atrium.'
            ],
            answers: ['b. ultraviolet light speeds up pigment fading on delicate labels.'],
            explanation: 'The curator explains ultraviolet pulses accelerate pigment fading on delicate mineral labels.'
          }
        ]
      },
      {
        id: 'mock-l1-p2',
        shortLabel: 'Part 2 · Acoustic Workshop (6–8)',
        title: 'Part 2 · Weekend Acoustic Workshop & Visitor Feedback',
        instructions: 'Answer Questions 6–8 as the curator and volunteer review evening programme updates.',
        cues: [
          {
            speaker: 'Volunteer',
            voiceRole: 'guest',
            text: 'Wait—are we still hosting the youth acoustic workshop in the glass conservatory on Saturday?'
          },
          {
            speaker: 'Curator',
            voiceRole: 'host',
            text: 'Actually, glass echoes too much for sound demonstrations, so we relocated the workshop into the Timber Auditorium.',
            highlightPhrase: 'Timber'
          },
          {
            speaker: 'Volunteer',
            voiceRole: 'guest',
            text: 'Good idea! And how many seats remain open for local high-school students?'
          },
          {
            speaker: 'Curator',
            voiceRole: 'host',
            text: 'Out of eighty seats, schools booked forty-five this morning, leaving thirty-five places still open for walk-in guests.',
            highlightPhrase: 'thirty-five'
          }
        ],
        questions: [
          {
            id: 'mlq6',
            num: 6,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Relocated hall for Saturday’s acoustic workshop (________ Auditorium):',
            answers: ['timber'],
            explanation: 'Moved from the glass conservatory to the Timber Auditorium to prevent echo.'
          },
          {
            id: 'mlq7',
            num: 7,
            type: 'completion',
            wordLimit: 'A NUMBER',
            prompt: 'Remaining open seats for walk-in visitors:',
            answers: ['35', 'thirty-five', 'thirty five'],
            explanation: '80 total seats minus 45 school bookings leaves 35 places.'
          },
          {
            id: 'mlq8',
            num: 8,
            type: 'mc',
            prompt: 'Why was the glass conservatory ruled out for the sound workshop?',
            options: [
              'A. It lacks enough power outlets for headsets.',
              'B. Glass surfaces create excessive echo.',
              'C. It is reserved for Friday’s fossil exhibition.'
            ],
            answers: ['b. glass surfaces create excessive echo.'],
            explanation: 'The curator explains "glass echoes too much for sound demonstrations."'
          }
        ]
      }
    ],
    cues: [
      {
        speaker: 'Curator',
        voiceRole: 'host',
        text: 'Welcome everyone to the volunteer briefing for our renovated Science Pavilion. Before we hand out badges, let us confirm the updated gallery schedule.'
      },
      {
        speaker: 'Volunteer',
        voiceRole: 'guest',
        text: 'Thanks! Does the main Astronomy Hall reopen this Tuesday as printed on the old brochure?'
      },
      {
        speaker: 'Curator',
        voiceRole: 'host',
        text: 'Good catch—Tuesday was our original target, but the planetarium dome calibration runs one extra day, so the doors open to the public on Wednesday.',
        highlightPhrase: 'Wednesday'
      },
      {
        speaker: 'Volunteer',
        voiceRole: 'guest',
        text: 'Got it, Wednesday. And where should school groups store their backpacks while touring the robotics wing?'
      },
      {
        speaker: 'Curator',
        voiceRole: 'host',
        text: 'We moved the free lockers out of the East Atrium. All student bags now go into the Basement cloakroom right beside the ticket desk.',
        highlightPhrase: 'Basement'
      },
      {
        speaker: 'Volunteer',
        voiceRole: 'guest',
        text: 'How many portable audio headsets are assigned to each tour leader?'
      },
      {
        speaker: 'Curator',
        voiceRole: 'host',
        text: 'Each charging tray holds twenty-four headsets, though we reserve four as spares, leaving twenty active units per group.',
        highlightPhrase: '20'
      },
      {
        speaker: 'Volunteer',
        voiceRole: 'guest',
        text: 'And what is the surname of the lead acoustics engineer if a headset channel drops out?'
      },
      {
        speaker: 'Curator',
        voiceRole: 'host',
        text: 'Ask for Priya Kelkar—that is spelled K E L K A R. She is stationed in Control Booth Two.',
        highlightPhrase: 'Kelkar'
      },
      {
        speaker: 'Curator',
        voiceRole: 'host',
        text: 'One final reminder: flash photography is banned inside the Fossil Archive purely because ultraviolet pulses accelerate pigment fading on delicate mineral labels.',
        highlightPhrase: 'pigment fading'
      },
      {
        speaker: 'Volunteer',
        voiceRole: 'guest',
        text: 'Wait—are we still hosting the youth acoustic workshop in the glass conservatory on Saturday?'
      },
      {
        speaker: 'Curator',
        voiceRole: 'host',
        text: 'Actually, glass echoes too much for sound demonstrations, so we relocated the workshop into the Timber Auditorium.',
        highlightPhrase: 'Timber'
      },
      {
        speaker: 'Volunteer',
        voiceRole: 'guest',
        text: 'Good idea! And how many seats remain open for local high-school students?'
      },
      {
        speaker: 'Curator',
        voiceRole: 'host',
        text: 'Out of eighty seats, schools booked forty-five this morning, leaving thirty-five places still open for walk-in guests.',
        highlightPhrase: 'thirty-five'
      }
    ],
    questions: [
      {
        id: 'mlq1',
        num: 1,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Confirmed public reopening day of the Astronomy Hall:',
        answers: ['wednesday'],
        explanation: 'Distractor test: Tuesday was the original brochure date, corrected to Wednesday due to dome calibration.'
      },
      {
        id: 'mlq2',
        num: 2,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'New location of school group bag storage (________ cloakroom):',
        answers: ['basement'],
        explanation: 'Lockers moved out of the East Atrium into the Basement cloakroom.'
      },
      {
        id: 'mlq3',
        num: 3,
        type: 'completion',
        wordLimit: 'A NUMBER',
        prompt: 'Active audio headsets allocated per tour group:',
        answers: ['20', 'twenty'],
        explanation: 'Each tray holds 24, minus 4 spares = 20 active units per group.'
      },
      {
        id: 'mlq4',
        num: 4,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Surname of the lead acoustics engineer (Priya ________):',
        answers: ['kelkar'],
        explanation: 'Spelled explicitly in the recording: K-E-L-K-A-R.'
      },
      {
        id: 'mlq5',
        num: 5,
        type: 'mc',
        prompt: 'Why is flash photography prohibited inside the Fossil Archive?',
        options: [
          'A. It interferes with the wireless audio headsets.',
          'B. Ultraviolet light speeds up pigment fading on delicate labels.',
          'C. It distracts school tour groups in the East Atrium.'
        ],
        answers: ['b. ultraviolet light speeds up pigment fading on delicate labels.'],
        explanation: 'The curator explains ultraviolet pulses accelerate pigment fading on delicate mineral labels.'
      },
      {
        id: 'mlq6',
        num: 6,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Relocated hall for Saturday’s acoustic workshop (________ Auditorium):',
        answers: ['timber'],
        explanation: 'Moved from the glass conservatory to the Timber Auditorium to prevent echo.'
      },
      {
        id: 'mlq7',
        num: 7,
        type: 'completion',
        wordLimit: 'A NUMBER',
        prompt: 'Remaining open seats for walk-in visitors:',
        answers: ['35', 'thirty-five', 'thirty five'],
        explanation: '80 total seats minus 45 school bookings leaves 35 places.'
      },
      {
        id: 'mlq8',
        num: 8,
        type: 'mc',
        prompt: 'Why was the glass conservatory ruled out for the sound workshop?',
        options: [
          'A. It lacks enough power outlets for headsets.',
          'B. Glass surfaces create excessive echo.',
          'C. It is reserved for Friday’s fossil exhibition.'
        ],
        answers: ['b. glass surfaces create excessive echo.'],
        explanation: 'The curator explains "glass echoes too much for sound demonstrations."'
      }
    ]
  },
  {
    id: 'nec25-l1',
    examId: 'nec',
    sectionKey: 'listening',
    isMock: true,
    source: 'NEC (HSGQG) · Part A Academic Listening',
    partLabel: 'NEC Part A · 2 Separated Sections (7 Questions)',
    title: 'Urban Sponge Parks & Stormwater Telemetry',
    instructions: 'Complete Part 1 (Lecture Notes) and Part 2 (Q&A Follow-Up). Switch parts above or select All Parts.',
    durationSec: 420,
    sections: [
      {
        id: 'nec25-l1-p1',
        shortLabel: 'Part 1 · Lecture Notes (1–4)',
        title: 'Part 1 · Academic Monologue Note Completion (1–4)',
        instructions: 'Complete the lecture notes using ONE WORD OR A NUMBER.',
        cues: [
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'In rapidly expanding coastal megacities, impermeable concrete drains overwhelm easily during monsoon cloudbursts.'
          },
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'Landscape hydrologists address this by designing sponge parks: sunken wetland basins lined with porous gravel that absorb runoff before it reaches sewer pipes.',
            highlightPhrase: 'gravel'
          },
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'Deep-rooted native reeds then filter heavy metals and petroleum residue naturally over forty-eight hours.',
            highlightPhrase: 'reeds'
          },
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'Modern sites embed low-power acoustic sensors inside retention cisterns to transmit water-level telemetry every five minutes.',
            highlightPhrase: 'cisterns'
          },
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'During dry summer spells, municipalities pump that purified stormwater back out to irrigate street trees, cutting potable water consumption by forty percent.',
            highlightPhrase: 'forty'
          }
        ],
        questions: [
          {
            id: 'ml2q1',
            num: 1,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Sunken wetland basins are lined with porous ________ to soak up storm runoff.',
            answers: ['gravel'],
            explanation: 'Lecturer specifies basins are "lined with porous gravel."'
          },
          {
            id: 'ml2q2',
            num: 2,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Heavy metals and petroleum residue are filtered by deep-rooted native ________.',
            answers: ['reeds', 'reed'],
            explanation: 'Lecturer notes "Deep-rooted native reeds then filter heavy metals."'
          },
          {
            id: 'ml2q3',
            num: 3,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Low-power telemetry sensors are installed inside retention ________.',
            answers: ['cisterns', 'cistern'],
            explanation: 'Sensors are embedded "inside retention cisterns."'
          },
          {
            id: 'ml2q4',
            num: 4,
            type: 'completion',
            wordLimit: 'ONE WORD OR NUMBER',
            prompt: 'Reusing stored stormwater for tree irrigation reduces potable water use by ________ percent.',
            answers: ['40', 'forty'],
            explanation: 'Lecturer concludes it cuts potable water consumption by 40%.'
          }
        ]
      },
      {
        id: 'nec25-l1-p2',
        shortLabel: 'Part 2 · Seminar Q&A (5–7)',
        title: 'Part 2 · Hydrology Seminar Discussion (5–7)',
        instructions: 'Answer Questions 5–7 based on the post-lecture seminar exchange.',
        cues: [
          {
            speaker: 'Moderator',
            voiceRole: 'host',
            text: 'Thank you, Professor. One graduate student asks how sponge parks prevent mosquito breeding during stagnant post-monsoon weeks.'
          },
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'Great point. Engineers calibrate basin slopes so surface water drains entirely underground within twelve hours, depriving larvae of standing pools.',
            highlightPhrase: 'twelve'
          },
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'We also seed permanent detention ponds with native killifish, which provide biological pest control without chemical larvicides.',
            highlightPhrase: 'killifish'
          }
        ],
        questions: [
          {
            id: 'ml2q5',
            num: 5,
            type: 'completion',
            wordLimit: 'A NUMBER',
            prompt: 'Engineered slopes drain surface water underground within ________ hours.',
            answers: ['12', 'twelve'],
            explanation: 'Surface water drains underground within 12 hours to block mosquito breeding.'
          },
          {
            id: 'ml2q6',
            num: 6,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Permanent ponds are stocked with native ________ for biological pest control.',
            answers: ['killifish'],
            explanation: 'Lecturer mentions seeding ponds with native killifish.'
          },
          {
            id: 'ml2q7',
            num: 7,
            type: 'mc',
            prompt: 'Why do sponge park managers avoid chemical larvicides in permanent ponds?',
            options: [
              'A. Chemical treatments corrode acoustic telemetry sensors.',
              'B. Native killifish already suppress larvae biologically.',
              'C. Municipal parks ban all aquatic wildlife.'
            ],
            answers: ['b. native killifish already suppress larvae biologically.'],
            explanation: 'Killifish provide natural biological pest control without chemical larvicides.'
          }
        ]
      }
    ],
    cues: [
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'In rapidly expanding coastal megacities, impermeable concrete drains overwhelm easily during monsoon cloudbursts.'
      },
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'Landscape hydrologists address this by designing sponge parks: sunken wetland basins lined with porous gravel that absorb runoff before it reaches sewer pipes.',
        highlightPhrase: 'gravel'
      },
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'Deep-rooted native reeds then filter heavy metals and petroleum residue naturally over forty-eight hours.',
        highlightPhrase: 'reeds'
      },
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'Modern sites embed low-power acoustic sensors inside retention cisterns to transmit water-level telemetry every five minutes.',
        highlightPhrase: 'cisterns'
      },
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'During dry summer spells, municipalities pump that purified stormwater back out to irrigate street trees, cutting potable water consumption by forty percent.',
        highlightPhrase: 'forty'
      },
      {
        speaker: 'Moderator',
        voiceRole: 'host',
        text: 'Thank you, Professor. One graduate student asks how sponge parks prevent mosquito breeding during stagnant post-monsoon weeks.'
      },
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'Great point. Engineers calibrate basin slopes so surface water drains entirely underground within twelve hours, depriving larvae of standing pools.',
        highlightPhrase: 'twelve'
      },
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'We also seed permanent detention ponds with native killifish, which provide biological pest control without chemical larvicides.',
        highlightPhrase: 'killifish'
      }
    ],
    questions: [
      {
        id: 'ml2q1',
        num: 1,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Sunken wetland basins are lined with porous ________ to soak up storm runoff.',
        answers: ['gravel'],
        explanation: 'Lecturer specifies basins are "lined with porous gravel."'
      },
      {
        id: 'ml2q2',
        num: 2,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Heavy metals and petroleum residue are filtered by deep-rooted native ________.',
        answers: ['reeds', 'reed'],
        explanation: 'Lecturer notes "Deep-rooted native reeds then filter heavy metals."'
      },
      {
        id: 'ml2q3',
        num: 3,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Low-power telemetry sensors are installed inside retention ________.',
        answers: ['cisterns', 'cistern'],
        explanation: 'Sensors are embedded "inside retention cisterns."'
      },
      {
        id: 'ml2q4',
        num: 4,
        type: 'completion',
        wordLimit: 'ONE WORD OR NUMBER',
        prompt: 'Reusing stored stormwater for tree irrigation reduces potable water use by ________ percent.',
        answers: ['40', 'forty'],
        explanation: 'Lecturer concludes it cuts potable water consumption by 40%.'
      },
      {
        id: 'ml2q5',
        num: 5,
        type: 'completion',
        wordLimit: 'A NUMBER',
        prompt: 'Engineered slopes drain surface water underground within ________ hours.',
        answers: ['12', 'twelve'],
        explanation: 'Surface water drains underground within 12 hours to block mosquito breeding.'
      },
      {
        id: 'ml2q6',
        num: 6,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Permanent ponds are stocked with native ________ for biological pest control.',
        answers: ['killifish'],
        explanation: 'Lecturer mentions seeding ponds with native killifish.'
      },
      {
        id: 'ml2q7',
        num: 7,
        type: 'mc',
        prompt: 'Why do sponge park managers avoid chemical larvicides in permanent ponds?',
        options: [
          'A. Chemical treatments corrode acoustic telemetry sensors.',
          'B. Native killifish already suppress larvae biologically.',
          'C. Municipal parks ban all aquatic wildlife.'
        ],
        answers: ['b. native killifish already suppress larvae biologically.'],
        explanation: 'Killifish provide natural biological pest control without chemical larvicides.'
      }
    ]
  },
  {
    id: 'cam20-l1',
    examId: 'ielts',
    sectionKey: 'listening',
    source: 'Cambridge IELTS 20 · Listening Part 1',
    partLabel: 'Part 1 · 2 Separated Question Blocks (6 Questions)',
    title: 'Harbourside Bike Library Membership',
    instructions: 'Listen once under exam constraints. Complete Part 1 (Registration Form) and Part 2 (Workshops & E-Bikes).',
    durationSec: 480,
    sections: [
      {
        id: 'cam20-l1-p1',
        shortLabel: 'Part 1 · Registration Form (1–4)',
        title: 'Part 1 · Member Details & Deposit (Questions 1–4)',
        instructions: 'Complete the membership registration fields using ONE WORD AND/OR A NUMBER.',
        cues: [
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Good morning, Harbourside Community Bike Library. How can I help you today?'
          },
          {
            speaker: 'Caller',
            voiceRole: 'guest',
            text: 'Hi! I would like to register for a seasonal commuter pass before next Monday.'
          },
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Certainly. Could I take your surname first, please?'
          },
          {
            speaker: 'Caller',
            voiceRole: 'guest',
            text: 'Sure, it is Halvorsen—that is spelled H A L V O R S E N.',
            highlightPhrase: 'Halvorsen'
          },
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Thank you. And which pickup dock is closest to your workplace? We have North Pier, Westbridge, and Central Market.'
          },
          {
            speaker: 'Caller',
            voiceRole: 'guest',
            text: 'I thought North Pier at first, actually Westbridge is right beside my studio, so let us put Westbridge.',
            highlightPhrase: 'Westbridge'
          },
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Got it, Westbridge dock. Now, for the three-month commuter pass, the refundable deposit is forty-five pounds—wait, sorry, that was last winter; this season it is thirty-five pounds.',
            highlightPhrase: '35'
          },
          {
            speaker: 'Caller',
            voiceRole: 'guest',
            text: 'Thirty-five pounds sounds very reasonable. Does that include a safety helmet and lock?'
          },
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'A heavy-duty steel lock is always included free of charge. Helmets can be borrowed for an extra fee, and lights are built straight into the frame.',
            highlightPhrase: 'lock'
          }
        ],
        questions: [
          {
            id: 'lq1',
            num: 1,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Applicant surname:',
            answers: ['halvorsen'],
            explanation: 'The caller spells their surname explicitly: H-A-L-V-O-R-S-E-N.'
          },
          {
            id: 'lq2',
            num: 2,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Preferred pickup dock:',
            answers: ['westbridge'],
            explanation: 'Classic IELTS distractor: caller first mentions North Pier, then self-corrects to Westbridge.'
          },
          {
            id: 'lq3',
            num: 3,
            type: 'completion',
            wordLimit: 'A NUMBER',
            prompt: 'Current refundable deposit (£):',
            answers: ['35', '£35', 'thirty-five', 'thirty five'],
            explanation: 'Coordinator corrects last winter’s £45 fee to the current £35 deposit.'
          },
          {
            id: 'lq4',
            num: 4,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Accessory included free with membership (steel):',
            answers: ['lock'],
            explanation: 'Coordinator confirms a heavy-duty steel lock is always included free of charge.'
          }
        ]
      },
      {
        id: 'cam20-l1-p2',
        shortLabel: 'Part 2 · Workshops & E-Bikes (5–6)',
        title: 'Part 2 · Maintenance Schedule & Reservations (Questions 5–6)',
        instructions: 'Answer Questions 5–6 as the coordinator explains workshops and e-bike availability.',
        cues: [
          {
            speaker: 'Caller',
            voiceRole: 'guest',
            text: 'Great, I already own a helmet. When are the free brake-check workshops held?'
          },
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Our mechanic runs drop-in maintenance every Thursday evening at six-thirty, right after the commuter rush.',
            highlightPhrase: 'Thursday'
          },
          {
            speaker: 'Caller',
            voiceRole: 'guest',
            text: 'Thursday evenings work nicely. One last question—why do you recommend booking e-bikes in advance?'
          },
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Because our charging rack only holds twelve batteries at once, so unreserved e-bikes usually run out before nine a.m.',
            highlightPhrase: 'twelve batteries'
          }
        ],
        questions: [
          {
            id: 'lq5',
            num: 5,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Day of weekly free brake-check workshop:',
            answers: ['thursday', 'thursdays'],
            explanation: 'Drop-in maintenance runs every Thursday evening at 6:30.'
          },
          {
            id: 'lq6',
            num: 6,
            type: 'mc',
            prompt: 'Why should commuters reserve electric bikes in advance?',
            options: [
              'A. They require a separate safety licence.',
              'B. The charging rack can only supply twelve batteries at a time.',
              'C. They are closed on Thursday evenings.'
            ],
            answers: ['b. the charging rack can only supply twelve batteries at a time.'],
            explanation: 'The coordinator explains the charging rack only holds twelve batteries at once, so unreserved e-bikes run out before 9 a.m.'
          }
        ]
      }
    ],
    cues: [
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Good morning, Harbourside Community Bike Library. How can I help you today?'
      },
      {
        speaker: 'Caller',
        voiceRole: 'guest',
        text: 'Hi! I would like to register for a seasonal commuter pass before next Monday.'
      },
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Certainly. Could I take your surname first, please?'
      },
      {
        speaker: 'Caller',
        voiceRole: 'guest',
        text: 'Sure, it is Halvorsen—that is spelled H A L V O R S E N.',
        highlightPhrase: 'Halvorsen'
      },
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Thank you. And which pickup dock is closest to your workplace? We have North Pier, Westbridge, and Central Market.'
      },
      {
        speaker: 'Caller',
        voiceRole: 'guest',
        text: 'I thought North Pier at first, actually Westbridge is right beside my studio, so let us put Westbridge.',
        highlightPhrase: 'Westbridge'
      },
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Got it, Westbridge dock. Now, for the three-month commuter pass, the refundable deposit is forty-five pounds—wait, sorry, that was last winter; this season it is thirty-five pounds.',
        highlightPhrase: '35'
      },
      {
        speaker: 'Caller',
        voiceRole: 'guest',
        text: 'Thirty-five pounds sounds very reasonable. Does that include a safety helmet and lock?'
      },
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'A heavy-duty steel lock is always included free of charge. Helmets can be borrowed for an extra fee, and lights are built straight into the frame.',
        highlightPhrase: 'lock'
      },
      {
        speaker: 'Caller',
        voiceRole: 'guest',
        text: 'Great, I already own a helmet. When are the free brake-check workshops held?'
      },
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Our mechanic runs drop-in maintenance every Thursday evening at six-thirty, right after the commuter rush.',
        highlightPhrase: 'Thursday'
      },
      {
        speaker: 'Caller',
        voiceRole: 'guest',
        text: 'Thursday evenings work nicely. One last question—why do you recommend booking e-bikes in advance?'
      },
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Because our charging rack only holds twelve batteries at once, so unreserved e-bikes usually run out before nine a.m.',
        highlightPhrase: 'twelve batteries'
      }
    ],
    questions: [
      {
        id: 'lq1',
        num: 1,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Applicant surname:',
        answers: ['halvorsen'],
        explanation: 'The caller spells their surname explicitly: H-A-L-V-O-R-S-E-N.'
      },
      {
        id: 'lq2',
        num: 2,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Preferred pickup dock:',
        answers: ['westbridge'],
        explanation: 'Classic IELTS distractor: caller first mentions North Pier, then self-corrects to Westbridge.'
      },
      {
        id: 'lq3',
        num: 3,
        type: 'completion',
        wordLimit: 'A NUMBER',
        prompt: 'Current refundable deposit (£):',
        answers: ['35', '£35', 'thirty-five', 'thirty five'],
        explanation: 'Coordinator corrects last winter’s £45 fee to the current £35 deposit.'
      },
      {
        id: 'lq4',
        num: 4,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Accessory included free with membership (steel):',
        answers: ['lock'],
        explanation: 'Coordinator confirms a heavy-duty steel lock is always included free of charge.'
      },
      {
        id: 'lq5',
        num: 5,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Day of weekly free brake-check workshop:',
        answers: ['thursday', 'thursdays'],
        explanation: 'Drop-in maintenance runs every Thursday evening at 6:30.'
      },
      {
        id: 'lq6',
        num: 6,
        type: 'mc',
        prompt: 'Why should commuters reserve electric bikes in advance?',
        options: [
          'A. They require a separate safety licence.',
          'B. The charging rack can only supply twelve batteries at a time.',
          'C. They are closed on Thursday evenings.'
        ],
        answers: ['b. the charging rack can only supply twelve batteries at a time.'],
        explanation: 'The coordinator explains the charging rack only holds twelve batteries at once, so unreserved e-bikes run out before 9 a.m.'
      }
    ]
  },
  {
    id: 'cam19-l4',
    examId: 'ielts',
    sectionKey: 'listening',
    source: 'Cambridge IELTS 19 · Listening Part 4',
    partLabel: 'Part 4 · 2 Lecture Segments (4 Questions)',
    title: 'Acoustic Restoration of Coral Reefs',
    instructions: 'Complete Part 1 (Soundscapes) and Part 2 (Field Trial) using ONE WORD ONLY while listening continuously.',
    durationSec: 420,
    sections: [
      {
        id: 'cam19-l4-p1',
        shortLabel: 'Part 1 · Soundscapes (1–2)',
        title: 'Part 1 · Reef Bioacoustics & Bleaching (Questions 1–2)',
        instructions: 'Complete the first half of the lecture notes with ONE WORD ONLY.',
        cues: [
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'Today we examine how underwater acoustics helps marine biologists rehabilitate degraded coral reefs.'
          },
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'Healthy reefs are surprisingly loud. Snapping shrimp and grazing fish create a continuous chorus that drifting juvenile fish detect from several kilometres away.',
            highlightPhrase: 'shrimp'
          },
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'When warming events bleach coral structures, the reef turns eerily silent. Without acoustic cues, young fish swim right past damaged patches instead of settling.',
            highlightPhrase: 'silent'
          }
        ],
        questions: [
          {
            id: 'lq1',
            num: 1,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Healthy reef soundscapes are generated by grazing fish and snapping ________.',
            answers: ['shrimp', 'shrimps'],
            explanation: 'Lecturer notes "snapping shrimp and grazing fish create a continuous chorus."'
          },
          {
            id: 'lq2',
            num: 2,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Bleached coral reefs lose settlers because the habitat becomes ________.',
            answers: ['silent'],
            explanation: 'Lecturer states "the reef turns eerily silent" after bleaching.'
          }
        ]
      },
      {
        id: 'cam19-l4-p2',
        shortLabel: 'Part 2 · Playback Trial (3–4)',
        title: 'Part 2 · Great Barrier Reef Experiment (Questions 3–4)',
        instructions: 'Complete the second half of the lecture notes with ONE WORD ONLY.',
        cues: [
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'In a six-week field experiment on the Great Barrier Reef, researchers installed waterproof underwater loudspeakers on dead coral rubble and broadcast healthy reef recordings.',
            highlightPhrase: 'loudspeakers'
          },
          {
            speaker: 'Lecturer',
            voiceRole: 'lecturer',
            text: 'Compared with silent control patches, acoustically enriched sites attracted twice as many damselfish, which play a crucial role in clearing suffocating algae from coral surfaces.',
            highlightPhrase: 'algae'
          }
        ],
        questions: [
          {
            id: 'lq3',
            num: 3,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Researchers replayed healthy reef audio using waterproof underwater ________.',
            answers: ['loudspeakers', 'speakers'],
            explanation: 'Researchers installed "waterproof underwater loudspeakers" on coral rubble.'
          },
          {
            id: 'lq4',
            num: 4,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Returning damselfish aid reef recovery by removing suffocating ________.',
            answers: ['algae'],
            explanation: 'Damselfish clear "suffocating algae from coral surfaces."'
          }
        ]
      }
    ],
    cues: [
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'Today we examine how underwater acoustics helps marine biologists rehabilitate degraded coral reefs.'
      },
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'Healthy reefs are surprisingly loud. Snapping shrimp and grazing fish create a continuous chorus that drifting juvenile fish detect from several kilometres away.',
        highlightPhrase: 'shrimp'
      },
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'When warming events bleach coral structures, the reef turns eerily silent. Without acoustic cues, young fish swim right past damaged patches instead of settling.',
        highlightPhrase: 'silent'
      },
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'In a six-week field experiment on the Great Barrier Reef, researchers installed waterproof underwater loudspeakers on dead coral rubble and broadcast healthy reef recordings.',
        highlightPhrase: 'loudspeakers'
      },
      {
        speaker: 'Lecturer',
        voiceRole: 'lecturer',
        text: 'Compared with silent control patches, acoustically enriched sites attracted twice as many damselfish, which play a crucial role in clearing suffocating algae from coral surfaces.',
        highlightPhrase: 'algae'
      }
    ],
    questions: [
      {
        id: 'lq1',
        num: 1,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Healthy reef soundscapes are generated by grazing fish and snapping ________.',
        answers: ['shrimp', 'shrimps'],
        explanation: 'Lecturer notes "snapping shrimp and grazing fish create a continuous chorus."'
      },
      {
        id: 'lq2',
        num: 2,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Bleached coral reefs lose settlers because the habitat becomes ________.',
        answers: ['silent'],
        explanation: 'Lecturer states "the reef turns eerily silent" after bleaching.'
      },
      {
        id: 'lq3',
        num: 3,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Researchers replayed healthy reef audio using waterproof underwater ________.',
        answers: ['loudspeakers', 'speakers'],
        explanation: 'Researchers installed "waterproof underwater loudspeakers" on coral rubble.'
      },
      {
        id: 'lq4',
        num: 4,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Returning damselfish aid reef recovery by removing suffocating ________.',
        answers: ['algae'],
        explanation: 'Damselfish clear "suffocating algae from coral surfaces."'
      }
    ]
  },
  {
    id: 'hsg25-l1',
    examId: 'hsg',
    sectionKey: 'listening',
    source: 'HSG Tiếng Anh (Tỉnh / TP) · Listening Comprehension',
    partLabel: 'HSG Listening · 2 Separated Parts (4 Questions)',
    title: 'Heritage Tramway Restoration & Acoustic Signalling',
    instructions: 'Complete Part 1 (Engineering Specs) and Part 2 (Operations & Volunteers) with ONE WORD OR A NUMBER.',
    durationSec: 360,
    sections: [
      {
        id: 'hsg25-l1-p1',
        shortLabel: 'Part 1 · Track & Power (1–2)',
        title: 'Part 1 · Engineering Specifications (Questions 1–2)',
        instructions: 'Complete the technical notes using ONE WORD OR A NUMBER.',
        cues: [
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Welcome to the provincial heritage transport seminar. Today we outline the restoration of Line Four, our historic lakeside tramway.'
          },
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Engineers originally planned to install steel sleepers, but switched to recycled teak timber to preserve authentic track resonance.',
            highlightPhrase: 'teak'
          },
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Each carriage runs on rooftop lithium capacitors that recharge in just ninety seconds at every terminal platform.',
            highlightPhrase: '90'
          }
        ],
        questions: [
          {
            id: 'hsgl1',
            num: 1,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Track sleepers are built from recycled ________ timber instead of steel.',
            answers: ['teak'],
            explanation: 'Coordinator states they switched from steel to recycled teak timber.'
          },
          {
            id: 'hsgl2',
            num: 2,
            type: 'completion',
            wordLimit: 'A NUMBER',
            prompt: 'Rooftop lithium capacitors recharge at terminal platforms in ________ seconds.',
            answers: ['90', 'ninety'],
            explanation: 'Carriages recharge in ninety seconds at every terminal platform.'
          }
        ]
      },
      {
        id: 'hsg25-l1-p2',
        shortLabel: 'Part 2 · Signalling & Volunteers (3–4)',
        title: 'Part 2 · Signalling & Volunteer Intake (Questions 3–4)',
        instructions: 'Complete the operational briefing using ONE WORD ONLY.',
        cues: [
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Rather than loud air horns, drivers alert cyclists using brass bells tuned to a gentle harmonic pitch.',
            highlightPhrase: 'bells'
          },
          {
            speaker: 'Coordinator',
            voiceRole: 'host',
            text: 'Student volunteers guiding weekend tours must register at the Old Depot office before Thursday afternoon.',
            highlightPhrase: 'Thursday'
          }
        ],
        questions: [
          {
            id: 'hsgl3',
            num: 3,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Drivers warn nearby cyclists using brass ________ rather than loud air horns.',
            answers: ['bells', 'bell'],
            explanation: 'Drivers alert cyclists using brass bells.'
          },
          {
            id: 'hsgl4',
            num: 4,
            type: 'completion',
            wordLimit: 'ONE WORD',
            prompt: 'Deadline day for weekend student volunteer registration at the Old Depot:',
            answers: ['thursday'],
            explanation: 'Volunteers must register before Thursday afternoon.'
          }
        ]
      }
    ],
    cues: [
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Welcome to the provincial heritage transport seminar. Today we outline the restoration of Line Four, our historic lakeside tramway.'
      },
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Engineers originally planned to install steel sleepers, but switched to recycled teak timber to preserve authentic track resonance.',
        highlightPhrase: 'teak'
      },
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Each carriage runs on rooftop lithium capacitors that recharge in just ninety seconds at every terminal platform.',
        highlightPhrase: '90'
      },
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Rather than loud air horns, drivers alert cyclists using brass bells tuned to a gentle harmonic pitch.',
        highlightPhrase: 'bells'
      },
      {
        speaker: 'Coordinator',
        voiceRole: 'host',
        text: 'Student volunteers guiding weekend tours must register at the Old Depot office before Thursday afternoon.',
        highlightPhrase: 'Thursday'
      }
    ],
    questions: [
      {
        id: 'hsgl1',
        num: 1,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Track sleepers are built from recycled ________ timber instead of steel.',
        answers: ['teak'],
        explanation: 'Coordinator states they switched from steel to recycled teak timber.'
      },
      {
        id: 'hsgl2',
        num: 2,
        type: 'completion',
        wordLimit: 'A NUMBER',
        prompt: 'Rooftop lithium capacitors recharge at terminal platforms in ________ seconds.',
        answers: ['90', 'ninety'],
        explanation: 'Carriages recharge in ninety seconds at every terminal platform.'
      },
      {
        id: 'hsgl3',
        num: 3,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Drivers warn nearby cyclists using brass ________ rather than loud air horns.',
        answers: ['bells', 'bell'],
        explanation: 'Drivers alert cyclists using brass bells.'
      },
      {
        id: 'hsgl4',
        num: 4,
        type: 'completion',
        wordLimit: 'ONE WORD',
        prompt: 'Deadline day for weekend student volunteer registration at the Old Depot:',
        answers: ['thursday'],
        explanation: 'Volunteers must register before Thursday afternoon.'
      }
    ]
  }
];

export const WRITING_PROMPTS: WritingPrompt[] = [
  {
    id: 'mock-w1',
    examId: 'ielts',
    sectionKey: 'writing',
    isMock: true,
    task: 'task1',
    groupId: 'ielts-mock01-w',
    shortLabel: 'Task 1 · Line Graph (150w+)',
    source: '[MOCK EXAM 01] IELTS Academic Writing Task 1 · Line Graph',
    title: 'Grid Battery Storage Capacity by Region (2020–2026)',
    durationSec: 1200,
    minWords: 150,
    prompt: 'The line graph and table below show the percentage share of utility-scale renewable electricity paired with grid battery storage across four regions between 2020 and 2026. Summarise the main trends and make relevant comparisons. Write at least 150 words.',
    chartSpec: WRITING_CHART_PRESETS.batteryStorageLine,
    tableData: {
      caption: 'Share of utility renewables backed by battery storage (%)',
      headers: ['Region', '2020', '2022', '2024', '2026', '6-Yr Shift'],
      rows: [
        ['East Asia', 24, 38, 56, 74, '+50%'],
        ['North America', 21, 35, 54, 71, '+50%'],
        ['Western Europe', 18, 31, 49, 65, '+47%'],
        ['Southeast Asia', 9, 17, 31, 48, '+39%']
      ]
    }
  },
  {
    id: 'mock-w2',
    examId: 'ielts',
    sectionKey: 'writing',
    isMock: true,
    task: 'task2',
    groupId: 'ielts-mock01-w',
    shortLabel: 'Task 2 · Essay (250w+)',
    source: '[MOCK EXAM 02] IELTS Academic Writing Task 2',
    title: 'Self-Study Tools vs. Traditional Peer Classrooms',
    durationSec: 2400,
    minWords: 250,
    prompt: 'With interactive voice tutors and adaptive online mock exams becoming widely available, some educators believe independent digital study will soon outperform traditional classroom test preparation. To what extent do you agree or disagree? Support your argument with clear reasoning and examples. Write at least 250 words.'
  },
  {
    id: 'cam20-w1',
    examId: 'ielts',
    sectionKey: 'writing',
    task: 'task1',
    groupId: 'cam20-w',
    shortLabel: 'Task 1 · Bar Chart (150w+)',
    source: 'Cambridge IELTS 20 · Academic Writing Task 1 · Bar Chart',
    title: 'Municipal Renewable Electricity Share (2015–2025)',
    durationSec: 1200,
    minWords: 150,
    prompt: 'The table and bar chart below show the percentage of municipal electricity generated from renewable sources in four European cities between 2015 and 2025. Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    chartSpec: WRITING_CHART_PRESETS.municipalRenewablesBar,
    tableData: {
      caption: 'Share of municipal electricity from renewables (%)',
      headers: ['City', '2015', '2020', '2025', '10-Yr Change'],
      rows: [
        ['Copenhagen', 48, 67, 84, '+36%'],
        ['Rotterdam', 22, 41, 63, '+41%'],
        ['Vienna', 35, 49, 68, '+33%'],
        ['Milan', 19, 31, 52, '+33%']
      ]
    }
  },
  {
    id: 'sample-pie-w1',
    examId: 'ielts',
    sectionKey: 'writing',
    task: 'task1',
    groupId: 'ielts-visual-pack-w',
    shortLabel: 'Task 1A · Pie Charts',
    source: '[SAMPLE · PIE CHARTS] IELTS Academic Writing Task 1',
    title: 'Household Electricity Demand by End Use (2005 vs. 2025)',
    durationSec: 1200,
    minWords: 150,
    prompt: 'The two pie charts compare how average residential electricity consumption was distributed across five household uses in 2005 and 2025. Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    chartSpec: WRITING_CHART_PRESETS.householdElectricityPie,
    tableData: {
      caption: 'Residential electricity demand share by category (%)',
      headers: ['End-Use Category', '2005 (%)', '2025 (%)', '20-Yr Shift'],
      rows: [
        ['Space Heating', 44, 24, '-20%'],
        ['Appliances & Lighting', 23, 19, '-4%'],
        ['Water Heating', 21, 16, '-5%'],
        ['Cooling & HVAC', 9, 17, '+8%'],
        ['EV & Home Battery', 3, 24, '+21%']
      ]
    }
  },
  {
    id: 'sample-line-w1',
    examId: 'ielts',
    sectionKey: 'writing',
    task: 'task1',
    groupId: 'ielts-visual-pack-w',
    shortLabel: 'Task 1B · Line Graph',
    source: '[SAMPLE · LINE GRAPH] IELTS Academic Writing Task 1',
    title: 'Urban Commuter Mode Share in Metro Corridors (2010–2025)',
    durationSec: 1200,
    minWords: 150,
    prompt: 'The line graph illustrates changes in the proportion of morning commuters using four transport modes across metropolitan corridors from 2010 to 2025. Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    chartSpec: WRITING_CHART_PRESETS.commuterModeLine,
    tableData: {
      caption: 'Weekday morning commuter mode share (%)',
      headers: ['Transport Mode', '2010', '2015', '2020', '2025'],
      rows: [
        ['Private Petrol Car', 54, 46, 35, 24],
        ['Metro & Light Rail', 26, 31, 38, 43],
        ['Electric Bus', 12, 14, 17, 20],
        ['Cycling & Micro-Mobility', 8, 9, 10, 13]
      ]
    }
  },
  {
    id: 'sample-stacked-w1',
    examId: 'ielts',
    sectionKey: 'writing',
    task: 'task1',
    groupId: 'ielts-visual-pack-w',
    shortLabel: 'Task 1C · Stacked Bar',
    source: '[SAMPLE · STACKED BAR] IELTS Academic Writing Task 1',
    title: 'National Electricity Generation Mix by Source (2025)',
    durationSec: 1200,
    minWords: 150,
    prompt: 'The stacked bar chart compares the proportion of electricity generated from four primary energy sources across Norway, Germany, Vietnam, and Australia in 2025. Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    chartSpec: WRITING_CHART_PRESETS.nationalPowerMixStacked,
    tableData: {
      caption: '2025 national generation mix by source (%)',
      headers: ['Country', 'Hydro & Wind', 'Solar PV', 'Nuclear & Bio', 'Fossil Thermal'],
      rows: [
        ['Norway', 92, 2, 4, 2],
        ['Germany', 43, 16, 15, 26],
        ['Vietnam', 34, 14, 3, 49],
        ['Australia', 29, 24, 2, 45]
      ]
    }
  },
  {
    id: 'sample-combo-w1',
    examId: 'ielts',
    sectionKey: 'writing',
    task: 'task1',
    groupId: 'ielts-visual-pack-w',
    shortLabel: 'Task 1D · Combo Chart',
    source: '[SAMPLE · COMBO CHART] IELTS Academic Writing Task 1',
    title: 'University Library Print Loans vs. Digital Share (2018–2025)',
    durationSec: 1200,
    minWords: 150,
    prompt: 'The combination chart shows annual physical print book loans (in thousands) alongside the percentage share of total research access conducted through digital databases at a university library between 2018 and 2025. Summarise the main features and make relevant comparisons. Write at least 150 words.',
    chartSpec: WRITING_CHART_PRESETS.universityLibraryCombo,
    tableData: {
      caption: 'Print loans (thousands) & digital access share (%)',
      headers: ['Metric', '2018', '2020', '2022', '2025'],
      rows: [
        ['Print Book Loans (k)', 142, 76, 74, 49],
        ['Digital Access Share (%)', 32, 78, 80, 93]
      ]
    }
  },
  {
    id: 'cam20-w2',
    examId: 'ielts',
    sectionKey: 'writing',
    task: 'task2',
    groupId: 'cam20-w',
    shortLabel: 'Task 2 · Essay (250w+)',
    source: 'Cambridge IELTS 20 · Writing Task 2 Essay (2/3 Weight)',
    title: 'Remote Work & Investment in Public Transit',
    durationSec: 2400,
    minWords: 250,
    prompt: 'As remote and hybrid work become more common, some argue that cities should spend less on expanding commuter rail networks and invest more in neighbourhood parks and local libraries instead. To what extent do you agree or disagree? Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.'
  },
  {
    id: 'nec25-w1',
    examId: 'nec',
    sectionKey: 'writing',
    task: 'task2',
    source: 'NEC (HSGQG Tiếng Anh) · Part D Writing (6.0 / 20.0 pts)',
    title: 'NEC Part D: Summary, Data Report & Academic Essay',
    durationSec: 3600,
    minWords: 350,
    prompt: 'Complete all three NEC Part D writing tasks: Part 1 (Summary), Part 2 (Data Report), and Part 3 (Academic Essay).',
    tasks: [
      {
        id: 'nec-w-p1',
        shortLabel: 'Part 1 · Summary (100w+)',
        title: 'Part 1. Read the extract and write a summary of 100–120 words.',
        task: 'task1',
        minWords: 90,
        sourcePassage: 'For centuries, nocturnal migration cues depended reliably on horizon starlight and lunar reflection. Over the past three decades, however, broad-spectrum LED streetlamps have cast an artificial skyglow dome up to sixty kilometres beyond metropolitan fringes, disorienting migrating warblers and nocturnal moths alike. Ecologists in Vienna and dark-sky planners in Flagstaff demonstrated that replacing blue-rich 5000K fixtures with shielded, amber 2200K luminaires—paired with motion-triggered dimming after midnight—cut insect mortality by nearly half without raising pedestrian collision rates.',
        prompt: 'Summarise in your own words how artificial skyglow disrupts nocturnal wildlife and what practical urban lighting interventions preserve ecological safety without compromising street visibility. Write 100–120 words.'
      },
      {
        id: 'nec-w-p2',
        shortLabel: 'Part 2 · Data Report (150w+)',
        title: 'Part 2. Describe the national university R&D funding shifts below.',
        task: 'task1',
        minWords: 150,
        prompt: 'The table below shows the distribution of public university research grants (%) across four academic disciplines in 2015, 2020, and 2025. Summarise the main patterns and make relevant comparisons. Write at least 150 words.',
        tableData: {
          caption: 'National public university R&D grant distribution (%)',
          headers: ['Discipline', '2015', '2020', '2025', '10-Yr Shift'],
          rows: [
            ['Clean Energy & Climate', 18, 29, 41, '+23%'],
            ['Biomedical Sciences', 34, 38, 33, '-1%'],
            ['Pure Mathematics & Physics', 28, 19, 15, '-13%'],
            ['Humanities & Heritage', 20, 14, 11, '-9%']
          ]
        }
      },
      {
        id: 'nec-w-p3',
        shortLabel: 'Part 3 · Academic Essay (350w+)',
        title: 'Part 3. Academic Essay — Algorithmic Curation & Intellectual Serendipity',
        task: 'task2',
        minWords: 350,
        prompt: 'Some scholars contend that hyper-personalized recommendation algorithms accelerate deep specialization, while others warn they erode intellectual serendipity and civic empathy by sealing learners inside ideological echo chambers. Discuss both views and present a nuanced thesis supported by concrete evidence. Write at least 350 words (NEC Part D standard).'
      }
    ]
  },
  {
    id: 'hsg25-w1',
    examId: 'hsg',
    sectionKey: 'writing',
    task: 'task2',
    source: 'HSG Tiếng Anh (Tỉnh / TP) · Part IV Writing (5.0 / 20.0 pts)',
    title: 'HSG Part IV: Sentence Rewrite & Academic Essay',
    durationSec: 2700,
    minWords: 250,
    prompt: 'Complete Part 1 (Sentence Transformation) and Part 2 (Academic Essay) following HSG provincial writing standards.',
    tasks: [
      {
        id: 'hsg-w-p1',
        shortLabel: 'Part 1 · Sentence Rewrite (1–5)',
        title: 'Part 1. Rewrite each sentence using the starter or keyword given without changing its meaning.',
        task: 'task1',
        minWords: 25,
        prompt: 'Complete each sentence transformation accurately.',
        transformItems: [
          {
            id: 'hsgw-1',
            num: 1,
            original: 'Local elders feared that regional folk songs would disappear without youth workshops.',
            keyword: 'DANGER',
            prefix: 'Local elders feared that regional folk songs were ',
            suffix: ' without youth workshops.',
            answers: ['in danger of disappearing', 'in danger of dying out'],
            note: 'Collocation: "be in danger of + V-ing".'
          },
          {
            id: 'hsgw-2',
            num: 2,
            original: 'As soon as the municipal archive published its dialect dictionary, teachers downloaded it nationwide.',
            prefix: 'Hardly ',
            suffix: ' teachers downloaded it nationwide.',
            answers: [
              'had the municipal archive published its dialect dictionary when',
              'had the municipal archive published its dialect dictionary before'
            ],
            note: 'Inversion: "Hardly had + Subject + past participle ... when/before ...".'
          },
          {
            id: 'hsgw-3',
            num: 3,
            original: 'She succeeded in preserving the oral recordings solely because her colleagues helped her.',
            keyword: 'BUT',
            prefix: '',
            suffix: ' colleagues, she would not have succeeded in preserving the oral recordings.',
            answers: ['but for the help of her', 'but for her helpful', "but for her colleagues' help"],
            note: 'Counterfactual preposition: "But for + noun phrase".'
          },
          {
            id: 'hsgw-4',
            num: 4,
            original: 'People widely expect bilingual schools to boost community cohesion.',
            prefix: 'Bilingual schools are ',
            suffix: ' community cohesion.',
            answers: ['widely expected to boost', 'expected to boost'],
            note: 'Passive reporting structure: "be widely expected to + base verb".'
          },
          {
            id: 'hsgw-5',
            num: 5,
            original: 'He regrets not recording his grandmother’s lullabies while she was still alive.',
            keyword: 'ONLY',
            prefix: 'If ',
            suffix: ' his grandmother’s lullabies while she was still alive.',
            answers: ['only he had recorded', "only he'd recorded"],
            note: 'Past regret: "If only + Subject + past perfect".'
          }
        ]
      },
      {
        id: 'hsg-w-p2',
        shortLabel: 'Part 2 · Academic Essay (250w+)',
        title: 'Part 2. Academic Essay — Preserving Local Dialects in an Interconnected World',
        task: 'task2',
        minWords: 250,
        prompt: 'As global lingua francas dominate higher education and digital commerce, regional dialects and minority languages face rapid attrition among younger generations. Should secondary schools allocate formal curriculum hours to local linguistic heritage? Write a well-structured essay of at least 250 words with specific examples.'
      }
    ]
  },
  {
    id: 'oly25-w1',
    examId: 'olympic304',
    sectionKey: 'transform',
    task: 'task1',
    groupId: 'oly25-w',
    shortLabel: 'Part IV.A · Synthesis (1–5)',
    source: 'Olympic 30/4 Tiếng Anh HCM · Part IV Sentence Transformation (20 / 100 pts)',
    title: 'C2 Key-Word Rewrites, Inversion & Synthesis Drill',
    durationSec: 1200,
    minWords: 40,
    prompt: 'Complete each sentence transformation below so that it has a similar meaning to the first sentence, using the starter or word given in brackets without changing it.',
    transformItems: [
      {
        id: 'oly25-w1-1',
        num: 1,
        original: 'She only realized the archive had been mislabelled after the lecture ended.',
        prefix: 'Not until ',
        suffix: '.',
        answers: [
          'the lecture ended did she realize the archive had been mislabelled',
          'the lecture had ended did she realize the archive had been mislabelled',
          'the lecture ended did she realise the archive had been mislabelled',
          'the lecture ended did she realise the archive had been mislabeled',
          'the lecture ended did she realize the archive had been mislabeled'
        ],
        note: 'Negative time inversion after "Not until + clause": auxiliary "did" precedes subject "she".'
      },
      {
        id: 'oly25-w1-2',
        num: 2,
        original: 'Critics strongly disapproved of the developer’s plan to demolish the observatory.',
        keyword: 'DIM',
        prefix: 'Critics took a ',
        suffix: ' the developer’s plan to demolish the observatory.',
        answers: ['dim view of'],
        note: 'Idiom: "take a dim view of something" = disapprove strongly of.'
      },
      {
        id: 'oly25-w1-3',
        num: 3,
        original: 'He didn’t hesitate for a moment before volunteering to translate the treaty.',
        keyword: 'BONES',
        prefix: 'He made ',
        suffix: ' to translate the treaty.',
        answers: ['no bones about volunteering'],
        note: 'Idiom: "make no bones about + V-ing" = do something openly without hesitation.'
      },
      {
        id: 'oly25-w1-4',
        num: 4,
        original: 'Although the experiment looked trivial, it reshaped battery chemistry.',
        prefix: 'Trivial ',
        suffix: ', it reshaped battery chemistry.',
        answers: ['as the experiment looked', 'though the experiment looked'],
        note: 'Concessive fronting: Adjective + as/though + Subject + Verb.'
      },
      {
        id: 'oly25-w1-5',
        num: 5,
        original: 'We should have audited the sensors much earlier.',
        prefix: 'It is high time ',
        suffix: '.',
        answers: ['we audited the sensors', 'we audited the sensors earlier', 'we audited the sensors much earlier'],
        note: 'Subjunctive past tense after "It is high time + Subject + past simple".'
      }
    ]
  },
  {
    id: 'oly25-w2',
    examId: 'olympic304',
    sectionKey: 'transform',
    task: 'task1',
    groupId: 'oly25-w',
    shortLabel: 'Part IV.B · Key-Word (51–60)',
    source: 'Olympic 30/4 & HSG · Key-Word Sentence Transformation (Items 51–60)',
    title: 'Part IV Sentence Transformation — Key-Word Set (51–60)',
    durationSec: 1200,
    minWords: 50,
    prompt: 'Complete the second sentence so that it has a similar meaning to the first sentence, using the word given in brackets. Do not change the word given.',
    transformItems: [
      {
        id: 'oly25-w2-51',
        num: 51,
        original: 'He enrolled in an intensive coding course because he wanted to switch his career to software development.',
        keyword: 'VIEW',
        prefix: 'He enrolled in an intensive coding course ',
        suffix: ' his career to software development.',
        answers: ['with a view to switching'],
        note: '"with a view to + V-ing" expresses purpose.'
      },
      {
        id: 'oly25-w2-52',
        num: 52,
        original: 'I really regret not listening to my supervisor’s advice before submitting the proposal.',
        keyword: 'WISH',
        prefix: 'I ',
        suffix: ' my supervisor’s advice before submitting the proposal.',
        answers: ['wish i had listened to', "wish i'd listened to"],
        note: 'Past regret takes "wish + Subject + past perfect (had listened to)".'
      },
      {
        id: 'oly25-w2-53',
        num: 53,
        original: 'She was so shocked by the sudden news that she couldn’t say a single word.',
        keyword: 'LOSS',
        prefix: 'The sudden news left ',
        suffix: '.',
        answers: ['her at a loss for words', 'her completely at a loss for words'],
        note: 'Idiom: "leave someone at a loss for words".'
      },
      {
        id: 'oly25-w2-54',
        num: 54,
        original: 'The new manager has decided to abolish the outdated dress code policy.',
        keyword: 'AWAY',
        prefix: 'The new manager has decided ',
        suffix: ' the outdated dress code policy.',
        answers: ['to do away with'],
        note: 'Phrasal verb: "do away with" = abolish / eliminate.'
      },
      {
        id: 'oly25-w2-55',
        num: 55,
        original: 'You should never assume that your best friend will always help you without expressing gratitude.',
        keyword: 'GRANTED',
        prefix: 'You should never ',
        suffix: ' your best friend will always help you.',
        answers: ['take it for granted that'],
        note: 'Fixed structure: "take it for granted that + clause".'
      },
      {
        id: 'oly25-w2-56',
        num: 56,
        original: 'When assessing their test results, the examiner considered the fact that the students were ill.',
        keyword: 'ALLOWANCES',
        prefix: 'When assessing their test results, the examiner ',
        suffix: ' the fact that the students were ill.',
        answers: ['made allowances for'],
        note: 'Collocation: "make allowances for" = take extenuating circumstances into account.'
      },
      {
        id: 'oly25-w2-57',
        num: 57,
        original: 'The headmaster praised Mark because he had made rapid progress in mathematics.',
        keyword: 'LEAPS',
        prefix: 'The headmaster praised Mark because he had ',
        suffix: ' in mathematics.',
        answers: [
          'come on in leaps and bounds',
          'come on by leaps and bounds',
          'made progress by leaps and bounds',
          'made progress in leaps and bounds',
          'progressed by leaps and bounds',
          'progressed in leaps and bounds',
          'improved by leaps and bounds',
          'improved in leaps and bounds'
        ],
        note: 'Idiom: "come on / progress / improve by (or in) leaps and bounds".'
      },
      {
        id: 'oly25-w2-58',
        num: 58,
        original: 'The moment the prime minister stepped onto the podium, the audience burst into applause.',
        keyword: 'SOONER',
        prefix: '',
        suffix: ' podium than the audience burst into applause.',
        answers: [
          'no sooner had the prime minister stepped onto the',
          'no sooner did the prime minister step onto the'
        ],
        note: 'Negative inversion: "No sooner had + Subject + past participle ... than ...".'
      },
      {
        id: 'oly25-w2-59',
        num: 59,
        original: 'The young novelist became an overnight sensation across the country with her debut thriller.',
        keyword: 'STORM',
        prefix: 'The young novelist ',
        suffix: ' her debut thriller.',
        answers: ['took the country by storm with'],
        note: 'Idiom: "take [a place] by storm" = achieve sudden, widespread success.'
      },
      {
        id: 'oly25-w2-60',
        num: 60,
        original: 'Despite fierce criticism from the media, the foreign minister refused to make any concessions regarding the new policy.',
        keyword: 'GROUND',
        prefix: 'Despite fierce criticism from the media, the foreign minister refused ',
        suffix: ' regarding the new policy.',
        answers: ['to give any ground', 'to give ground', 'to yield any ground', 'to yield ground'],
        note: 'Collocation: "refuse to give (any) ground" = refuse to yield or concede.'
      }
    ]
  }
];

export const PART2_START_CUE: string = speakingMonologues.part2StartCue;
export const EXAMINER_CHECKIN_LINES: string[] = speakingMonologues.examinerCheckInLines;
export const SPEAKING_TESTS: SpeakingTest[] = speakingMonologues.speakingTests as SpeakingTest[];

export const SPEAKING_TEST: SpeakingTest = SPEAKING_TESTS[0];

export function rawRatioToBand(correct: number, total: number): number {
  if (total <= 0) return 0;
  const pct = correct / total;
  if (pct >= 0.96) return 9.0;
  if (pct >= 0.88) return 8.5;
  if (pct >= 0.8) return 8.0;
  if (pct >= 0.72) return 7.5;
  if (pct >= 0.63) return 7.0;
  if (pct >= 0.54) return 6.5;
  if (pct >= 0.45) return 6.0;
  if (pct >= 0.35) return 5.5;
  if (pct >= 0.25) return 5.0;
  return 4.5;
}

export interface WritingRubricResult {
  overall: number;
  qualityRatio: number;
  ta: number;
  cc: number;
  lr: number;
  gra: number;
  words: number;
  paragraphs: number;
  sentences: number;
  notes: string[];
}

export function evaluateWritingRubric(text: string, minWords: number, isTask1: boolean): WritingRubricResult {
  const cleaned = text.trim();
  const wordsArr = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
  const words = wordsArr.length;
  const paragraphs = cleaned ? cleaned.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length : 0;
  const sentences = cleaned ? cleaned.split(/[.!?]+/).filter((s) => s.trim().length > 3).length : 0;

  const lowerWords = wordsArr.map((w) => w.toLowerCase().replace(/[^a-z'-]/g, '')).filter(Boolean);
  const uniqueWords = new Set(lowerWords);
  const ttr = lowerWords.length > 0 ? uniqueWords.size / lowerWords.length : 0;
  const longWords = lowerWords.filter((w) => w.length >= 7).length;
  const longRatio = lowerWords.length > 0 ? longWords / lowerWords.length : 0;

  const cohesiveMarkers = [
    'however', 'moreover', 'furthermore', 'consequently', 'meanwhile', 'whereas',
    'although', 'despite', 'overall', 'in contrast', 'for example', 'therefore', 'nevertheless'
  ];
  const lowerFull = cleaned.toLowerCase();
  const markerHits = cohesiveMarkers.filter((m) => lowerFull.includes(m)).length;

  const complexMarkers = ['which', 'although', 'whereas', 'because', 'while', 'despite', 'whose', 'unless'];
  const complexHits = complexMarkers.filter((m) => new RegExp(`\\b${m}\\b`).test(lowerFull)).length;

  const roundHalf = (n: number) => Math.min(9.0, Math.max(4.0, Math.round(n * 2) / 2));

  // Task Achievement / Response
  let ta = 5.0;
  if (words >= minWords) ta += 1.5;
  else if (words >= minWords * 0.75) ta += 0.5;
  if (isTask1 && /overall|summary|trend|increase|rose|grew|highest|lowest/.test(lowerFull)) ta += 1.0;
  if (!isTask1 && paragraphs >= 4) ta += 1.0;
  if (words >= minWords + 45) ta += 0.5;

  // Coherence & Cohesion
  let cc = 5.0;
  if (paragraphs >= 3) cc += 1.0;
  if (paragraphs >= 4) cc += 0.5;
  cc += Math.min(1.5, markerHits * 0.4);

  // Lexical Resource
  let lr = 5.0;
  if (ttr >= 0.48) lr += 1.0;
  if (ttr >= 0.58) lr += 0.5;
  if (longRatio >= 0.22) lr += 1.0;
  if (longRatio >= 0.30) lr += 0.5;

  // Grammatical Range & Accuracy
  const avgSentLen = sentences > 0 ? words / sentences : 0;
  let gra = 5.0;
  if (avgSentLen >= 13 && avgSentLen <= 26) gra += 1.0;
  gra += Math.min(1.5, complexHits * 0.45);
  if (sentences >= 8) gra += 0.5;

  ta = roundHalf(ta);
  cc = roundHalf(cc);
  lr = roundHalf(lr);
  gra = roundHalf(gra);
  const overall = roundHalf((ta + cc + lr + gra) / 4);

  const notes: string[] = [];
  if (words < minWords) {
    notes.push(`Word count (${words}) is below the official ${minWords}-word floor—expand supporting points to avoid a Task penalty.`);
  } else {
    notes.push(`Clears the ${minWords}-word requirement cleanly (${words} words across ${paragraphs} paragraph${paragraphs === 1 ? '' : 's'}).`);
  }
  if (isTask1 && !/overall|trend|generally/.test(lowerFull)) {
    notes.push('Add an explicit overview paragraph ("Overall, ...") summarizing the main trends without raw numbers to unlock Band 7+ TA.');
  }
  if (paragraphs < 3) {
    notes.push('Split your response into 3–4 clear paragraphs separated by blank lines so each main idea has a clear topic sentence.');
  }
  if (markerHits < 2) {
    notes.push('Strengthen Coherence & Cohesion by integrating precise contrast and consequence linkers (whereas, consequently, however).');
  }
  if (complexHits < 2) {
    notes.push('Mix subordinate clauses (although, which, whereas) with concise simple sentences to elevate Grammatical Range.');
  }

  const qualityRatio = Math.max(0.35, Math.min(0.98, ((ta + cc + lr + gra) / 4) / 9.0));

  return { overall, qualityRatio, ta, cc, lr, gra, words, paragraphs, sentences, notes };
}

export interface SpeakingRubricResult {
  hasSpeech: boolean;
  overall: number | null;
  qualityRatio: number | null;
  fc: number | null;
  lr: number | null;
  gra: number | null;
  pron: number | null;
  totalWords: number;
  turnsAnswered: number;
  notes: string[];
}

export function evaluateSpeakingRubric(
  responses: Record<number, string>,
  totalTurns: number
): SpeakingRubricResult {
  const entries = Object.values(responses).map((s) => s.trim()).filter(Boolean);
  const turnsAnswered = entries.length;
  const fullText = entries.join(' ');
  const wordsArr = fullText ? fullText.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)) : [];
  const totalWords = wordsArr.length;

  if (turnsAnswered === 0 || totalWords === 0) {
    return {
      hasSpeech: false,
      overall: null,
      qualityRatio: null,
      fc: null,
      lr: null,
      gra: null,
      pron: null,
      totalWords: 0,
      turnsAnswered: 0,
      notes: [
        `No speech was registered across ${totalTurns} stage${totalTurns === 1 ? '' : 's'} (0 words captured).`,
        'Overall Speaking Band and criterion scores are left as N/A instead of estimating without captured audio.',
        'Check your microphone input and browser permission, then run the mock interview again.',
      ],
    };
  }

  const uniqueRatio = new Set(wordsArr.map((w) => w.toLowerCase().replace(/[^a-z']/g, ''))).size / totalWords;
  const part2Words = (responses[2] || '').trim().split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;

  const roundHalf = (n: number) => Math.min(9.0, Math.max(4.0, Math.round(n * 2) / 2));

  let fc = 4.5 + Math.min(2.5, (turnsAnswered / Math.max(1, totalTurns)) * 2.0);
  if (part2Words >= 120) fc += 1.0;
  else if (part2Words >= 65) fc += 0.5;
  if (totalWords < 35) fc = Math.min(fc, 4.5);

  let lr = 4.5 + (uniqueRatio >= 0.45 ? 1.0 : 0.5) + (totalWords >= 220 ? 1.5 : totalWords >= 90 ? 1.0 : 0.5);
  let gra = 5.0 + (/\b(although|however|whereas|because|which|would have|used to)\b/i.test(fullText) ? 1.5 : 0.5) + (totalWords >= 120 ? 0.5 : 0);
  let pron = 5.0 + (turnsAnswered >= 4 ? 1.5 : turnsAnswered >= 2 ? 1.0 : 0.5) + (totalWords >= 180 ? 0.5 : 0);

  fc = roundHalf(fc);
  lr = roundHalf(lr);
  gra = roundHalf(gra);
  pron = roundHalf(pron);
  const overall = roundHalf((fc + lr + gra + pron) / 4);

  const notes: string[] = [
    `Answered ${turnsAnswered}/${totalTurns} examiner prompts (${totalWords} words captured).`,
    part2Words < 110
      ? `Part 2 long turn captured ${part2Words} words—aim for 150–220 words across the full 2 minutes using your 1-minute prep bullets.`
      : `Solid Part 2 long-turn development (${part2Words} words) covering the cue card cleanly.`,
    'In Part 3, frame each answer with a direct claim, a societal example, and a contrasting viewpoint to push Fluency & Lexical Resource toward Band 8.0.'
  ];

  const qualityRatio = Math.max(0.35, Math.min(0.98, ((fc + lr + gra + pron) / 4) / 9.0));

  return { hasSpeech: true, overall, qualityRatio, fc, lr, gra, pron, totalWords, turnsAnswered, notes };
}

export const SKILL_META: Record<SkillId, { label: string; route: string; color: string; timing: string }> = {
  reading: { label: 'Reading', route: 'app/reading', color: '#D873B3', timing: '60m · Split-Pane' },
  listening: { label: 'Listening', route: 'app/listening', color: '#2BA676', timing: '30m · Audio' },
  writing: { label: 'Writing', route: 'app/writing', color: '#A98BF7', timing: '60m · 2 Tasks' },
  speaking: { label: 'Speaking', route: 'app/speaking', color: '#2370E8', timing: '11–14m · Examiner' },
};
