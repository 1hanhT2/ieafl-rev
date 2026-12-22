import type { SkillId } from './firebase';
import type { ExamId } from './examScoring';
import type { WritingChartSpec } from './charts';
import { WRITING_CHART_PRESETS } from './charts';
import type { SentenceTransformItem } from './sentenceTransform';
import type { ExamSectionBlock } from './examTemplates';
import type { TextNativeListeningPart } from './textNativeListening';
import speakingMonologues from './speakingMonologues.json';
import { collections, transcribed, tests as deferredTests } from 'virtual:ieafl-practice-collections';
import roadNecListening from './data/roadNecListening.json';
import cambridgeSpeakingWriting from './data/cambridgeSpeakingWriting.json';
import extraCamSpeaking from './data/extraCamSpeaking.json';
import { camTests, necSpeaking, paperListening, paperReading, paperWriting } from './fullPapers';
import { hsgqgSpeakingTests } from './papers/nec';

const { recentIeltsActuals, olympic2023Papers, necMockPapers, necMockPapers2, hsg2024Papers,
  dhbbMorePapers, addedHsgPapers, dtqgPapers } = collections;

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
  acceptedAnswers?: string[];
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
  passage?: string;
  paperPages?: string[];
  textNative?: TextNativeListeningPart;
  id: string;
  shortLabel: string;
  title: string;
  instructions: string;
  cues: ListeningCue[];
  questions: ListeningQuestion[];
}

export interface ListeningTest {
  transcriptPages?: string[];
  id: string;
  examId: ExamId;
  sectionKey: string;
  isMock?: boolean;
  source: string;
  partLabel: string;
  title: string;
  instructions: string;
  durationSec: number;
  audioFile?: string;
  audioUrl?: string;
  cues: ListeningCue[];
  questions: ListeningQuestion[];
  sections?: ListeningSectionBlock[];
}

export interface WritingTableData {
  title?: string;
  caption?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  note?: string;
}

export interface WritingTaskBlock {
  paperPages?: string[];
  id: string;
  shortLabel: string;
  title: string;
  task: 'task1' | 'task2';
  minWords: number;
  prompt: string;
  sourcePassage?: string;
  chartSpec?: WritingChartSpec;
  charts?: WritingChartSpec[];
  tableData?: {
    caption: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  };
  tables?: WritingTableData[];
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
  charts?: WritingChartSpec[];
  transformItems?: SentenceTransformItem[];
  isCustomLocal?: boolean;
  tableData?: {
    caption: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  };
  tables?: WritingTableData[];
  tasks?: WritingTaskBlock[];
}

export interface SpeakingTurn {
  part: 1 | 2 | 3;
  partLabel?: string;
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
  ...paperReading,
  ...(recentIeltsActuals.readingTests as ReadingTest[]),
  ...(necMockPapers.readingTests as ReadingTest[]).map((t): ReadingTest => ({ ...t, examId: 'hsg' })),
  ...(necMockPapers2.readingTests as ReadingTest[]).map((t): ReadingTest => ({ ...t, examId: 'hsg' })),
  ...(hsg2024Papers.readingTests as ReadingTest[]),
  ...(dhbbMorePapers.readingTests as ReadingTest[]),
  ...(addedHsgPapers.readingTests as ReadingTest[]),
  ...(dtqgPapers.readingTests as ReadingTest[]),
  ...(olympic2023Papers.readingTests as ReadingTest[]),
  ...transcribed.flatMap(({ readingTests }) => readingTests),
];

