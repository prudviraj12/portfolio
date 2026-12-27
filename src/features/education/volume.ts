import { Leaves } from './leaves';

/**
 * The book itself, shared by the page and the scene. The page tells it what the visitor does, the scene moves it and
 * draws it. React is only asked when another chapter is open, never while a sheet is in the air.
 */
export const volume = {
  leaves: new Leaves(5),
  /** Counts up when the words have changed, so that the pages are printed again. */
  edition: 0,
  /** Stamped into the cloth. */
  title: '',
  years: '',
  /** The pointer rests on the closed book, which then opens a little. */
  touched: false,
};
