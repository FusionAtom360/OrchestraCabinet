import { useEffect, useState } from 'react';
import { pinnedLinksSchema, type PinnedLink } from '../core';
import { getPinnedLinks, savePinnedLinks } from '../data';

const MAX_LINKS = 10;

/** Admin-only editor for the links pinned on Home. One read on open; saves go through history. */
export function PinnedLinksEditor() {
  const [links, setLinks] = useState<PinnedLink[] | null>(null);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let live = true;
    getPinnedLinks()
      .then((l) => live && setLinks(l))
      .catch(() => live && setProblem('The pinned links could not be loaded.'));
    return () => {
      live = false;
    };
  }, []);

  const change = (i: number, field: keyof PinnedLink, value: string) =>
    setLinks((cur) => (cur ?? []).map((l, j) => (j === i ? { ...l, [field]: value } : l)));

  async function save() {
    setNotice('');
    const parsed = pinnedLinksSchema.safeParse({ links });
    if (!parsed.success) {
      setProblem('Every link needs a label and a web address that starts with https://.');
      return;
    }
    setProblem('');
    try {
      await savePinnedLinks(parsed.data.links);
      setLinks(parsed.data.links);
      setNotice('Saved the pinned links. They show on Home.');
    } catch {
      setProblem('The pinned links could not be saved. Try again.');
    }
  }

  return (
    <section aria-labelledby="pinned-links-heading">
      <h2 id="pinned-links-heading">Pinned links on Home</h2>
      <p>
        These links appear on Home for everyone. Use the OneDrive share link of the Librarian
        folder.
      </p>
      {notice && <p role="status">{notice}</p>}
      {problem && <p role="alert">{problem}</p>}
      {links === null && !problem && <p className="muted">Loading…</p>}
      {links && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          noValidate
        >
          {links.map((l, i) => (
            <div className="history-filters" key={i}>
              <div>
                <label htmlFor={`pin-label-${i}`}>{`Label for link ${i + 1}`}</label>
                <input
                  id={`pin-label-${i}`}
                  value={l.label}
                  onChange={(e) => change(i, 'label', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor={`pin-url-${i}`}>{`Web address for link ${i + 1}`}</label>
                <input
                  id={`pin-url-${i}`}
                  type="url"
                  value={l.url}
                  onChange={(e) => change(i, 'url', e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={() => setLinks(links.filter((_, j) => j !== i))}
              >{`Remove link ${i + 1}`}</button>
            </div>
          ))}
          <p>
            <button
              type="button"
              disabled={links.length >= MAX_LINKS}
              onClick={() => setLinks([...links, { label: '', url: '' }])}
            >
              Add link
            </button>{' '}
            <button type="submit">Save pinned links</button>
          </p>
        </form>
      )}
    </section>
  );
}
