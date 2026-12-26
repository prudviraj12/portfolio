import type { SiteContent } from '../schema';
import { events } from './events';
import { availability, contact, copy, education, profile } from './profile';
import { projects } from './projects';
import { skills } from './skills';

/** The approved starting content. Used to fill an empty database and as a fallback when none is reachable. */
export const seedContent: SiteContent = {
  profile,
  availability,
  contact,
  education,
  copy,
  projects,
  skills,
  events,
};