export const LISTENING_TESTS: ListeningTest[] = [
  ...paperListening,
  ...roadNecListening.map(({ test, parts, seconds }): ListeningTest => {
    const id = `nec-road-${String(test).padStart(2, '0')}-l`;
    const sections = parts.map(({ start, instructions, questions, passage }, index): ListeningSectionBlock => {
      const time = `${Math.floor(start / 60)}:${String(start % 60).padStart(2, '0')}`;
      return {
        id: `${id}-p${index + 1}`, shortLabel: `Part ${index + 1}`,
        title: `Questions ${questions[0].num}–${questions[questions.length - 1].num} · ${time}`,
        instructions, passage, cues: [],
        questions: questions.map((q): ListeningQuestion => ({
          ...q, id: `${id}-q${q.num}`, type: 'options' in q && q.options ? 'mc' : 'completion',
          explanation: `Road to NEC · Test ${test}, Part ${index + 1} · Starts at ${time}`,
        })),
      };
    });
    return {
      id, examId: 'hsg', sectionKey: 'listening', isMock: true,
      title: 'Part A · Listening', source: `Road to NEC · Practice Test ${test}`,
      instructions: 'The four recordings play in sequence. Each part shows its start time.',
      partLabel: '4 parts · 25 questions', durationSec: Math.max(1800, seconds + 180),
      audioUrl: `/audio/${id}.m4a`, sections, cues: [], questions: sections.flatMap(s => s.questions),
    };
  }),
  ...(recentIeltsActuals.listeningTests as ListeningTest[]),
  ...((hsg2024Papers as { listeningTests?: ListeningTest[] }).listeningTests ?? []),
  ...(dhbbMorePapers.listeningTests as ListeningTest[]),
  ...(addedHsgPapers.listeningTests as ListeningTest[]),
  ...(dtqgPapers.listeningTests as ListeningTest[]),
  ...transcribed.flatMap((entry) => (entry as { listeningTests?: ListeningTest[] }).listeningTests ?? []),
];

export const WRITING_PROMPTS: WritingPrompt[] = [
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
  ...paperWriting,
  ...([
    ...necMockPapers.writingPrompts.map((w) => ({ ...w, examId: 'hsg' as const })),
    ...necMockPapers2.writingPrompts.map((w) => ({ ...w, examId: 'hsg' as const })),
    ...hsg2024Papers.writingPrompts,
    ...dhbbMorePapers.writingPrompts,
    ...addedHsgPapers.writingPrompts,
    ...dtqgPapers.writingPrompts,
    ...cambridgeSpeakingWriting.writingPrompts,
    ...olympic2023Papers.writingPrompts,
  ] as Array<WritingPrompt & { sections?: WritingTaskBlock[] }>).map((wp): WritingPrompt => {
    if (!wp.tasks && Array.isArray(wp.sections) && wp.sections.length > 0) {
      const { sections, ...rest } = wp;
      return { ...rest, tasks: sections };
    }
    return wp;
  }),
  ...transcribed.flatMap(({ writingPrompts }) => writingPrompts),
];

const pendingPracticeTests = new Map<string, Promise<void>>();
const loadedPracticeTests = new Set<string>();

export function getDeferredPracticeCount(id: string) {
  return deferredTests[id]?.count;
}

export function loadPracticeTest(id: string): Promise<void> | undefined {
  if (!Object.hasOwn(deferredTests, id) || loadedPracticeTests.has(id)) return;
  const pending = pendingPracticeTests.get(id);
  if (pending) return pending;
  const record = READING_TESTS.find(test => test.id === id) ??
    LISTENING_TESTS.find(test => test.id === id) ?? WRITING_PROMPTS.find(test => test.id === id);
  if (!record) return;
  const request = deferredTests[id].load().then(({ default: content }) => {
    Object.assign(record, content);
    loadedPracticeTests.add(id);
  }).finally(() => { pendingPracticeTests.delete(id); });
  pendingPracticeTests.set(id, request);
  return request;
}

