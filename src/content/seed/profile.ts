import type { Availability, Contact, Education, Profile, SiteCopy } from '../schema';

export const profile: Profile = {
  displayName: 'Prudvi',
  fullName: 'Vancha Prudviraj Reddy',
  greeting: 'Hi, I’m Prudvi.',
  roles: ['Creative developer', 'Full-stack developer', 'CSE student'],
  city: 'Hyderabad',
  country: 'India',
  degreeShort: 'CSE',
  languages: ['Telugu', 'Hindi', 'English'],
  interests: ['Coding', 'Football'],
  strongestLanguage: 'Python',
  introduction:
    'I build full-stack projects, and Python is my strongest language. I am interested in AI and machine learning, and I want to become an excellent full-stack developer who uses AI thoughtfully.',
  statement: [
    'I’m Prudvi.',
    'A student by designation.',
    'A developer by passion.',
    'Always hungry for opportunities.',
  ],
  story: [
    {
      id: 'notes',
      title: 'It started with my photo gallery.',
      body: 'My study notes were buried between personal photos. So I built a tool that finds the notes and leaves the memories alone.',
    },
    {
      id: 'ai',
      title: 'Then I got curious about AI.',
      body: 'I started exploring what machine learning can do inside a real product. In my projects it plays a supporting role, and a person makes the decision.',
    },
    {
      id: 'football',
      title: 'Away from the keyboard, football.',
      body: 'Coding and football are the two things I always come back to. Go on, kick it.',
    },
  ],
  motto: 'As long as I live, there is a possibility.',
};

export const availability: Availability = {
  status: 'open',
  label: 'Open to opportunities',
  shortLabel: 'Open',
  openTo: ['Internships', 'Freelance work', 'Collaborations', 'Hackathons', 'Open source'],
  note: null,
};

export const contact: Contact = {
  heading: 'Have something in mind? Let’s build something extraordinary.',
  introduction: 'Tell me what you are working on, or just say hello.',
  email: 'prudvirajreddy98@gmail.com',
  links: [
    { id: 'github', label: 'GitHub', handle: 'prudviraj12', url: 'https://github.com/prudviraj12' },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      handle: 'prudvi-raj-reddy',
      url: 'https://www.linkedin.com/in/prudvi-raj-reddy/',
    },
    { id: 'leetcode', label: 'LeetCode', handle: 'reddy__1600', url: 'https://leetcode.com/u/reddy__1600/' },
  ],
};

export const education: Education = {
  institution: 'MLR Institute of Technology',
  degree: 'B.Tech',
  branch: 'Computer Science and Engineering (General)',
  startYear: 2025,
  endYear: 2029,
  year: 'Second year',
  semester: 'Second semester',
  graduationDate: null,
  chapters: [
    {
      id: 'college',
      title: 'The college',
      body: [
        'I study at MLR Institute of Technology in Hyderabad.',
        'It is also where I have joined most of my hackathons and coding events so far.',
      ],
      topics: [],
    },
    {
      id: 'degree',
      title: 'The degree',
      body: ['B.Tech in Computer Science and Engineering (General), 2025 to 2029.'],
      topics: [],
    },
    {
      id: 'now',
      title: 'Where I am now',
      body: ['The projects on this site were built alongside the degree.'],
      topics: [],
    },
    {
      id: 'subjects',
      title: 'Subjects I use',
      body: ['Three subjects keep turning up in my projects.'],
      topics: [
        {
          name: 'Database management systems',
          note: 'Tables, relations and transactions. In Ledgerly, one claim, its receipt and every decision have to stay in step.',
          project: 'ledgerly',
        },
        {
          name: 'Discrete mathematics',
          note: 'Logic, sets and graphs, the grammar underneath algorithms.',
          project: null,
        },
        {
          name: 'Computer organization',
          note: 'What the machine is really doing while my code runs.',
          project: null,
        },
      ],
    },
    {
      id: 'ambition',
      title: 'What comes next',
      body: [
        'I want to become an excellent full-stack developer who uses AI thoughtfully.',
        'The rest of this book is still blank, which is the part I like.',
      ],
      topics: [],
    },
  ],
};

export const copy: SiteCopy = {
  home: { action: 'Explore projects', actionHref: '/projects' },
  projects: {
    title: 'Six projects',
    introduction: 'Each one starts from a problem you can describe in a sentence. Pick a face.',
  },
  skills: {
    title: 'What I work with',
    introduction:
      'Python, full-stack development and putting AI to work inside a product. Pick a tool to see where I have used it.',
  },
  achievements: {
    title: 'Showing up',
    introduction: 'Hackathons, a bootcamp and a coding relay. I took part in all of these.',
    closing: 'The next milestone is still being written.',
  },
  education: { title: 'Education', introduction: 'Five short chapters. Turn the pages.' },
  coding: {
    title: 'Coding',
    introduction: 'Public activity from GitHub and LeetCode, and a terminal to poke at.',
  },
  notFound: { title: 'This page melted.', body: 'The link may be old, or the address has a typo.' },
};
