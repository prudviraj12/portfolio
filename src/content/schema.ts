import { z } from 'zod';

/**
 * The shape of everything the owner can edit. Seed content, database rows, the admin dashboard and the
 * public pages all use these definitions, so a change here is a change everywhere.
 */

const line = (max: number) => z.string().trim().min(1, 'Required').max(max);
const optionalLine = (max: number) => z.string().trim().max(max).nullable();
const paragraphs = (max = 8) => z.array(line(700)).min(1).max(max);
const identifier = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens');
export const slugSchema=identifier.min(2);
const isoDate = z.iso.date();
const hexColour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a six digit hex colour');
const httpsUrl = z.url({ protocol: /^https$/, message: 'Use a full https:// address' }).max(300);
/** A path inside this site. Never an external or script address. */
const sitePath = z.string().max(200).regex(/^\/(?!\/)[\w\-/#?=&.]*$/, 'Use a path that starts with /');

export const profileSchema = z.object({
  displayName: line(40),
  fullName: line(80),
  greeting: line(60),
  roles: z.array(line(40)).min(1).max(5),
  city: line(60),
  country: line(60),
  degreeShort: line(40),
  languages: z.array(line(30)).min(1).max(8),
  interests: z.array(line(40)).min(1).max(8),
  strongestLanguage: line(30),
  introduction: line(400),
  /** The oversized scroll lines, in order. */
  statement: z.array(line(80)).min(1).max(6),
  story: z.array(z.object({ id: slugSchema, title: line(80), body: line(500) })).min(1).max(6),
  motto: line(160),
});

export const availabilitySchema = z.object({
  status: z.enum(['open', 'limited', 'closed']),
  label: line(60),
  shortLabel: line(24),
  openTo: z.array(line(40)).max(8),
  note: optionalLine(240),
});

export const contactSchema = z.object({
  heading: line(120),
  introduction: line(300),
  email: z.email().max(120),
  links: z
    .array(z.object({ id: slugSchema, label: line(30), handle: line(60), url: httpsUrl }))
    .max(8),
});

export const educationSchema = z.object({
  institution: line(120),
  degree: line(80),
  branch: line(120),
  startYear: z.number().int().min(2000).max(2100),
  endYear: z.number().int().min(2000).max(2100),
  year: line(30),
  semester: line(30),
  /** Exact graduation date. The countdown appears only when this is set. */
  graduationDate: isoDate.nullable(),
  chapters: z
    .array(
      z.object({
        id: slugSchema,
        title: line(60),
        body: paragraphs(4),
        topics: z
          .array(z.object({ name: line(60), note: line(240), project: slugSchema.nullable() }))
          .max(8),
      }),
    )
    .min(1)
    .max(10),
});

export const projectSchema = z.object({
  slug: slugSchema,
  name: line(60),
  alias: optionalLine(60),
  /** Short line above the title. */
  kicker: line(80),
  role: line(80),
  /** One question or statement that opens the page. */
  headline: line(120),
  summary: line(280),
  problem: z.object({ title: line(100), body: paragraphs(4) }),
  demo: z.object({ title: line(80), introduction: line(300), notice: line(300) }),
  build: z.object({
    title: line(100),
    body: paragraphs(5),
    stack: z.array(z.object({ name: line(40), purpose: line(120) })).max(12),
    flow: z.array(z.object({ name: line(40), detail: line(200) })).max(8),
  }),
  evidence: z.object({
    title: line(100),
    body: z.array(line(700)).max(4),
    figures: z.array(z.object({ value: line(16), label: line(80), detail: line(240) })).max(4),
    /** Where the figures come from. Shown beside them, always. */
    source: optionalLine(320),
  }),
  lessons: z.array(z.object({ title: line(90), body: line(500) })).max(5),
  repository: z.object({
    /** Lookup name on the owner's GitHub account. */
    name: optionalLine(100),
    /** Only set after the page was reachable without signing in. */
    url: httpsUrl.nullable(),
    checkedOn: isoDate.nullable(),
  }),
  seo: z.object({ title: line(70), description: line(170) }),
});

export const skillClusterSchema = z.object({
  slug: slugSchema,
  name: line(40),
  summary: line(240),
  emphasis: z.boolean(),
  items: z
    .array(
      z.object({
        id: identifier,
        name: line(40),
        /** What it is for and how it is used, in plain words. No levels or percentages. */
        usage: line(320),
        emphasis: z.boolean(),
        projects: z.array(slugSchema).max(8),
        related: z.array(identifier).max(10),
      }),
    )
    .min(1)
    .max(14),
});

export const eventSchema = z.object({
  slug: slugSchema,
  title: line(80),
  subtitle: optionalLine(100),
  startDate: isoDate.nullable(),
  endDate: isoDate.nullable(),
  venue: optionalLine(140),
  organisers: z.array(line(100)).max(6),
  summary: line(400),
  colours: z.tuple([hexColour, hexColour]),
  project: slugSchema.nullable(),
  /** Uploaded certificate files, by asset id. Empty until the owner attaches them. */
  certificates: z.array(z.object({ assetId: z.uuid(), alt: line(240) })).max(4),
});

export const copySchema = z.object({
  home: z.object({ action: line(40), actionHref: sitePath }),
  projects: z.object({ title: line(80), introduction: line(300) }),
  skills: z.object({ title: line(80), introduction: line(300) }),
  achievements: z.object({ title: line(80), introduction: line(300), closing: line(160) }),
  education: z.object({ title: line(80), introduction: line(300) }),
  coding: z.object({ title: line(80), introduction: line(300) }),
  notFound: z.object({ title: line(80), body: line(240) }),
});

/** Kinds with exactly one entry, and kinds that hold a list. */
export const SINGLETONS = {
  profile: profileSchema,
  availability: availabilitySchema,
  contact: contactSchema,
  education: educationSchema,
  copy: copySchema,
} as const;
export const COLLECTIONS = {
  project: projectSchema,
  'skill-cluster': skillClusterSchema,
  event: eventSchema,
} as const;
export const CONTENT_SCHEMAS = { ...SINGLETONS, ...COLLECTIONS } as const;

export type SingletonKind = keyof typeof SINGLETONS;
export type CollectionKind = keyof typeof COLLECTIONS;
export type ContentKind = keyof typeof CONTENT_SCHEMAS;
export type ContentOf<K extends ContentKind> = z.infer<(typeof CONTENT_SCHEMAS)[K]>;

export type Profile = z.infer<typeof profileSchema>;
export type Availability = z.infer<typeof availabilitySchema>;
export type Contact = z.infer<typeof contactSchema>;
export type Education = z.infer<typeof educationSchema>;
export type Project = z.infer<typeof projectSchema>;
export type SkillCluster = z.infer<typeof skillClusterSchema>;
export type PortfolioEvent = z.infer<typeof eventSchema>;
export type SiteCopy = z.infer<typeof copySchema>;

/** Everything a public page may use. Always published content, never drafts, unless previewing. */
export interface SiteContent {
  profile: Profile;
  availability: Availability;
  contact: Contact;
  education: Education;
  copy: SiteCopy;
  projects: Project[];
  skills: SkillCluster[];
  events: PortfolioEvent[];
}

export const isSingleton = (kind: ContentKind): kind is SingletonKind => kind in SINGLETONS;