export const PART2_START_CUE: string = speakingMonologues.part2StartCue;
export const EXAMINER_CHECKIN_LINES: string[] = speakingMonologues.examinerCheckInLines;
export const SPEAKING_TESTS: SpeakingTest[] = [
  ...[...cambridgeSpeakingWriting.speakingTests, ...extraCamSpeaking].map((test): SpeakingTest => {
    const paper = camTests.find(p => `${p.id}-s` === test.id);
    const turns = test.turns.map((turn): SpeakingTurn => ({
      ...turn,
      part: turn.partLabel.startsWith('Part 2') ? 2 : turn.partLabel.startsWith('Part 3') ? 3 : 1,
    }));
    const prompts = (items: string[], part: 1 | 3) => items.map((prompt, index): SpeakingTurn => ({
      part, prompt, label: `Part ${part} · Question ${index + 1}`,
      partLabel: part === 1 ? 'Part 1 · Introduction' : 'Part 3 · Discussion',
      speakSec: part === 1 ? 60 : 45,
    }));
    return {
      ...test, examId: 'ielts', sectionKey: 'speaking', examMode: 'ielts',
      turns: paper ? [...prompts(paper.interview, 1), ...turns.filter(t => t.part === 2), ...prompts(paper.discussion, 3)] : turns,
    };
  }),
  ...(speakingMonologues.speakingTests as SpeakingTest[]),
  necSpeaking,
  ...hsgqgSpeakingTests,
];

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
  gradedBy?: 'ai' | 'heuristic';
  aiModel?: string;
  aiError?: string;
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

  const notes: string[] = ['Automated heuristic estimates for practice. Official Writing scores require an examiner.'];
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

  return { overall, qualityRatio, ta, cc, lr, gra, words, paragraphs, sentences, notes, gradedBy: 'heuristic' };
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
  gradedBy?: 'ai' | 'heuristic';
  aiModel?: string;
  aiError?: string;
}

export function evaluateSpeakingRubric(
  responses: Record<number, string>,
  turns: readonly SpeakingTurn[] | number
): SpeakingRubricResult {
  const totalTurns = typeof turns === 'number' ? turns : turns.length;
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
        'Check your microphone input and browser permission, then run the interview again.',
      ],
      gradedBy: 'heuristic',
    };
  }

  const uniqueRatio = new Set(wordsArr.map((w) => w.toLowerCase().replace(/[^a-z']/g, ''))).size / totalWords;
  const findLongTurn = (testTurns: readonly SpeakingTurn[]) => testTurns.findIndex((turn) =>
    (turn.prepSec ?? 0) > 0 ||
    (turn.cueCardBullets?.length ?? 0) > 0 ||
    /part\s*2|long turn|monologue/i.test((turn.partLabel ?? '') + ' ' + turn.label)
  );
  // Older callers only supply a count. Use it when all matching tests agree.
  const longTurnIndexes = typeof turns === 'number'
    ? new Set(SPEAKING_TESTS.filter((test) => test.turns.length === turns).map((test) => findLongTurn(test.turns)))
    : new Set([findLongTurn(turns)]);
  const part2Index = longTurnIndexes.size === 1 ? [...longTurnIndexes][0] : -1;
  const part2Words = part2Index < 0
    ? 0
    : (responses[part2Index] || '').trim().split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;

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
    'Automated heuristic estimates based on the transcript. Official Speaking scores require an examiner.',
    'In Part 3, frame each answer with a direct claim, a societal example, and a contrasting viewpoint to push Fluency & Lexical Resource toward Band 8.0.'
  ];

  if (part2Index >= 0) {
    notes.push(part2Words < 110
      ? `Part 2 long turn captured ${part2Words} words—aim for 150–220 words across the full 2 minutes using your 1-minute prep bullets.`
      : `Solid Part 2 long-turn development (${part2Words} words) covering the cue card cleanly.`);
  }

  const qualityRatio = Math.max(0.35, Math.min(0.98, ((fc + lr + gra + pron) / 4) / 9.0));

  return { hasSpeech: true, overall, qualityRatio, fc, lr, gra, pron, totalWords, turnsAnswered, notes, gradedBy: 'heuristic' };
}

export const SKILL_META: Record<SkillId, { label: string; route: string; color: string; timing: string }> = {
  reading: { label: 'Reading', route: 'app/reading', color: '#D873B3', timing: '60m · Split-Pane' },
  listening: { label: 'Listening', route: 'app/listening', color: '#2BA676', timing: '30m · Audio' },
  writing: { label: 'Writing', route: 'app/writing', color: '#A98BF7', timing: '60m · 2 Tasks' },
  speaking: { label: 'Speaking', route: 'app/speaking', color: '#2370E8', timing: '11–14m · Examiner' },
};
