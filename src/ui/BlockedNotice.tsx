import type { BlockedMessage } from '../core';

/** Says why a delete was refused and where the record is used. */
export function BlockedNotice({ blocked }: { blocked: BlockedMessage }) {
  return (
    <div role="alert">
      <p>{blocked.title}</p>
      <ul>
        {blocked.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p>{blocked.hint}</p>
    </div>
  );
}
