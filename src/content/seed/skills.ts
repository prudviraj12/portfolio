import type { SkillCluster } from '../schema';

/** Project links were checked against the public repositories on 26 December 2026. */
export const skills: SkillCluster[] = [
  {
    slug: 'programming',
    name: 'Programming',
    summary: 'The languages I think in. Python comes first.',
    emphasis: true,
    items: [
      {
        id: 'python',
        name: 'Python',
        usage: 'My strongest language. I use it for backends, data work and machine learning, often all three in one project.',
        emphasis: true,
        projects: ['opd-triage', 'freelens-ai', 'ledgerly', 'digital-xerox'],
        related: ['fastapi', 'scikit-learn', 'pandas', 'numpy', 'tensorflow', 'jupyter'],
      },
      { id: 'c', name: 'C', usage: 'Where I practise fundamentals: memory, pointers and small programs that do one thing.', emphasis: false, projects: [], related: ['java'] },
      { id: 'java', name: 'Java', usage: 'Object-oriented practice, from classes and interfaces upwards.', emphasis: false, projects: [], related: ['c', 'kotlin'] },
      {
        id: 'javascript',
        name: 'JavaScript',
        usage: 'Everything interactive in a browser, and the server side of my Node projects. Most of it is written as TypeScript now.',
        emphasis: true,
        projects: ['coaltrack-ai', 'ledgerly', 'digital-xerox', 'opd-triage', 'freelens-ai'],
        related: ['react', 'nodejs', 'vite', 'html'],
      },
      { id: 'kotlin', name: 'Kotlin', usage: 'A modern language for Android apps.', emphasis: false, projects: [], related: ['java'] },
    ],
  },
  {
    slug: 'frontend',
    name: 'Frontend',
    summary: 'What people see, touch and wait for.',
    emphasis: true,
    items: [
      { id: 'html', name: 'HTML', usage: 'Structure first. Real links, real buttons and headings that make sense when read aloud.', emphasis: false, projects: ['opd-triage', 'freelens-ai', 'ledgerly', 'coaltrack-ai', 'digital-xerox'], related: ['css', 'javascript'] },
      { id: 'css', name: 'CSS', usage: 'Layout, type and motion. This site is styled by hand.', emphasis: false, projects: ['opd-triage', 'freelens-ai', 'ledgerly', 'coaltrack-ai', 'digital-xerox'], related: ['html', 'react'] },
      {
        id: 'react',
        name: 'React',
        usage: 'My default for interfaces with state: dashboards, forms, queues and chat.',
        emphasis: true,
        projects: ['opd-triage', 'freelens-ai', 'ledgerly', 'coaltrack-ai', 'digital-xerox'],
        related: ['javascript', 'vite', 'css', 'nodejs'],
      },
      { id: 'vite', name: 'Vite', usage: 'Fast development builds for React projects.', emphasis: false, projects: ['opd-triage', 'coaltrack-ai', 'digital-xerox', 'ledgerly'], related: ['react', 'javascript'] },
    ],
  },
  {
    slug: 'backend',
    name: 'Backend',
    summary: 'Rules, roles and the parts that must not be wrong.',
    emphasis: true,
    items: [
      {
        id: 'fastapi',
        name: 'FastAPI',
        usage: 'Typed Python APIs: validation at the door, clear errors, and a natural home for models.',
        emphasis: true,
        projects: ['opd-triage', 'freelens-ai', 'ledgerly', 'digital-xerox'],
        related: ['python', 'postgresql', 'scikit-learn'],
      },
      { id: 'nodejs', name: 'Node.js', usage: 'JavaScript on the server, for APIs that sit close to a web client.', emphasis: false, projects: ['ledgerly', 'coaltrack-ai'], related: ['express', 'javascript'] },
      { id: 'express', name: 'Express', usage: 'Small, readable routes for claims, inspections and approvals.', emphasis: false, projects: ['ledgerly', 'coaltrack-ai'], related: ['nodejs', 'postgresql'] },
    ],
  },
  {
    slug: 'ai-ml',
    name: 'AI/ML',
    summary: 'Models in a supporting role, with their limits written down.',
    emphasis: true,
    items: [
      {
        id: 'scikit-learn',
        name: 'scikit-learn',
        usage: 'Text features and logistic regression for the OPD Triage suggestion, compared honestly against heavier models.',
        emphasis: true,
        projects: ['opd-triage'],
        related: ['python', 'pandas', 'numpy', 'fastapi'],
      },
      { id: 'pandas', name: 'pandas', usage: 'Cleaning, splitting and evaluating tabular data.', emphasis: false, projects: ['opd-triage'], related: ['numpy', 'python', 'jupyter'] },
      { id: 'numpy', name: 'NumPy', usage: 'Array maths underneath the data work.', emphasis: false, projects: ['opd-triage'], related: ['pandas', 'python'] },
      { id: 'tensorflow', name: 'TensorFlow', usage: 'Neural network experiments and learning. No public project uses it yet.', emphasis: false, projects: [], related: ['python', 'numpy', 'jupyter'] },
    ],
  },
  {
    slug: 'databases',
    name: 'Databases',
    summary: 'Where a decision goes to be remembered.',
    emphasis: false,
    items: [
      { id: 'mysql', name: 'MySQL', usage: 'Relational modelling and SQL practice. No public project uses it yet.', emphasis: false, projects: [], related: ['postgresql'] },
      {
        id: 'postgresql',
        name: 'PostgreSQL',
        usage: 'My choice when records have to stay in step: claims with their receipts, agencies with their members.',
        emphasis: true,
        projects: ['ledgerly', 'freelens-ai', 'opd-triage', 'coaltrack-ai'],
        related: ['mysql', 'fastapi', 'express'],
      },
    ],
  },
  {
    slug: 'tools',
    name: 'Tools',
    summary: 'The desk everything is built on.',
    emphasis: false,
    items: [
      { id: 'git', name: 'Git', usage: 'History for every project, including the mistakes.', emphasis: false, projects: ['opd-triage', 'freelens-ai', 'ledgerly', 'coaltrack-ai', 'digital-xerox'], related: ['github', 'vscode'] },
      { id: 'github', name: 'GitHub', usage: 'Where my public code lives.', emphasis: false, projects: ['opd-triage', 'freelens-ai', 'ledgerly', 'coaltrack-ai', 'digital-xerox'], related: ['git'] },
      { id: 'vscode', name: 'VS Code', usage: 'My editor.', emphasis: false, projects: [], related: ['git', 'jupyter'] },
      { id: 'jupyter', name: 'Jupyter', usage: 'Notebooks for exploring data and keeping the reasoning next to the result.', emphasis: false, projects: ['opd-triage'], related: ['python', 'pandas', 'scikit-learn'] },
    ],
  },
];
