import type {
  ErrorCorrectionSection,
  ExamSectionBlock,
  GappedTextSection,
  InlineClozeSection,
  MultipleMatchingSection,
  ReadingSplitSection,
  WordFormPassageSection,
} from '../examTemplates';

export function buildNec25LgSections(): ExamSectionBlock[] {
  const part1: InlineClozeSection = {
    id: 'nec25-lex-p1',
    shortLabel: 'Part 1',
    title: 'Part 1 · Questions 26–35',
    instructions:
      'Read the passage below and decide which answer (A, B, C, or D) best fits each space.',
    template: 'inline-cloze',
    clozeMode: 'guided',
    passageTitle: 'Throwaway Plastic and the Oceans',
    passageParagraphs: [
      "Throwaway lifestyle took off in the second half of the 20th century. Disposable coffee cups, plastic stirrers, and plates {{nec25-lex-p1-q26}} in the bin 'improved' our lives. Global plastic production soared from 1.5 million tonnes in 1950 to nearly 200 million tonnes in 2002. Today, it has reached the 300 million tonne {{nec25-lex-p1-q27}}. Reports of ocean garbage patches suggest that much of that plastic eventually {{nec25-lex-p1-q28}} in our seas. Take a boat out far enough and you will witness bottles, toy figurines, roller balls from underarm {{nec25-lex-p1-q29}}, and thousands of plastic sandals all floating around in the sea. A project called The Ocean Cleanup has been testing floating platforms for collecting bigger bits of plastic, but they cannot deal with microplastics — the technical term for tiny pieces of plastic. They are so {{nec25-lex-p1-q30}} shredded by ocean currents that they are impossible to spot from a boat and are easily mistaken for food by sea creatures.",
      'A recent study by Marcus Eriksen, one of the co-founders of 5 Gyres, the organisation that studies plastic pollution in the seas, reports that at least five trillion pieces of plastic, altogether {{nec25-lex-p1-q31}} at over 268,000 tonnes, are floating around near the surface of the sea. An incredible 92% of the pieces are microplastics. According to Eriksen, we will have to live with what is already out there. "It is going to sink, it is going to get buried, it is going to {{nec25-lex-p1-q32}}," he says. "There is no efficient means to clean up 5 km down on the ocean floor." No one really knows {{nec25-lex-p1-q33}} damage all that stranded microplastic is doing, but the hope is that once it has mixed up with the sediment, it is {{nec25-lex-p1-q34}}. Yet the clouds of microplastics {{nec25-lex-p1-q35}} in the water column pose a problem. The debris is easy for marine life to swallow, but the gunk that the plastics collect — such as pollutants and bacteria — is also a threat.',
    ],
    items: [
      {
        id: 'nec25-lex-p1-q26',
        num: 26,
        options: [
          'A. having tossed',
          'B. which could toss',
          'C. can be tossed',
          'D. that could be tossed',
        ],
        answer: 'D. that could be tossed',
        acceptedAnswers: ['D'],
        explanation:
          'A passive relative clause ("that could be tossed in the bin") is needed to modify the disposable items.',
      },
      {
        id: 'nec25-lex-p1-q27',
        num: 27,
        options: ['A. mark', 'B. sign', 'C. limit', 'D. milestone'],
        answer: 'A. mark',
        acceptedAnswers: ['A'],
        explanation:
          '"Reach the X mark" is the idiomatic collocation for hitting a numerical level.',
      },
      {
        id: 'nec25-lex-p1-q28',
        num: 28,
        options: [
          'A. end up',
          'B. ends up',
          'C. must end up',
          'D. should be ended up',
        ],
        answer: 'B. ends up',
        acceptedAnswers: ['B'],
        explanation:
          'The uncountable subject "much of that plastic" takes the singular present verb "ends up".',
      },
      {
        id: 'nec25-lex-p1-q29',
        num: 29,
        options: [
          'A. antioxidants',
          'B. antiperspirants',
          'C. depressants',
          'D. decongestants',
        ],
        answer: 'B. antiperspirants',
        acceptedAnswers: ['B'],
        explanation:
          'Roll-on underarm products are called "antiperspirants", fitting "roller balls from underarm antiperspirants".',
      },
      {
        id: 'nec25-lex-p1-q30',
        num: 30,
        options: ['A. leanly', 'B. slightly', 'C. sparsely', 'D. finely'],
        answer: 'D. finely',
        acceptedAnswers: ['D'],
        explanation:
          '"Finely shredded" means cut or broken into extremely small pieces.',
      },
      {
        id: 'nec25-lex-p1-q31',
        num: 31,
        options: [
          'A. weighing in',
          'B. weighing up',
          'C. weighing out',
          'D. weighing down',
        ],
        answer: 'A. weighing in',
        acceptedAnswers: ['A'],
        explanation:
          '"Weigh in at + [weight]" is the phrasal verb meaning to have a measured weight of.',
      },
      {
        id: 'nec25-lex-p1-q32',
        num: 32,
        options: ['A. accentuate', 'B. fossilise', 'C. solidify', 'D. stagnate'],
        answer: 'B. fossilise',
        acceptedAnswers: ['B'],
        explanation:
          'Plastic that sinks and gets buried on the ocean floor will eventually "fossilise" in the sediment.',
      },
      {
        id: 'nec25-lex-p1-q33',
        num: 33,
        options: ['A. whose', 'B. that', 'C. what', 'D. how'],
        answer: 'C. what',
        acceptedAnswers: ['C'],
        explanation:
          '"What damage" functions as an interrogative determiner + noun introducing the embedded clause.',
      },
      {
        id: 'nec25-lex-p1-q34',
        num: 34,
        options: [
          'A. doing more of it',
          'B. making more of it',
          'C. doing less of it',
          'D. making fewer of it',
        ],
        answer: 'C. doing less of it',
        acceptedAnswers: ['C'],
        explanation:
          'The verb that collocates with "damage" is "do", and the hope is that buried plastic is "doing less of it".',
      },
      {
        id: 'nec25-lex-p1-q35',
        num: 35,
        options: ['A. twirling', 'B. twisting', 'C. swivelling', 'D. swirling'],
        answer: 'D. swirling',
        acceptedAnswers: ['D'],
        explanation:
          '"Swirling" describes particles or clouds moving around in a circular pattern in water.',
      },
    ],
  };

  const part2: WordFormPassageSection = {
    id: 'nec25-lex-p2',
    shortLabel: 'Part 2',
    title: 'Part 2 · Questions 36–40',
    instructions:
      'Read the passage, then fill in each numbered space with the correct form of a word from the box. There are FOUR words that you do not need to use. Example: (0) remarkable (from REMARK).',
    template: 'word-form-passage',
    passageTitle: 'Gifted Students in the Classroom',
    wordBank: ['EDGE', 'SHARP', 'ENGAGE', 'STIMULATE', 'REMARK', 'DELIGHT', 'INTEND', 'DELIBERATE', 'CONNECT', 'SEPARATE'],
    passageParagraphs: [
      'Gifted students often display (0) remarkable cognitive abilities, problem-solving skills, and creativity long before their peers. Yet, these attributes can become a {{nec25-lex-p2-q36}} sword in the classroom, where the pace and difficulty of standard curricula fail to engage them. Left unchallenged, gifted students may {{nec25-lex-p2-q37}} entirely, resorting to disruptive behaviour or, worse, developing a disinterest in academic work altogether. This is why many parents and educators argue that specialised programmes, offering intellectual {{nec25-lex-p2-q38}} and a platform for growth, are crucial for these students to truly thrive.',
      'However, critics warn of the risks posed by isolating gifted students in exclusive programmes. While these students might find a sanctuary for their intellectual pursuits, they could also face the {{nec25-lex-p2-q39}} consequence of social alienation. Gifted students may struggle to find peers who share their interests, leading to feelings of isolation or emotional {{nec25-lex-p2-q40}}. Some believe that keeping them within mainstream classrooms, where they can interact with a broader range of students, not only encourages social integration but also nurtures their emotional intelligence alongside academic skills.',
    ],
    items: [
      {
        id: 'nec25-lex-p2-q36',
        num: 36,
        rootWord: 'EDGE',
        answer: 'double-edged',
        explanation:
          'The fixed idiom is "a double-edged sword" — something with both advantages and disadvantages.',
      },
      {
        id: 'nec25-lex-p2-q37',
        num: 37,
        rootWord: 'ENGAGE',
        answer: 'disengage',
        explanation:
          'After "may", a bare infinitive is required; "disengage" means to withdraw interest or participation.',
      },
      {
        id: 'nec25-lex-p2-q38',
        num: 38,
        rootWord: 'STIMULATE',
        answer: 'stimulation',
        explanation:
          'Following the adjective "intellectual", the noun form "stimulation" is required.',
      },
      {
        id: 'nec25-lex-p2-q39',
        num: 39,
        rootWord: 'INTEND',
        answer: 'unintended',
        explanation:
          'Critics warn of an accidental, undesirable result: an "unintended consequence".',
      },
      {
        id: 'nec25-lex-p2-q40',
        num: 40,
        rootWord: 'CONNECT',
        answer: 'disconnection',
        explanation:
          'Paired with "isolation" after "emotional", the negative noun "disconnection" fits the meaning.',
      },
    ],
  };

  const part3: ErrorCorrectionSection = {
    id: 'nec25-correct',
    shortLabel: 'Part 3',
    title: 'Part 3 · Questions 41–45',
    instructions:
      'The passage below contains FIVE grammatical mistakes. Identify the line number, the mistaken word, and its corrected form in any order. Example (Line 1): "has" → "have" (already corrected in the text below).',
    template: 'error-correction',
    passageTitle: 'Metaphysics and Mathematics',
    lines: [
      {
        lineNum: 1,
        text: 'Metaphysics and mathematics have crossed paths many times in history, and at various angles and energies',
      },
      {
        lineNum: 2,
        text: '– often, but not exclusive, to their mutual benefit. In ancient civilisations, both arts were remote to commoners, and',
      },
      {
        lineNum: 3,
        text: 'were often practised together in sacred temples. But today their spheres have become separate, one dedicated to',
      },
      {
        lineNum: 4,
        text: 'persuading human subjects, another to revealing truths.',
      },
      {
        lineNum: 5,
        text: 'The Babylonians were among the first to learn the instrumental value of mathematics. They used it to',
      },
      {
        lineNum: 6,
        text: 'calculate the quantities of bricks required to construct edifices, and to predict the seasons and other astronomical',
      },
      {
        lineNum: 7,
        text: 'occurrence. But because they regarded the celestial bodies as divine, mathematics came to be regarded also as an',
      },
      {
        lineNum: 8,
        text: 'instrument of worship. Likewise, the Egyptians employed geometrical methods to construct the pyramids, and to align',
      },
      {
        lineNum: 9,
        text: 'them with the sacred heavens. Reciprocally, the gods could use mathematics to communicate with believers,',
      },
      {
        lineNum: 10,
        text: 'confound them to set their minds properly, or so thought Plato in interpreting the oracle’s demand that the Delians',
      },
      {
        lineNum: 11,
        text: 'double the volume of his altar, a task beyond Greek mathematicians.',
      },
    ],
    keys: [
      {
        id: 'nec25-correct-q41',
        num: 41,
        lineNum: 2,
        mistake: 'exclusive',
        correction: 'exclusively',
        explanation:
          'An adverb ("exclusively") is required to modify the prepositional phrase "to their mutual benefit".',
      },
      {
        id: 'nec25-correct-q42',
        num: 42,
        lineNum: 4,
        mistake: 'another',
        correction: 'the other',
        explanation:
          'When referring to the second of two specified items ("one ... the other"), use "the other" rather than "another".',
      },
      {
        id: 'nec25-correct-q43',
        num: 43,
        lineNum: 7,
        mistake: 'occurrence',
        correction: 'occurrences',
        explanation:
          'After "other" with a countable noun, the plural form "occurrences" is required (parallel to "seasons").',
      },
      {
        id: 'nec25-correct-q44',
        num: 44,
        lineNum: 10,
        mistake: 'confound',
        correction: 'confounding',
        explanation:
          'A present participle ("confounding") is needed to introduce the participial phrase explaining how the gods used mathematics.',
      },
      {
        id: 'nec25-correct-q45',
        num: 45,
        lineNum: 11,
        mistake: 'his',
        correction: 'their',
        explanation:
          'The official key gives "their", but "his altar" refers to Apollo; the proposed correction is therefore disputed.',
      },
    ],
  };

  return [part1, part2, part3];
}

