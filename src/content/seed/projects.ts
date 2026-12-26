import type { Project } from '../schema';

const SOLO = 'Solo project · Full-stack developer';
const CHECKED = '2026-12-26';
const repo = (name: string) => ({ name, url: `https://github.com/prudviraj12/${name}`, checkedOn: CHECKED });

/**
 * Facts in this file were checked against the public repositories on 26 December 2026.
 * The order is the order of the cube's faces and of previous and next.
 */
export const projects: Project[] = [
  {
    slug: 'opd-triage',
    name: 'OPD Triage Assistant',
    alias: null,
    kicker: 'Zenith research prototype',
    role: SOLO,
    headline: 'Who needs to be seen first?',
    summary:
      'A nurse-in-the-loop research prototype. It reads an outpatient intake and suggests a priority, a department and warning signs for a nurse to confirm.',
    problem: {
      title: 'First come is not always first need.',
      body: [
        'In a busy outpatient department, people are usually seen in the order they arrive. A nurse has about a minute with each of them, and complaints come in English, Hindi, Telugu or a mix of all three.',
        'Someone seriously ill can end up waiting behind people with minor problems. This prototype tries to surface that earlier, and leaves the decision with the nurse.',
      ],
    },
    demo: {
      title: 'Take a shift at the desk',
      introduction:
        'Pick one of three fictional patients. Follow how the intake becomes a suggestion, then decide as the nurse.',
      notice:
        'Simulation with fictional patients and simplified rules. Not medical advice, and not for real symptoms.',
    },
    build: {
      title: 'Rules first. Then a model. Then a nurse.',
      body: [
        'Safety rules run before anything else. They read vital signs and red-flag phrases. If they find something critical, the visit goes straight to Level 1 or 2 and the model is never asked.',
        'Otherwise a logistic regression model suggests one of five levels and one of 13 departments. It can never lower an urgency that a rule has set.',
        'When the intake is too thin, or the readings contradict each other, the system does not guess. It says so and sends the visit to a nurse.',
      ],
      stack: [
        { name: 'Python and FastAPI', purpose: 'Intake, assessment, nurse decisions and the queue' },
        { name: 'scikit-learn', purpose: 'The logistic regression model behind the suggestion' },
        { name: 'Hand-written rules', purpose: 'Vital-sign limits and red-flag phrases that run first' },
        { name: 'React and TypeScript', purpose: 'Patient, nurse and management screens' },
        { name: 'SQLite or PostgreSQL', purpose: 'Visits, revisions and decisions' },
      ],
      flow: [
        { name: 'Intake', detail: 'Complaint, age and whatever vital signs are available.' },
        { name: 'Safety rules', detail: 'Critical readings and red-flag phrases, checked first.' },
        { name: 'Model', detail: 'Suggests a level, a department and warning signs.' },
        { name: 'Nurse review', detail: 'Confirms the suggestion, or changes it with a written reason.' },
        {
          name: 'Queue',
          detail:
            'Emergencies first, then visits that need a nurse and the most urgent levels. Arrival time breaks ties.',
        },
      ],
    },
    evidence: {
      title: 'What the evaluation showed',
      body: [
        'The baseline finished below the project’s own target of 95% emergency recall, so the eight missed cases matter more here than the percentage.',
      ],
      figures: [
        {
          value: '90.59%',
          label: 'Baseline emergency recall',
          detail:
            '77 of 85 emergencies flagged, 8 missed. Five of the 77 were flagged by sending the visit to nurse review.',
        },
        {
          value: '96.76%',
          label: 'Department accuracy',
          detail: 'Counted on the visits where the system made a suggestion.',
        },
      ],
      source:
        'Reported baseline on synthetic data supplied by the Zenith organisers, tested on visits later than the training period. This is not clinical validation.',
    },
    lessons: [
      {
        title: 'Not answering is a valid answer',
        body: 'Sending an unclear visit to a nurse is safer than a confident guess. In the evaluation, 125 of 2,285 visits went to a person for that reason.',
      },
      {
        title: 'The simpler model stayed',
        body: 'A transformer hybrid missed 12 emergencies instead of 8 and took about ten times longer per visit on a CPU. Logistic regression kept the job.',
      },
      {
        title: 'Negation is still hard',
        body: 'The rules understand “no chest pain”. In one notebook example the model still raised a cardiac warning for that sentence. It needs proper testing before anyone relies on it.',
      },
    ],
    repository: repo('OPD_triage'),
    seo: {
      title: 'OPD Triage Assistant',
      description:
        'A nurse-in-the-loop research prototype that suggests priority, department and warning signs for outpatient visits. Interactive simulation.',
    },
  },
  {
    slug: 'gallery-organizer',
    name: 'Gallery Organizer',
    alias: null,
    kicker: 'Offline Android app',
    role: SOLO,
    headline: 'Find the notes between the memories.',
    summary:
      'An Android app that separates study documents from personal photos, on the phone itself and without going online.',
    problem: {
      title: 'Two libraries in one gallery.',
      body: [
        'A student’s phone holds whiteboards, handwritten notes and question papers. It also holds friends, birthdays and football. The gallery treats them all the same.',
        'The goal was to reach the right page without scrolling through everything else, and without handing private photos to a server.',
      ],
    },
    demo: {
      title: 'Sort a small gallery',
      introduction:
        'Ten sample pictures. Send the study documents to the archive, keep the memories, and undo anything you change your mind about.',
      notice: 'Simulation with original sample pictures. This page never asks for access to your photos.',
    },
    build: {
      title: 'Nothing leaves the phone.',
      body: [
        'The photos are processed offline, on the device. For an app that looks through a personal gallery, that is the most important feature it has.',
        'Study documents are gathered into an archive, and the archive is verified before it is relied on.',
        'Sorting can be wrong, so recovery is part of the design. A picture in the wrong place can come back.',
      ],
      stack: [
        { name: 'Android', purpose: 'Runs on the phone where the photos already are' },
        { name: 'Offline processing', purpose: 'Sorting without a network connection' },
      ],
      flow: [
        { name: 'Gallery', detail: 'Photos stay where they are, on the phone.' },
        { name: 'Sort', detail: 'Study documents are separated from personal pictures.' },
        { name: 'Archive', detail: 'Documents are collected in one place.' },
        { name: 'Verify', detail: 'The archive is checked before it is trusted.' },
        { name: 'Recover', detail: 'Anything sorted wrongly can be brought back.' },
      ],
    },
    evidence: {
      title: 'What it taught me',
      body: ['The source for this project is private, so there is no code link here.'],
      figures: [],
      source: null,
    },
    lessons: [
      {
        title: 'Privacy is a feature you can feel',
        body: 'An app that works in flight mode explains its privacy better than a policy can.',
      },
      {
        title: 'Undo is part of the main path',
        body: 'Moving someone’s photos asks for trust. The way back has to be as easy to find as the way forward.',
      },
    ],
    repository: { name: null, url: null, checkedOn: null },
    seo: {
      title: 'Gallery Organizer',
      description:
        'An offline Android app that separates study documents from personal photos, with archive verification and recovery. Interactive simulation.',
    },
  },
  {
    slug: 'freelens-ai',
    name: 'Freelens AI',
    alias: 'HindsightOps',
    kicker: 'Agency memory workspace',
    role: SOLO,
    headline: 'An agency that remembers.',
    summary:
      'A workspace for freelance agencies. It keeps what the team knows in a memory of its own and answers questions from it.',
    problem: {
      title: 'The answer is in somebody’s old chat.',
      body: [
        'In a freelance agency, knowledge about clients, people, projects and contracts is scattered across past conversations and documents. Before anyone can act, they have to search or ask around.',
        'Freelens AI lets a member state a fact in plain language and ask about it later. Answers are written from that agency’s own memory, and the assistant is told to say when it is unsure.',
      ],
    },
    demo: {
      title: 'Ask the agency',
      introduction:
        'Choose a brief. The documents it depends on light up, and the example answer shows which of them it used.',
      notice:
        'Simulation. The agency, its documents and the answers are fictional and written in advance. No model is called.',
    },
    build: {
      title: 'Three stores, three jobs.',
      body: [
        'PostgreSQL knows who you are and which agency you belong to. Hindsight, a third-party memory service, holds what the agency knows. Object storage is set aside for source files.',
        'Every agency has its own memory bank. The server picks it from the signed-in membership, never from anything the browser sends.',
        'The API recalls memories itself and puts them in front of the question. Grounding does not depend on the model deciding to look something up.',
      ],
      stack: [
        { name: 'Next.js and React', purpose: 'The chat workspace' },
        { name: 'FastAPI', purpose: 'Sessions, tenancy and the chat API' },
        { name: 'PostgreSQL', purpose: 'Agencies, people and sessions' },
        { name: 'Hindsight', purpose: 'Agency memory: retain, recall, reflect' },
        { name: 'S3-compatible storage', purpose: 'Prepared for source files, upload still to come' },
      ],
      flow: [
        { name: 'Question', detail: 'A signed-in member asks in plain language.' },
        { name: 'Membership', detail: 'PostgreSQL says which agency, and so which memory bank.' },
        { name: 'Recall', detail: 'Hindsight returns the most relevant memories, five at most.' },
        { name: 'Reflect', detail: 'The answer is written from those memories.' },
        { name: 'Answer', detail: 'Shown together with what it was based on.' },
      ],
    },
    evidence: {
      title: 'Where it stands',
      body: [
        'Chat, memory and separate banks for each agency work. File upload, inviting teammates and structured records for clients and contracts are still ahead.',
      ],
      figures: [],
      source: null,
    },
    lessons: [
      {
        title: 'Grounding should not be optional',
        body: 'An answer with no source looks the same as one with five. Fetching memory first, every time, removes the guesswork about where an answer came from.',
      },
      {
        title: 'A small rule can decide what to remember',
        body: 'Greetings and questions are answered but not saved. The rule is cheap and easy to test, and also blunt: a request without a question mark can still slip into memory.',
      },
    ],
    repository: repo('Freelens-AI'),
    seo: {
      title: 'Freelens AI / HindsightOps',
      description:
        'A workspace that gives a freelance agency its own memory and answers questions from it. Built with FastAPI, PostgreSQL and Hindsight.',
    },
  },
  {
    slug: 'ledgerly',
    name: 'Ledgerly',
    alias: null,
    kicker: 'Expense claims, checked',
    role: SOLO,
    headline: 'From receipt to reimbursement, with reasons.',
    summary:
      'An expense claim system. A Python service reads the receipts and points out concerns, and people make every decision.',
    problem: {
      title: 'Pay first. Prove it later.',
      body: [
        'People who spend their own money for work have to prove the expense and then wait to hear back. Reviewers read receipts by hand, check them against policy, and need to know who decided what.',
        'Ledgerly keeps the claim, its receipt, the checks and each decision in one record, so both sides can see where it stands.',
      ],
    },
    demo: {
      title: 'Follow one receipt',
      introduction:
        'Scan a sample receipt, read what the checks say, then approve it as the manager and as finance.',
      notice: 'Simulation with invented receipts and people. No money moves, here or in the project itself.',
    },
    build: {
      title: 'Four parts, one claim.',
      body: [
        'The React interface talks to an Express API, and the API owns the rules. Claims live in PostgreSQL. Each receipt goes to a small Python service that reads the text and checks image quality, missing details and exact duplicates.',
        'The service can only say pass or review. A claim changes status when a person acts: first the employee’s own manager, then finance.',
        'Finance can override a decision, but the API refuses an override without a reason. Payment is recorded, never executed.',
      ],
      stack: [
        { name: 'React', purpose: 'Claim form, list and review actions' },
        { name: 'Express and Prisma', purpose: 'Rules, roles and the approval steps' },
        { name: 'PostgreSQL', purpose: 'Claims, receipts, policies, decisions and audit log' },
        { name: 'Python and Tesseract', purpose: 'Reads receipts and flags concerns' },
      ],
      flow: [
        { name: 'React interface', detail: 'The employee fills in a claim and attaches a receipt.' },
        { name: 'Express API', detail: 'Checks the request, the role and the policy limits.' },
        { name: 'PostgreSQL', detail: 'Stores the claim, the receipt record and every decision.' },
        { name: 'Python analysis', detail: 'Reads the receipt and answers pass or review, with reasons.' },
      ],
    },
    evidence: {
      title: 'What I would fix next',
      body: [
        'The API stores every warning with a reason and a suggested fix, but the review screen does not show them yet. Advice only helps when it reaches the person deciding.',
      ],
      figures: [],
      source: null,
    },
    lessons: [
      {
        title: 'Checks advise, people decide',
        body: 'Keeping the analysis away from the claim status made the system easier to trust. Nothing is approved or rejected by a score.',
      },
      {
        title: 'Keep both readings',
        body: 'The original text reading and the corrected values are stored side by side. You can always see what the machine read and what a person changed.',
      },
    ],
    repository: repo('enterprise_expence_validation'),
    seo: {
      title: 'Ledgerly',
      description:
        'Expense claims with receipt reading, policy checks and human approval. React, Express, PostgreSQL and a Python analysis service.',
    },
  },
  {
    slug: 'coaltrack-ai',
    name: 'CoalTrack AI',
    alias: null,
    kicker: 'Mine safety portal prototype',
    role: SOLO,
    headline: 'What is happening down there?',
    summary:
      'A role-based portal prototype that brings a coal mine’s inspections, deadlines, staffing and zone risk together. It runs on demo data.',
    problem: {
      title: 'One mine, scattered across registers.',
      body: [
        'Mine safety information is spread over inspection notes, shift rosters, statutory deadlines, gas and dust readings, and worker complaints.',
        'The same fact means different things to different people. A worker needs to know which area to avoid. A supervisor needs to know what to check. An inspector needs to know what was found.',
      ],
    },
    demo: {
      title: 'Switch on the lamp',
      introduction:
        'Look around the mine, find the sensors and change a reading. When a zone crosses its limit, the alert says so.',
      notice:
        'Simulation. The mine, its sensors, readings and limits are all invented. Nothing here is safety guidance.',
    },
    build: {
      title: 'One mine, five views.',
      body: [
        'Workers, supervisors, managers, inspectors and administrators each sign in to their own dashboard. For the first three, the mine comes from their signed token and not from the address bar.',
        'An Express API serves the records from SQLite, so the project starts without any outside service.',
        'A PostGIS layer is ready for real mine boundaries, and it ships empty on purpose. A safety map should not show a line nobody has approved.',
      ],
      stack: [
        { name: 'React', purpose: 'Five role-specific dashboards' },
        { name: 'Node.js and Express', purpose: 'Sign-in, role checks and records' },
        { name: 'SQLite', purpose: 'Day-to-day data, created on first start' },
        { name: 'PostGIS, optional', purpose: 'Boundaries, sections and hazards once a plan is imported' },
      ],
      flow: [
        { name: 'Sign in', detail: 'Pick a role and get a token that carries it.' },
        { name: 'Role check', detail: 'Restricted records ask who is calling.' },
        { name: 'Mine scope', detail: 'Workers, supervisors and managers see their own mine.' },
        { name: 'Zone view', detail: 'Gas, dust and a risk score for each area, with a warning above 60.' },
      ],
    },
    evidence: {
      title: 'What is real, and what is not',
      body: [
        'No sensor is connected. Every reading is a stored demo value, and the insights shown in the interface were written by hand to test the layout, not produced by a model.',
      ],
      figures: [],
      source: null,
    },
    lessons: [
      {
        title: 'An empty state beats a plausible number',
        body: 'Some dashboards showed sample figures while data was loading. In a safety tool, a blank panel is more honest than a believable one.',
      },
      {
        title: 'One scale for severity',
        body: 'Critical was red on one page and amber on another. A colour that means danger has to mean it everywhere, and it still needs a word beside it.',
      },
    ],
    repository: repo('coal_mine_monitoring_system'),
    seo: {
      title: 'CoalTrack AI',
      description:
        'A role-based coal mine safety portal prototype running on demo data, with an interactive cutaway mine and simulated sensors.',
    },
  },
  {
    slug: 'digital-xerox',
    name: 'Digital Xerox',
    alias: null,
    kicker: 'College print ordering',
    role: SOLO,
    headline: 'Skip the queue, keep the print.',
    summary:
      'A college print-ordering app. Students send documents to a print desk, and staff work through one shared queue.',
    problem: {
      title: 'Standing in line to ask a price.',
      body: [
        'Two things are annoying about a campus print shop: queuing only to find out what it costs, and not knowing whether your file is printing yet.',
        'The desk has the matching problem. Every document, its settings and its cost have to be tied to the right student.',
      ],
    },
    demo: {
      title: 'Place a print order',
      introduction:
        'Choose sample pages, set the options, watch the total change, then follow your token to the counter.',
      notice: 'Simulation with sample pages and example rates. No files are uploaded and nothing is ordered.',
    },
    build: {
      title: 'The server counts the pages.',
      body: [
        'The browser never sends a page count or a price. Files go straight to storage through a short-lived signed link, then the backend counts the pages and works out the cost.',
        'The desk’s rate is copied onto each order. Changing prices later never changes an order that already exists.',
        'When staff open a document to print, the order moves from pending to printing. From then on it can no longer be cancelled.',
      ],
      stack: [
        { name: 'React and TypeScript', purpose: 'Student, print desk and admin workspaces' },
        { name: 'Python and FastAPI', purpose: 'Orders, page counting and pricing' },
        { name: 'DynamoDB', purpose: 'Orders, desks and accounts' },
        { name: 'S3-compatible storage', purpose: 'Documents, reached through signed links' },
        { name: 'Docker', purpose: 'Local setup of every service' },
      ],
      flow: [
        { name: 'Choose a desk', detail: 'Each print desk sets its own rates per page.' },
        { name: 'Upload', detail: 'The file goes to storage through a signed link.' },
        { name: 'Count and price', detail: 'Pages times copies times the desk’s rate, on the server.' },
        { name: 'Queue', detail: 'The order gets a token and waits as pending.' },
        { name: 'Print', detail: 'Opening the document starts the job.' },
        { name: 'Collect', detail: 'Marked completed, ready at the counter.' },
      ],
    },
    evidence: {
      title: 'What I learned from it',
      body: [
        'The API can estimate a price, but the order form does not show it before you submit yet. The demo above does what the app should do next.',
      ],
      figures: [],
      source: null,
    },
    lessons: [
      {
        title: 'Two people, one moment',
        body: 'A student cancels just as staff start printing. Both actions only succeed while the order is still pending, so the database lets exactly one of them win.',
      },
      {
        title: 'Refreshing was enough',
        body: 'Orders update every eight seconds instead of over a live connection. It was simpler to build, and nobody at a print desk needs milliseconds.',
      },
    ],
    repository: repo('digital_Xerox_-Ordering-_system'),
    seo: {
      title: 'Digital Xerox',
      description:
        'A college print-ordering app: choose a desk, send documents, follow the queue. Built with React, FastAPI, DynamoDB and S3.',
    },
  },
];
