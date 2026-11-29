import { useState } from 'react';
import {
  emptyObjective,
  parseRoadmap,
  parsePaper,
  priorities,
  studyDemoPaper,
  type Objective,
} from '../../lib/objective';
function sample(): Objective {
  const o = emptyObjective(
    'Computer Networks · demonstration',
    'Explain why routes change and how a receiver detects damaged frames.',
  );
  o.topics = parseRoadmap(
    'Module 1: Network layer\nDistance vector routing: neighbor updates\nModule 2: Link layer\nError detection: checksums',
  );
  const [route] = o.topics;
  o.maps = [
    {
      topic: route!.id,
      resource: 'sample-notes',
      ref: 'notes/0',
      label: 'Fictional lecture notes · page 1',
      text: 'In distance vector routing, each router compares the cost reported by its neighbor with its own current route. A cheaper path can replace the current one.',
    },
  ];
  o.papers = ['Practice A', 'Practice B'].map((title, i) => {
    const a = studyDemoPaper(
      title,
      'Module 1\n1. Explain distance vector routing. (5 marks)' +
        (i ? '' : '\nModule 2\n2. Describe error detection using checksums. (3 marks)'),
    );
    return {
      resource: a.id,
      subject: 'Computer Networks',
      session: title,
      questions: parsePaper(a, o.topics).map((q) => ({ ...q, confirmed: !!q.topic })),
    };
  });
  return o;
}
export function NetworksDemo() {
  const [o, set] = useState(sample),
    [active, choose] = useState(''),
    [answer, write] = useState('');
  const rows = priorities(o),
    row = rows.find((r) => r.t.id === active) ?? rows[0]!;
  return (
    <details className="card">
      <summary>Try a Computer Networks study objective</summary>
      <p>
        Offline example with original notes and two fictional practice papers. Your personal records stay
        separate.
      </p>
      <h3>{o.name}</h3>
      <p>{o.goal}</p>
      <p>
        Recommended: {rows[0]?.t.name} · {rows[0]?.reasons.join(' · ')}
      </p>
      <label>
        Demo topic
        <select
          value={row.t.id}
          onChange={(e) => {
            choose(e.target.value);
            write('');
          }}
        >
          {rows.map((r) => (
            <option key={r.t.id} value={r.t.id}>
              {r.t.module} · {r.t.name}
            </option>
          ))}
        </select>
      </label>
      {row.materials.map((m) => (
        <blockquote key={m.ref}>{m.text}</blockquote>
      ))}
      {!row.materials.length && <p>Resource gap: find a lecture note on checksums.</p>}
      {o.papers.map((p) => (
        <p key={p.resource}>
          {p.session} ·{' '}
          {p.questions
            .filter((q) => q.topic === row.t.id)
            .map((q) => 'Q' + q.number + ' · page ' + q.page + ' · ' + q.text + ' (' + q.marks + ' marks)')
            .join(' ') || 'No mapped question'}
        </p>
      ))}
      <label>
        Practice from memory
        <textarea value={answer} onChange={(e) => write(e.target.value)} />
      </label>
      <button
        disabled={!!row.t.studied}
        onClick={() =>
          set({ ...o, topics: o.topics.map((t) => (t.id === row.t.id ? { ...t, studied: Date.now() } : t)) })
        }
      >
        Mark demo topic studied
      </button>
      <button
        onClick={() => {
          set(sample());
          choose('');
          write('');
        }}
      >
        Reset example
      </button>
    </details>
  );
}
