/** Rules of the agency memory in the demonstration. No React in here, so every rule can be tested on its own. */

export type AgencyId = 'northlight' | 'harbour';
export type QuestionId = 'rounds' | 'icons' | 'approval';

export interface Memory {
  id: string;
  title: string;
  /** One or two plain sentences. `key` is the part an answer can lean on. */
  before?: string;
  key: string;
  after?: string;
}
export interface Agency {
  id: AgencyId;
  name: string;
  memories: readonly Memory[];
}

/** Invented agencies, clients and people. */
export const AGENCIES: readonly Agency[] = [
  {
    id: 'northlight',
    name: 'Northlight Studio',
    memories: [
      {
        id: 'brief',
        title: 'Brief, Tulsi Tea',
        before: 'Packs for three teas.',
        key: 'Two colours only, because the printer charges per colour.',
      },
      {
        id: 'contract',
        title: 'Contract, Tulsi Tea',
        key: 'Two rounds of changes are included.',
        after: 'A third one is billed.',
      },
      {
        id: 'people',
        title: 'Who does what',
        key: 'Kabir draws the icons and is free on Thursdays.',
      },
      {
        id: 'handoff',
        title: 'Handoff, Riverline',
        before: 'Final files go to the shared folder.',
        key: 'The file name starts with the date.',
      },
      {
        id: 'call',
        title: 'Call notes, Tulsi Tea',
        before: 'They liked the second sketch.',
        key: 'Meera approves design, Dev approves cost.',
      },
    ],
  },
  {
    id: 'harbour',
    name: 'Harbour Copy',
    memories: [
      {
        id: 'guide',
        title: 'Brief, station guide',
        key: 'Forty short texts for visitors who are in a hurry.',
      },
      {
        id: 'style',
        title: 'House style',
        key: 'No sentence longer than fifteen words.',
      },
      {
        id: 'delivery',
        title: 'Delivery',
        key: 'Texts are sent in one sheet, one row for each sign.',
      },
    ],
  },
];

/** The fact that the first agency has never written down. */
export const MISSING: Memory = {
  id: 'approval',
  title: 'Added by you',
  key: 'Anya approves the final designs for Riverline.',
};

export interface Question {
  id: QuestionId;
  text: string;
  subject: string;
  /** Written in advance. A number points to one of `needs`. */
  answer: readonly (string | number)[];
  needs: readonly string[];
}
export const QUESTIONS: readonly Question[] = [
  {
    id: 'rounds',
    text: 'Tulsi Tea wants a third round of changes. Is that included?',
    subject: 'Tulsi Tea',
    needs: ['contract', 'call'],
    answer: [
      'No. Two rounds are included and the third is billed',
      0,
      '. Dev approves cost, so ask there first',
      1,
      '.',
    ],
  },
  {
    id: 'icons',
    text: 'Who can draw the icons for the tea packs, and in how many colours?',
    subject: 'Tulsi Tea',
    needs: ['people', 'brief'],
    answer: [
      'Kabir draws the icons and is free on Thursdays',
      0,
      '. Two colours only, because each one costs extra',
      1,
      '.',
    ],
  },
  {
    id: 'approval',
    text: 'Who approves the final designs for Riverline?',
    subject: 'Riverline',
    needs: ['approval'],
    answer: ['Anya approves the final designs for Riverline', 0, '.'],
  },
];

/** The real project never puts more than this many memories in front of a question. */
export const MOST = 5;

export type Learned = Readonly<Record<AgencyId, readonly Memory[]>>;
export const NOTHING_LEARNED: Learned = { northlight: [], harbour: [] };

/** Everything one agency knows. There is no way to ask for two of them at once. */
export function bankOf(agency: AgencyId, learned: Learned): readonly Memory[] {
  return [...AGENCIES.find((entry) => entry.id === agency)!.memories, ...learned[agency]];
}

/** Retain: write a fact into the memory of one agency. The other one never hears about it. */
export function retain(agency: AgencyId, memory: Memory, learned: Learned): Learned {
  if (bankOf(agency, learned).some((entry) => entry.id === memory.id)) return learned;
  return { ...learned, [agency]: [...learned[agency], memory] };
}

export interface Reply {
  known: boolean;
  /** Recalled memories, in the order in which the answer refers to them. */
  used: readonly Memory[];
  parts: readonly (string | number)[];
}
/** Recall, then reflect: the answer is written from what was found, and says so when nothing was. */
export function ask(agency: AgencyId, id: QuestionId, learned: Learned): Reply {
  const question = QUESTIONS.find((entry) => entry.id === id)!;
  const bank = bankOf(agency, learned);
  const used = question.needs
    .map((need) => bank.find((memory) => memory.id === need))
    .filter((memory): memory is Memory => Boolean(memory))
    .slice(0, MOST);
  if (used.length < question.needs.length) {
    const other = !bank.some((memory) => memory.title.includes(question.subject));
    return {
      known: false,
      used: [],
      parts: [
        other
          ? `I am not sure. Nothing in this agency’s memory mentions ${question.subject}.`
          : `I am not sure. The memory mentions ${question.subject}, but not who approves the designs.`,
      ],
    };
  }
  return { known: true, used, parts: question.answer };
}
