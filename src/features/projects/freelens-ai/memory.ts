export const briefs = ['What should we deliver?', 'Where do we send it?', 'Who signs it off?'];
const banks = [
  { brief: 'Build a foldout map.', delivery: 'Use the field kit folder.', review: 'The editor signs off.' },
  {
    brief: 'Design a two-colour poster.',
    delivery: 'Use the print queue.',
    review: 'The producer signs off.',
  },
];
export function recall(agency: number, question: number, retained: boolean) {
  const bank = banks[agency]!;
  const docs = [bank.brief, bank.delivery, ...(retained ? [bank.review] : [])];
  const ids = question === 0 ? [0, 1] : question === 1 ? [1] : retained ? [2] : [];
  return {
    docs,
    ids,
    missing: bank.review,
    answer: ids.length
      ? ids.map((i) => docs[i]).join(' ')
      : 'No reviewer is recorded in this agency’s memory.',
  };
}
