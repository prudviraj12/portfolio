import type { ProjectViewProps } from '../registry';
import { Claim } from './Claim';
import { Entries } from './Entries';
import { Hall } from './Hall';
import { Reading } from './Reading';
import { Sequence } from './Sequence';

/**
 * One hall, ruled like a ledger, where piles of receipts stand like the bars of a chart. A receipt is read in it, a
 * claim is followed through it, the record is printed in it, and what was learned rests on its highest piles.
 */
export default function Ledgerly({ project }: ProjectViewProps) {
  return (
    <>
      <Hall />
      <Reading project={project} />
      <Claim demo={project.demo} />
      <Sequence build={project.build} />
      <Entries lessons={project.lessons} evidence={project.evidence} />
    </>
  );
}