export function buildNec25ReadingSections(): ExamSectionBlock[] {
  const part1: InlineClozeSection = {
    id: 'nec25-r1',
    shortLabel: 'Part 1',
    title: 'Part 1 · Questions 46–55',
    instructions: 'Fill each numbered space (46–55) with ONE suitable word.',
    template: 'inline-cloze',
    clozeMode: 'open',
    passageTitle: 'The History of the Smile',
    passageParagraphs: [
      "Smiles make us smile. They are {{nec25-r1-q46}}: a smile can be passed from one person to another. We are certain we understand what a smile means. It's an {{nec25-r1-q47}} of happiness or pleasure, easy to spot and easy to understand, and it charms us. People seem at their {{nec25-r1-q48}} natural and spontaneous when they smile — we all know what a forced smile looks like. We smile automatically when someone points a camera at us; it's a social and cultural reflex, and what we {{nec25-r1-q49}} of a picture portrait. Yet the smile, like everything else, has a history. If you walk around any art gallery and look at the portraits, you'll find very {{nec25-r1-q50}} genuine smiles. The same is true of early photograph portraits. They were, it seems, unfashionable for a long period in the history of portraiture.",
      'Physically, a smile {{nec25-r1-q51}} is not complex — it comes when we contract the zygomatic major, a muscle in the face — but the meaning of smiles changes with the mood of the times, and can even be different for men and women in the {{nec25-r1-q52}} culture. Still walking around the gallery, you will find more smirks than smiles. One reason for this may be that with a smile, what you see is what you get, a frozen moment of happy unselfconsciousness, and {{nec25-r1-q53}} a smirk allows for several interpretations — condescension, flirtatiousness, boredom, and so on — in other words, it is more {{nec25-r1-q54}} and forces a longer and deeper engagement with the painting from the {{nec25-r1-q55}}.',
    ],
    items: [
      {
        id: 'nec25-r1-q46',
        num: 46,
        answer: 'infectious',
        acceptedAnswers: ['contagious'],
        explanation:
          'Explained immediately after the colon: "a smile can be passed from one person to another".',
      },
      {
        id: 'nec25-r1-q47',
        num: 47,
        answer: 'expression',
        explanation:
          'The article "an" before "of happiness or pleasure" calls for "expression".',
      },
      {
        id: 'nec25-r1-q48',
        num: 48,
        answer: 'most',
        explanation:
          'Superlative construction: "at their most natural and spontaneous".',
      },
      {
        id: 'nec25-r1-q49',
        num: 49,
        answer: 'expect',
        explanation:
          'Collocation "what we expect of a picture portrait" describes a familiar convention.',
      },
      {
        id: 'nec25-r1-q50',
        num: 50,
        answer: 'few',
        explanation:
          '"Very few" modifies the countable plural noun "genuine smiles" to contrast with the next sentence.',
      },
      {
        id: 'nec25-r1-q51',
        num: 51,
        answer: 'itself',
        explanation:
          'Reflexive pronoun for emphasis: "a smile itself is not complex", contrasted with its changing cultural meaning.',
      },
      {
        id: 'nec25-r1-q52',
        num: 52,
        answer: 'same',
        explanation:
          '"In the same culture" underscores that meaning varies by gender even within one culture.',
      },
      {
        id: 'nec25-r1-q53',
        num: 53,
        answer: 'that',
        explanation:
          'Parallel complementizer with "that with a smile... and that a smirk allows for several interpretations".',
      },
      {
        id: 'nec25-r1-q54',
        num: 54,
        answer: 'ambiguous',
        explanation:
          'Restates "allows for several interpretations — condescension, flirtatiousness, boredom, and so on".',
      },
      {
        id: 'nec25-r1-q55',
        num: 55,
        answer: 'viewer',
        acceptedAnswers: ['viewers'],
        explanation:
          'The person engaging with a painting in a gallery is the "viewer" (or "viewers").',
      },
    ],
  };

  const part2: ReadingSplitSection = {
    id: 'nec25-r2',
    shortLabel: 'Part 2',
    title: 'Part 2 · Questions 56–69',
    instructions:
      'Q56–61: True / False / Not Given. Q62–69: Complete the summary using NO MORE THAN THREE WORDS taken from the passage.',
    template: 'reading-split',
    passageTitle: 'THE REINVENTION OF A BRAND',
    paragraphs: [
      {
        label: '1',
        text: "Almost everyone knows what Lego is and has probably played with it at some point in their lives. Since the company's foundation in 1932, millions have been delighted by the interlocking bricks that can unleash the creative ideas lurking inside us, adults and children alike. Part of the attraction is in the attention to detail, which of course the customer is largely unaware of. The Danish creator, Ole Kirk Christiansen, was meticulous about 'doing things right', which is one of the reasons why this popular toy has stood the test of time.",
      },
      {
        label: '2',
        text: "However, this hasn't always been the case. Despite its huge success during the 1970s and 1980s, by the beginning of the twenty-first century, the company's fortunes were looking decidedly precarious. It was in debt to the tune of $800 million, and sales were in fast decline. What had seemed inconceivable throughout the company's history, a total and utter collapse was beginning to look like reality. What led to this unfortunate state was a series of bad decisions based on advice given by external business consultants. At this time, product diversity and business expansion were very much in fashion in all sorts of different industries and so The Lego Group had started to move into various sectors that lay well outside its expertise. It had created theme parks, and clothes and jewellery for girls, none of which were creating significant revenues so it was clearly time to get back to basics and rethink their product strategy.",
      },
      {
        label: '3',
        text: "In order to do this, the newly appointed CEO set about rebuilding the organisation. Business operations were streamlined, and many things were scaled back such as staff and the product ranges. In addition, the company sold all the extras that were not a core part of the business, which meant that it was able to return to its roots. This renewed focus chimed well with the company's motto, created by the founder, Christiansen, and which is carved into a plaque at the Lego Museum in Billund in Denmark: 'Only the best is good enough'. This idea of focusing on strengths and not expanding into unknown areas is a key feature of the thinking in Danish business culture, and the mentality of The Lego Group is that the company is about engineering good-quality products for play, and they should not stray from this focus.",
      },
      {
        label: '4',
        text: "By returning to the original ethos, the company was able to put emphasis on renewed energy in the brand and become financially stable. Over a decade later the results were clear to see, and they were extremely positive. In 2017 the company was voted the number one toy brand in many countries. It reported sales of over £600 million that year, and the turnaround was seen as amazing, one of the most impressive success stories in commercial history. The change in the company's fortunes has been analysed extensively by business experts fascinated by such a momentous financial turnaround ever since. Countless books have been written about it and many other large brands have analysed The Lego Group's approach to see how it can help their businesses. One of the fundamental approaches taken by the Danish company is based on forging partnerships that allow collaboration on innovative projects while at the same time remaining true to their principles of doing what they do best.",
      },
      {
        label: '5',
        text: "In recent years The Lego Group has worked with quite a diverse set of companies in order to innovate, and an example of this is the collaboration with Lucasfilm, the production company behind the Star Wars films. In 1999 the Lego Star Wars franchise was launched at a toy fair in New York and it became instantly popular. The partnership worked well for both companies and paved the way for further innovative Lego Group partnerships. One of the most successful of these was with NASA, the American space agency. The two organisations participated in a robotics competition during the 1990s, which was a big hit among the participants and the organisations' relationship has remained strong ever since. This is partly because The Lego Group is deeply interested in how children play and learn, and also because NASA has a long history of being involved in educational projects for young people. Both want to encourage children to develop an interest in science and engineering through fun.",
      },
      {
        label: '6',
        text: "A team from The Lego Group travels extensively and engages with children and parents to develop a better understanding of what kinds of toys children like and dislike. By observing children interacting with toys and each other, the company can target its products more effectively, which is how the team learned more about marketing to girls, a sector that had previously eluded them. The Lego Group has never targeted its products on just one gender. However, historically, its popularity has been overwhelmingly enjoyed by boys. They love the mini figures of people and don't much care how realistic they are. Girls, on the other hand, need to be able to identify with model people. Apparently, this does not happen with the traditional figures, which is why, after several years of market research, a set of figures aimed at girls was developed.",
      },
      {
        label: '7',
        text: "The company became extremely successful and sales skyrocketed in a short space of time. This attention to detail shows how serious The Lego Group is about understanding play. In fact, the company thinks that it is important enough to have set up a sister company to study child development as well as partnering with the children's charity UNICEF and financing the first Professor of Play at Cambridge University in the UK. Focusing on what customers like and want has proven to be useful in a variety of ways. In what could be called one of the first attempts at crowd sourcing, The Lego Group got its fans and customers to vote on designs and even suggest ideas for new products. Ideas that went on to be commissioned earned 1% of sales for the people that had suggested them — a great way to build customer engagement.",
      },
      {
        label: '8',
        text: "Innovation has been key to maintaining customers' interest, too, as can be seen in the Lego movies and the adult architecture range, and also in the new kids' social media platform, which allows children too young to partake in other social networking platforms to share their designs safely online. These extensions into cinema, adult play and technology seem to represent the final pieces of a huge jigsaw puzzle for a complete learning and creativity system by one company.",
      },
    ],
    ocrQuestionGroups: [
      {
        title: 'Questions 56–61',
        instructions: 'Decide whether each statement is TRUE, FALSE, or NOT GIVEN.',
        kind: 'tfng',
        lines: [],
        qNums: [56, 57, 58, 59, 60, 61],
      },
      {
        title: 'Questions 62–69',
        instructions:
          'Complete the summary using NO MORE THAN THREE WORDS taken from the passage.',
        kind: 'notes',
        lines: [
          'Founded in 1932, The Lego Group has made a name for itself with its toys of 62, which have aroused creativity of customers of all ages.',
          'Having come to grief due to being ill-advised by external consultants, the company started to recover by going back to its 63 of focusing on what it does best rather than investing in 64.',
          'In recent years, The Lego Group has developed its products through 65 — the results of the extensive collaboration between the company and a range of corporates.',
          'Furthermore, extensive market research allows the company not only to gain a further insight into what its customers 66 but also to learn how to target the products at girls, despite the enormous 67 it has already gained among boys.',
          'In its initiative of 68, the company also calls for new ideas from fans and customers and offers incentives to the chosen ones.',
          'Also, customers who are too young can now securely 69 via a platform exclusively set up for them by the company.',
        ],
        qNums: [62, 63, 64, 65, 66, 67, 68, 69],
      },
    ],
    questions: [
      {
        id: 'nec25-r2-q56',
        num: 56,
        type: 'tfng',
        prompt:
          "The company's meticulously designed toys are in customers' favour, which explains why its products enjoy lasting popularity.",
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        acceptedAnswers: ['F'],
        evidenceParagraph: '1',
        explanation:
          'The official key gives FALSE. Paragraph 1 says customers are largely unaware of the attention to detail, rather than consciously favouring it.',
      },
      {
        id: 'nec25-r2-q57',
        num: 57,
        type: 'tfng',
        prompt:
          "The company's failure at the beginning of the 21st century stemmed from its attempt to keep up with the contemporary business trend.",
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'TRUE',
        acceptedAnswers: ['T'],
        evidenceParagraph: '2',
        explanation:
          'Paragraph 2 states product diversity and expansion were "very much in fashion", which led Lego into sectors outside its expertise.',
      },
      {
        id: 'nec25-r2-q58',
        num: 58,
        type: 'tfng',
        prompt:
          "When creating the company's motto, The Lego Group founder, Christiansen, was inspired by the Danish business mindset.",
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        acceptedAnswers: ['NG'],
        evidenceParagraph: '3',
        explanation:
          'Paragraph 3 says the renewed focus "chimed well with" both the motto and Danish business culture, without stating Christiansen was inspired by it.',
      },
      {
        id: 'nec25-r2-q59',
        num: 59,
        type: 'tfng',
        prompt:
          'The amazing financial turnaround of the company has benefited many other large brands, serving as a typical case of analysis for commercial success.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        acceptedAnswers: ['NG'],
        evidenceParagraph: '4',
        explanation:
          'Other large brands analysed Lego’s approach "to see how it can help their businesses", but whether it actually benefited them is not stated.',
      },
      {
        id: 'nec25-r2-q60',
        num: 60,
        type: 'tfng',
        prompt:
          'Both The Lego Group and NASA have a long history of being engaged in educational activities for children.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        acceptedAnswers: ['NG'],
        evidenceParagraph: '5',
        explanation:
          'Only NASA is explicitly described as having "a long history of being involved in educational projects for young people".',
      },
      {
        id: 'nec25-r2-q61',
        num: 61,
        type: 'tfng',
        prompt:
          "Part of the market's preference for Lego figures that are miniatures of real people has prompted the company to develop an unconventional Lego set.",
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'TRUE',
        acceptedAnswers: ['T'],
        evidenceParagraph: '6',
        explanation:
          'Girls needed to identify with realistic model people, which led Lego to develop a new set of figures aimed at girls.',
      },
      {
        id: 'nec25-r2-q62',
        num: 62,
        type: 'completion',
        prompt:
          'Founded in 1932, The Lego Group has made a name for itself with its toys of ______ , which have aroused creativity of customers of all ages.',
        answer: 'interlocking bricks',
        evidenceParagraph: '1',
        explanation: 'Paragraph 1: "delighted by the interlocking bricks".',
      },
      {
        id: 'nec25-r2-q63',
        num: 63,
        type: 'completion',
        prompt:
          'The company started to recover by going back to its ______ of focusing on what it does best.',
        answer: 'original ethos',
        evidenceParagraph: '4',
        explanation: 'Paragraph 4: "By returning to the original ethos...".',
      },
      {
        id: 'nec25-r2-q64',
        num: 64,
        type: 'completion',
        prompt: '...rather than investing in ______ .',
        answer: 'unknown areas',
        evidenceParagraph: '3',
        explanation:
          'Paragraph 3: "focusing on strengths and not expanding into unknown areas".',
      },
      {
        id: 'nec25-r2-q65',
        num: 65,
        type: 'completion',
        prompt:
          'In recent years, The Lego Group has developed its products through ______ — the results of the extensive collaboration between the company and a range of corporates.',
        answer: 'innovative projects',
        evidenceParagraph: '4',
        explanation:
          'Paragraph 4: "forging partnerships that allow collaboration on innovative projects".',
      },
      {
        id: 'nec25-r2-q66',
        num: 66,
        type: 'completion',
        prompt:
          '...gain a further insight into what its customers ______ ...',
        answer: 'like and dislike',
        evidenceParagraph: '6',
        explanation:
          'Paragraph 6: "develop a better understanding of what kinds of toys children like and dislike".',
      },
      {
        id: 'nec25-r2-q67',
        num: 67,
        type: 'completion',
        prompt:
          '...despite the enormous ______ it has already gained among boys.',
        answer: 'popularity',
        evidenceParagraph: '6',
        explanation:
          'Paragraph 6: "historically, its popularity has been overwhelmingly enjoyed by boys".',
      },
      {
        id: 'nec25-r2-q68',
        num: 68,
        type: 'completion',
        prompt:
          'In its initiative of ______ , the company also calls for new ideas from fans and customers.',
        answer: 'crowd sourcing',
        acceptedAnswers: ['crowdsourcing'],
        evidenceParagraph: '7',
        explanation:
          'Paragraph 7: "one of the first attempts at crowd sourcing".',
      },
      {
        id: 'nec25-r2-q69',
        num: 69,
        type: 'completion',
        prompt:
          'Customers who are too young can now securely ______ via a platform exclusively set up for them.',
        answer: 'share their designs',
        evidenceParagraph: '8',
        explanation:
          'Paragraph 8: "to share their designs safely online".',
      },
    ],
  };

  const part3: GappedTextSection = {
    id: 'nec25-r3',
    shortLabel: 'Part 3',
    title: 'Part 3 · Questions 70–75',
    instructions:
      'Six paragraphs have been removed. Choose from paragraphs A–G the one which fits each gap (70–75). There is ONE extra paragraph which you do not need to use.',
    template: 'gapped-text',
    articleTitle: 'LIVING WITH ARTIFICIAL INTELLIGENCE',
    articleSubtitle:
      'Powerful artificial intelligence (AI) needs to be reliably aligned with human values, but does this mean AI will eventually have to police those values?',
    segments: [
      {
        kind: 'paragraph',
        text: "This has been the decade of AI, with one astonishing feat after another. A chess-playing AI that can defeat not only all human chess players, but also all previous human-programmed chess machines, after learning the game in just four hours? That's yesterday's news, what's next?",
      },
      { kind: 'gap', slotId: 'nec25-r3-q70' },
      {
        kind: 'paragraph',
        text: "If so, there's little reason to think it will stop there. Machines will be free of many of the physical constraints on human intelligence. Our brains run at slow biochemical processing speeds on the power of a light bulb, and their size is restricted by the dimensions of the human birth canal. It is remarkable what they accomplish, given these handicaps. But they may be as far from the physical limits of thought as our eyes are from the incredibly powerful Webb Space Telescope.",
      },
      { kind: 'gap', slotId: 'nec25-r3-q71' },
      {
        kind: 'paragraph',
        text: "But the more powerful AI becomes, the more important it will be to specify its goals with great care. Folklore is full of tales of people who ask for the wrong thing, with disastrous consequences — King Midas, for example, might have wished that everything he touched turned to gold, but didn't really intend this to apply to his breakfast. So, we need to create powerful AI machines that are 'human-friendly' — that have goals reliably aligned with our own values. One thing that makes this task difficult is that we are far from reliably human-friendly ourselves. We do many terrible things to each other and to many other creatures with whom we share the planet. If superintelligent machines don't do a lot better than us, we'll be in deep trouble. We'll have powerful new intelligence amplifying the dark sides of our own fallible natures.",
      },
      { kind: 'gap', slotId: 'nec25-r3-q72' },
      {
        kind: 'paragraph',
        text: "However, there are two big problems with this utopian vision. One is how we get the machines started on the journey, the other is what it would mean to reach this destination. The 'getting started' problem is that we need to tell the machines what they're looking for with sufficient clarity that we can be confident they will find it — whatever 'it' actually turns out to be.",
      },
      { kind: 'gap', slotId: 'nec25-r3-q73' },
      {
        kind: 'paragraph',
        text: "As for the 'destination' problem, we might, by putting ourselves in the hands of these moral guides and gatekeepers, be sacrificing our own autonomy — an important part of what makes us human. Machines who are better than us at sticking to the moral high ground may be expected to discourage some of the lapses we presently take for granted. We might lose our freedom to discriminate in favour of our own communities, for example.",
      },
      { kind: 'gap', slotId: 'nec25-r3-q74' },
      {
        kind: 'paragraph',
        text: "These issues might seem far-fetched, but they are to some extent already here. AI already has some input into how resources are used in our National Health Service (NHS) here in the UK, for example. If it was given a greater role, it might do so much more efficiently than humans can manage, and act in the interests of taxpayers and those who use the health system. However, we'd be depriving some humans (e.g. senior doctors) of the control they presently enjoy. Since we'd want to ensure that people are treated equally and that policies are fair, the goals of AI would need to be specified correctly.",
      },
      { kind: 'gap', slotId: 'nec25-r3-q75' },
      {
        kind: 'paragraph',
        text: "Both general intelligence and moral reasoning are often thought to be uniquely human capacities. However, safety seems to require that we think of them as a package: if we are to give general intelligence to machines, we'll need to give them moral authority, too. And where exactly would that leave human beings? All the more reason to think about the destination now, and to be careful about what we wish for.",
      },
    ],
    slots: [
      {
        id: 'nec25-r3-q70',
        num: 70,
        answer: 'F',
        explanation:
          'F contrasts the chess feat ("narrow AI") with future AGI, which "If so, there’s little reason to think it will stop there" picks up.',
      },
      {
        id: 'nec25-r3-q71',
        num: 71,
        answer: 'C',
        explanation:
          '"These limits" in C refers back to "the physical limits of thought" at the end of the preceding paragraph.',
      },
      {
        id: 'nec25-r3-q72',
        num: 72,
        answer: 'B',
        explanation:
          'B proposes ethically superhuman machines steering us toward the moral high ground — the "utopian vision" mentioned next.',
      },
      {
        id: 'nec25-r3-q73',
        num: 73,
        answer: 'G',
        explanation:
          '"This won’t be easy" responds to the "getting started" problem of instructing machines clearly when humans themselves are conflicted.',
      },
      {
        id: 'nec25-r3-q74',
        num: 74,
        answer: 'A',
        explanation:
          'A picks up the idea of losing freedom to behave badly ("Loss of freedom to behave badly isn’t always a bad thing").',
      },
      {
        id: 'nec25-r3-q75',
        num: 75,
        answer: 'E',
        explanation:
          'E synthesises the NHS example into a broader call to point these new thinkers in the right direction before the concluding paragraph.',
      },
    ],
    bank: [
      {
        letter: 'A',
        text: "Loss of freedom to behave badly isn't always a bad thing, of course: denying ourselves the freedom to put children to work in factories, or to smoke in restaurants are signs of progress. But are we ready for ethical silicon police limiting our options? They might be so good at doing it that we won't notice them; but few of us are likely to welcome such a future.",
      },
      {
        letter: 'B',
        text: "For safety's sake, then, we want the machines to be ethically as well as cognitively superhuman. We want them to aim for the moral high ground, not for the troughs in which many of us spend some of our time. Luckily they'll be smart enough for the job. If there are routes to the moral high ground, they'll be better than us at finding them, and steering us in the right direction.",
      },
      {
        letter: 'C',
        text: 'Once machines are better than us at designing even smarter machines, progress towards these limits could accelerate. What would this mean for us? Could we ensure a safe and worthwhile coexistence with such machines? On the plus side, AI is already useful and profitable for many things, and super AI might be expected to be super useful and super profitable.',
      },
      {
        letter: 'D',
        text: 'We are creating a world where information takes forms and moves with speeds unimaginable just a few decades ago. Every gain in technology demands minds capable of accommodating the change, and the changed mind reshapes the world even more.',
      },
      {
        letter: 'E',
        text: 'We have a new powerful technology to deal with — itself, literally, a new way of thinking. For our own safety, we need to point these new thinkers in the right direction, and get them to act well for us. It is not yet clear whether this is possible, but if it is, it will require a cooperative spirit, and a willingness to set aside self-interest.',
      },
      {
        letter: 'F',
        text: 'True, these prodigious accomplishments are all in so-called narrow AI, where machines perform highly specialised tasks. But many experts believe this restriction is very temporary. By mid-century, we may have artificial general intelligence (AGI) — machines that can achieve human-level performance on the full range of tasks that we ourselves can tackle.',
      },
      {
        letter: 'G',
        text: "This won't be easy, given that we are tribal creatures and conflicted about the ideals ourselves. We often ignore the suffering of strangers, and even contribute to it, at least indirectly. How then, do we point machines in the direction of something better?",
      },
    ],
  };

  const part4: ReadingSplitSection = {
    id: 'nec25-r4',
    shortLabel: 'Part 4',
    title: 'Part 4 · Questions 76–85',
    instructions:
      'Read the passage and choose the best answer (A, B, C, or D) which fits best according to what is stated or implied in the text.',
    template: 'reading-split',
    passageTitle: 'Grammar, Communicative Competence, and Language Proficiency',
    paragraphs: [
      {
        label: '1',
        text: "It is widely acknowledged that grammar has played a central role in language teaching. Syllabus design and a wide diversity of approaches to language teaching have relied on this assumption, namely, the fundamental role of grammar in second- or foreign-language learning. In spite of the tremendous impact that recent communicative approaches have had on the way we should tackle language in general, there seems to be a deeply ingrained belief that grammar is, or should be, the teacher's and learner's main concern and goal. A lot of second- or foreign-language learners the world over have definitely been exposed to this philosophy of teaching and, notwithstanding the degree of linguistic competence that most of them have attained, it is only when they come in contact with other speakers that the unvarnished truth dawns on them: linguistic competence is only a vehicle for mastering a language.",
      },
      {
        label: '2',
        text: 'So, what does it mean to "know and speak a language"? There are several factors that we have to take into consideration in answering this question. Let us consider three main variables that are of consequence and vital importance: grammatical competence, communicative competence, and language proficiency. [A] The main exponent of grammatical competence is the eminent linguist Noam Chomsky, who believed that knowing a language is tantamount to knowing "one\'s grammar," i.e., the ability to form and comprehend "grammatically correct" sentences. In other words, grammatical competence has to do with grammatical rules stipulating the correct usage, formulation, and construction of words and phrases; with grammatical categories, such as subject, complement, and so on; in short, with the ability to create propositions. For instance, when one says The table is black, we have an example of a proposition, since this sentence consists of a subject, a verb, and a complement. It is a complete sentence conveying a complete meaning about a particular state of affairs, in juxtaposition with the sentence The table is, which is incomplete, or The table are black, which is ungrammatical. A teacher adhering to a strict grammar-oriented approach to language teaching is likely to devote a lot of time to teaching grammatical rules, describing language in terms of tenses, syntax, semantics, and lexis, and prescribing the correct usage, although everyday life and experience have given the lie to the efficacy of this approach. Furthermore, grammar-oriented approaches have even led to significant misunderstandings and "misnomers," as in the case of assigning the term tense to progressive or perfect aspect.',
      },
      {
        label: '3',
        text: 'The punctilious teacher, as I usually say, who sticks to the plan and complies with grammar and clear-cut rules, seems to overlook the circumstances under which the target-language is spoken — for instance, the reasons for applying a communicative strategy instead of another. [B] Knowing, for example, that What I want is a cigarette is a correct English sentence, or to give him the cold shoulder means "to shun him," is not what communication and "knowing a language" are all about. Different situations require different styles. We use formal language when talking to our employers; we tend to be informal when addressing our parents or friends; we talk to children more slowly, trying to make our speech comprehensible enough for them. The innumerable sentences that may be permissible in the grammatical system of a language may not be potential utterances when it comes to communication. A cigarette is what I want may be a grammatically correct sentence, but it is highly unlikely that there will ever be any circumstances under which this sentence will be relegated to the status of an utterance.',
      },
      {
        label: '4',
        text: "Obviously, communicative competence is related to the how, when, and why of language use. It is the ability to adjust our language behaviour to the various circumstances and social situations that we normally face in the course of our lives. [C] Knowing a language means knowing the communicative and social strategies appropriate in every single circumstance of interaction; knowing when and how to make requests, apologies, invitations, and so forth; when and how to broach or avoid a topic (topic-avoidance strategies); most importantly, knowing when and how to interpret all these speech acts, in order to avoid misunderstandings. For instance, a second- or foreign-language student should know that utterances such as Can you pass the salt? or It's cold in here are not mere questions and statements, respectively. The former is not to be interpreted as a question referring to the hearer's ability to perform the act described, but as an indirect directive requesting the performance of the act, whereas the latter is not to be thought of as an utterance describing a certain state of affairs, but one that should almost always be regarded as a hint, thus implicitly requesting the addressee to, say, close the window or to fetch a blanket.",
      },
      {
        label: '5',
        text: '[D] The degree to which a learner has acquired grammatical and communicative or sociolinguistic competence and the skill with which he/she taps into this knowledge for real-life purposes refers to our third variable: language proficiency — a term that encompasses the previous two. Language proficiency extends to cover every single aspect of language awareness and all that this entails; it has less to do with competence than with performance. When we say that a second- or foreign-language learner is proficient, we mean that he/she is, more or less, fluent in the target language. However, fluency may be adversely affected by such factors as fatigue, apprehension, disease, and others. At any rate, language proficiency is the end-product of language learning; this is what everybody aims at and assessment is predicated upon. This discrepancy, though, between grammar-oriented approaches to language teaching and the kind of language proficiency which we have dilated upon and undoubtedly forms the core of language testing is somewhat unwieldy and inexplicable.',
      },
      {
        label: '6',
        text: 'How can we go about focusing on grammar when our chief concern is to help students become competent speakers who will be able to hold their own in every situation? How can we limit ourselves to teaching tenses and constructions, doing nothing to help our students cope with language in its social context? Herein lies the role of literature in language teaching as a means of giving insights into the culture of the target language. Stripping language of its cultural distinctiveness may lead to unprecedented errors and misunderstandings making inroads into communication. What we could glean from this brief discussion is the fact that grammar does not constitute a valid approach to the development of language proficiency. Grammar should always be sensitive and amenable to all those culture-specific assumptions underpinning language and communication, and it is not necessarily conducive to language proficiency.',
      },
    ],
    questions: [
      {
        id: 'nec25-r4-q76',
        num: 76,
        type: 'mc',
        prompt:
          'The phrase "the unvarnished truth" suggests that second- or foreign-language learners ______.',
        options: [
          'A. discover the limitations of acquiring linguistic competence alone',
          'B. feel substantially more confident in their grammatical knowledge',
          'C. realise learning grammar alone is unnecessary for communication',
          'D. understand linguistic competence is more important than they thought',
        ],
        answer: 'A. discover the limitations of acquiring linguistic competence alone',
        acceptedAnswers: ['A'],
        evidenceParagraph: '1',
        explanation:
          'Paragraph 1 states learners realise "linguistic competence is only a vehicle for mastering a language".',
      },
      {
        id: 'nec25-r4-q77',
        num: 77,
        type: 'mc',
        prompt: "The author implies that Noam Chomsky's belief is ______.",
        options: [
          'A. not popular',
          'B. not comprehensive',
          'C. well-grounded',
          'D. long-held',
        ],
        answer: 'B. not comprehensive',
        acceptedAnswers: ['B'],
        evidenceParagraph: '2',
        explanation:
          'Chomsky equates knowing a language with grammar alone, which the author argues omits communicative competence and proficiency.',
      },
      {
        id: 'nec25-r4-q78',
        num: 78,
        type: 'mc',
        prompt:
          'Why does the author mention "The table is black" and "The table are black" in paragraph 2?',
        options: [
          'A. To highlight the role of semantics over grammar',
          'B. To argue that grammar rules sometimes confuse learners',
          'C. To illustrate how grammar rules are essential for learning a language',
          'D. To demonstrate that grammatical competence focuses on correctness',
        ],
        answer: 'D. To demonstrate that grammatical competence focuses on correctness',
        acceptedAnswers: ['D'],
        evidenceParagraph: '2',
        explanation:
          'The pair contrasts a complete, grammatical proposition with an incomplete or ungrammatical sentence to illustrate grammatical competence.',
      },
      {
        id: 'nec25-r4-q79',
        num: 79,
        type: 'mc',
        prompt: 'The author mentions "The punctilious teacher" to ______.',
        options: [
          'A. emphasise the importance of adhering to grammatical rules',
          'B. highlight how teachers adapt their lessons to individual learners',
          'C. support traditional teaching methods focusing on grammatical accuracy',
          'D. criticise teachers who prioritise grammar rules over their real-life application',
        ],
        answer:
          'D. criticise teachers who prioritise grammar rules over their real-life application',
        acceptedAnswers: ['D'],
        evidenceParagraph: '3',
        explanation:
          'Such teachers "overlook the circumstances under which the target-language is spoken".',
      },
      {
        id: 'nec25-r4-q80',
        num: 80,
        type: 'mc',
        prompt: 'What can be inferred from paragraph 3?',
        options: [
          'A. Language learners must prioritise formal language styles.',
          'B. Informal speech is more effective in most real-life situations.',
          'C. Social appropriateness is as crucial as grammatical accuracy.',
          'D. Communication success primarily depends on grammatical precision.',
        ],
        answer: 'C. Social appropriateness is as crucial as grammatical accuracy.',
        acceptedAnswers: ['C'],
        evidenceParagraph: '3',
        explanation:
          'Paragraph 3 argues that grammatically permissible sentences may never be usable utterances without fitting the situation.',
      },
      {
        id: 'nec25-r4-q81',
        num: 81,
        type: 'mc',
        prompt:
          'Why does the author mention "Can you pass the salt?" and "It\'s cold in here" in paragraph 4?',
        options: [
          'A. To argue against the necessity of learning polite requests',
          'B. To highlight the importance of understanding indirect speech acts',
          'C. To illustrate how grammatical competence prevents misunderstandings',
          'D. To show how sociolinguistic knowledge develops through grammar rules',
        ],
        answer:
          'B. To highlight the importance of understanding indirect speech acts',
        acceptedAnswers: ['B'],
        evidenceParagraph: '4',
        explanation:
          'Both sentences function as indirect requests/hints rather than literal questions or statements.',
      },
      {
        id: 'nec25-r4-q82',
        num: 82,
        type: 'mc',
        prompt:
          "What can be inferred from the author's discussion of language proficiency?",
        options: [
          'A. Fluency plays a decisive role in guaranteeing successful communication.',
          'B. Language proficiency focuses more on written accuracy than spoken fluency.',
          'C. Grammatical competence proves much more important than communicative competence.',
          'D. Language proficiency is a balance between grammatical knowledge and communication skills.',
        ],
        answer:
          'D. Language proficiency is a balance between grammatical knowledge and communication skills.',
        acceptedAnswers: ['D'],
        evidenceParagraph: '5',
        explanation:
          'Paragraph 5 defines proficiency as encompassing both grammatical and communicative/sociolinguistic competence applied in real life.',
      },
      {
        id: 'nec25-r4-q83',
        num: 83,
        type: 'mc',
        prompt:
          'Separating language from its cultural uniqueness is likely to ______.',
        options: [
          'A. cause communication errors and misinterpretations to take place',
          'B. make language learning more accessible for non-native speakers',
          'C. enhance communication efficiency by removing misunderstandings',
          'D. sacrifice the universal nature of language structures for the sake of diversity',
        ],
        answer:
          'A. cause communication errors and misinterpretations to take place',
        acceptedAnswers: ['A'],
        evidenceParagraph: '6',
        explanation:
          'Paragraph 6: "Stripping language of its cultural distinctiveness may lead to unprecedented errors and misunderstandings".',
      },
      {
        id: 'nec25-r4-q84',
        num: 84,
        type: 'mc',
        prompt: 'With which of the following does the author mostly agree?',
        options: [
          'A. Acquiring grammar rules is at the heart of achieving language proficiency.',
          "B. Mastering grammar rules can facilitate learners' comprehension of literary works.",
          'C. Strict adherence to grammar rules may disregard the practical aspects of communication.',
          'D. Intensive learning of grammar rules is of no consequence to achieving language proficiency.',
        ],
        answer:
          'C. Strict adherence to grammar rules may disregard the practical aspects of communication.',
        acceptedAnswers: ['C'],
        evidenceParagraph: '6',
        explanation:
          'The author repeatedly warns that grammar-only teaching overlooks real-life social contexts and communication.',
      },
      {
        id: 'nec25-r4-q85',
        num: 85,
        type: 'mc',
        prompt:
          'Which of the following square brackets [A], [B], [C], or [D] best indicates where the sentence "A significant component of communicative competence is what has been called sociolinguistic or pragmatic competence." can be inserted?',
        options: ['A. [A]', 'B. [B]', 'C. [C]', 'D. [D]'],
        answer: 'C. [C]',
        acceptedAnswers: ['C'],
        evidenceParagraph: '4',
        explanation:
          '[C] sits right after the definition of communicative competence as adjusting language to social situations, bridging naturally to "social strategies" and speech acts.',
      },
    ],
  };

  const part5: MultipleMatchingSection = {
    id: 'nec25-r5',
    shortLabel: 'Part 5',
    title: 'Part 5 · Questions 86–95',
    instructions:
      'Match each statement (86–95) to the correct section (A–E). The sections may be selected more than once.',
    template: 'multiple-matching',
    passageTitle: 'ADDRESSING THE PROBLEM OF WATER SCARCITY',
    sections: [
      {
        letter: 'A',
        text: "Despite 70% of the world's surface being covered with water, less than 3% of that is actually drinkable and, based on factors ranging from agricultural practices to climate change and daily habits, water scarcity is fast becoming a serious problem in many countries around the globe. The problem of scarcity — in other words, having insufficient water — is categorised as being physical (happening in places where supply cannot meet demand) or economic (occurring in areas that have plenty of water but don't have good management systems). Broadly speaking, the causes of water scarcity are related to the rapid rise of the global population and the associated issues that this has brought, and the predictions in many parts of the world are that the population will continue to rise for several decades. This suggests that rather than lamenting the journey to this point, we would be better off focusing on solutions, especially given that the causes have been written about extensively and are very well understood, which is not the case for the solutions.",
      },
      {
        letter: 'B',
        text: 'Solutions for water scarcity should primarily be context-specific if they are to work, and must include experts, organisations and charities that can provide insight into the particular challenges. For example, there is no point in poorer nations engaging expert engineers from overseas to help with the infrastructure for water management systems if the resulting system is not affordable or able to withstand the climatic conditions of the region. Too often collaborations on projects like this turn into vanity projects for the foreign companies in much the same way as high-end commercial projects, such as the building of a luxury hotel or impressive bridge. Workable solutions will need to understand the influences of geology, the environment and the influences of local culture to be successful and will likely be a combination of technology and a change in human behaviour. One immediate approach is to provide incentives for people to upgrade more old-fashioned machines to water-efficient ones, such as toilets and showers that use considerably less water. Another is to adjust the cost based on consumption by installing water meters in homes, something that has not been widely reported in the press. It appears that there is little incentive for governments to encourage uptake among households as any change would negatively affect voters on low incomes and families.',
      },
      {
        letter: 'C',
        text: 'A better alternative to punishing such bad consumer behaviour is for governments to invest in educating their populations. For example, many are unaware of the amount of water used to produce the food we consume. The meat industry is a case in point in which vast quantities of water are required, yet the general public is largely ignorant of this. Education on water conservation methods should come from a commitment to ensuring people have the relevant scientific evidence presented to them, otherwise they will be unable to make informed decisions. There is already enough fake science floating around on the internet and it is important not to add to it.',
      },
      {
        letter: 'D',
        text: 'An additional approach that is well worth thinking about is tackling the problem through multiple small lifestyle changes rather than national or international projects. After all, the situation affects millions of people, so anything that ordinary people can do without disrupting their lives too much would be a bonus. Research from behavioural science has shown that when people have to opt into a system, the likelihood of their doing so is reduced because of the increased effort involved. Rainwater collection for uses such as cleaning and washing clothes is an example of a small change. It is both low-cost and easily implementable since local councils could supply households with containers, allowing them to begin water conservation immediately.',
      },
      {
        letter: 'E',
        text: "We must also remember that better management of the environment plays a large part in maintaining the water supplies on the planet. There are certain ecosystems, such as forests, marshes and wetlands, that naturally process, collect and filter water, and preserving these natural systems is essential. Unfortunately, the practices of many commercial industries are at odds with conservation strategies for these ecosystems and so continue to be widespread. Making laws to protect these natural systems is another cost-effective way to change both attitudes and behaviour to water, and it's high time that governments stepped up and took control of the situation if we are to succeed in protecting our most precious resource.",
      },
    ],
    statements: [
      {
        id: 'nec25-r5-q86',
        num: 86,
        statement: 'Political factors have a role to play.',
        answer: 'B',
        explanation:
          'Section B notes governments have little incentive to encourage water meters because it would negatively affect voters on low incomes and families.',
      },
      {
        id: 'nec25-r5-q87',
        num: 87,
        statement: 'There is a lack of relevant literature.',
        answer: 'A',
        explanation:
          'Section A notes that while causes have been written about extensively, this is "not the case for the solutions".',
      },
      {
        id: 'nec25-r5-q88',
        num: 88,
        statement: 'Interdisciplinary insights are needed.',
        answer: 'B',
        explanation:
          'Section B highlights understanding geology, the environment, local culture, technology, and human behaviour.',
      },
      {
        id: 'nec25-r5-q89',
        num: 89,
        statement: 'Digital literacy proves to be important.',
        answer: 'C',
        explanation:
          'Section C warns against "fake science floating around on the internet" and stresses reliable scientific evidence.',
      },
      {
        id: 'nec25-r5-q90',
        num: 90,
        statement: 'A subtle link exists that few recognise.',
        answer: 'C',
        explanation:
          'Section C explains many are unaware of the vast quantities of water needed to produce food, especially in the meat industry.',
      },
      {
        id: 'nec25-r5-q91',
        num: 91,
        statement: 'An ongoing conflict needs to be resolved.',
        answer: 'E',
        explanation:
          'Section E says many commercial industries are "at odds with conservation strategies for these ecosystems".',
      },
      {
        id: 'nec25-r5-q92',
        num: 92,
        statement: 'Analogies are made among joint programmes.',
        answer: 'B',
        explanation:
          'Section B compares infrastructure collaborations to vanity projects such as building a luxury hotel or impressive bridge.',
      },
      {
        id: 'nec25-r5-q93',
        num: 93,
        statement: "Solutions that don't cost the earth are preferred.",
        answer: 'D',
        explanation:
          'Section D cites rainwater collection as "low-cost and easily implementable".',
      },
      {
        id: 'nec25-r5-q94',
        num: 94,
        statement: 'National leaders are expected to play their parts.',
        answer: 'E',
        explanation:
          'Section E concludes "it’s high time that governments stepped up and took control of the situation".',
      },
      {
        id: 'nec25-r5-q95',
        num: 95,
        statement:
          'Individuals are reluctant to take action in collective efforts.',
        answer: 'D',
        explanation:
          'Section D notes that when people have to opt into a system, their likelihood of doing so falls due to the extra effort.',
      },
    ],
  };

  return [part1, part2, part3, part4, part5];
}
