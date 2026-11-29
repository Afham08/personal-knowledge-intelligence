import { tutorialAction } from '../../lib/tutorial';
import { matchMappedPassage } from '../../lib/topic-search';
import type { Chunk } from '../../lib/retrieval';
import { useState } from 'react';
import { parsePaper, repetition, type Objective, type Paper, type Question } from '../../lib/objective';
import type { SavedArticle } from '../../lib/library-model';
import { pagesOf } from '../../lib/documents';
import { updateObjective } from '../../lib/objective-store';
import { readPdf } from './RoadmapEditor';
import { useAction } from './useAction';
import { SaveStatus } from './SaveStatus';
export function QuestionBank({
  o,
  space,
  articles,
  open,
  chunks,
}: {
  chunks: Chunk[];
  o: Objective;
  space: string;
  articles: SavedArticle[];
  open: (id: string, page?: number) => void;
}) {
  const [batch, setBatch] = useState<{ a: SavedArticle; p: Paper }[]>([]),
    [selected, setSelected] = useState(''),
    [module, setModule] = useState('');
  const action = useAction();
  const current = batch[0];
  const all = o.papers.flatMap((p) => p.questions.map((q) => ({ p, q })));
  function draft(a: SavedArticle) {
    return {
      a,
      p: structuredClone(
        o.papers.find((p) => p.resource === a.id) ?? {
          resource: a.id,
          subject: o.name,
          session: '',
          questions: parsePaper(a, o.topics),
        },
      ),
    };
  }
  function change(p: Partial<Paper>) {
    setBatch((b) => b.map((row, i) => (i === 0 ? { ...row, p: { ...row.p, ...p } } : row)));
  }
  function edit(id: string, patch: Partial<Question>) {
    if (current)
      change({ questions: current.p.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) });
  }
  const group = (q: Question) =>
    o.topics.find((t) => t.id === q.topic && q.confirmed)?.module || q.module || 'Unassigned module';
  return (
    <details className="card">
      <summary>Previous-year question bank ({all.length})</summary>
      <p>
        Import papers, then compare each extracted question with the page. Only confirmed topic assignments
        contribute to frequency and marks.
      </p>
      {!current && (
        <>
          <label>
            Question paper PDFs
            <input
              type="file"
              accept=".pdf"
              multiple
              disabled={action.state.status === 'pending'}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                void action.run(async () => {
                  const next: ReturnType<typeof draft>[] = [];
                  for (const f of files) {
                    const row = draft(await readPdf(f));
                    if (!next.some((x) => x.a.id === row.a.id)) next.push(row);
                  }
                  setBatch(next);
                  return 'Review each paper before adding it.';
                });
              }}
            />
          </label>
          <label>
            Use a saved paper
            <select value={selected} onChange={(e) => setSelected(e.target.value)}>
              <option value="">Choose resource</option>
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={!selected}
            onClick={() => {
              const a = articles.find((a) => a.id === selected);
              if (a) setBatch([draft(a)]);
            }}
          >
            Review paper
          </button>
        </>
      )}
      {current && (
        <section key={current.a.id}>
          <h3>{current.a.title}</h3>
          <small>{batch.length} paper(s) awaiting review</small>
          <label>
            Subject
            <input
              maxLength={160}
              value={current.p.subject}
              onChange={(e) => change({ subject: e.target.value })}
            />
          </label>
          <label>
            Session or year (optional)
            <input
              maxLength={160}
              value={current.p.session}
              onChange={(e) => change({ session: e.target.value })}
            />
          </label>
          <details>
            <summary>Original extracted pages</summary>
            {(current.a.pages ? pagesOf(current.a) : [{ page: 0, text: current.a.text }]).map((p) => (
              <details key={p.page}>
                <summary>{p.page ? 'Page ' + p.page : 'Captured text'}</summary>
                <pre className="article-text">{p.text}</pre>
              </details>
            ))}
          </details>
          {!current.p.questions.length && (
            <p>No numbered questions were recognized. Copy each question from its source page below.</p>
          )}
          {current.p.questions.map((q) => (
            <fieldset key={q.id}>
              <legend>Question {q.number}</legend>
              <label>
                Number
                <input
                  maxLength={40}
                  value={q.number}
                  onChange={(e) => edit(q.id, { number: e.target.value })}
                />
              </label>
              <label>
                Wording
                <textarea
                  maxLength={10000}
                  value={q.text}
                  onChange={(e) => edit(q.id, { text: e.target.value })}
                />
              </label>
              <label>
                Module as printed
                <input
                  maxLength={160}
                  value={q.module}
                  onChange={(e) => edit(q.id, { module: e.target.value })}
                />
              </label>
              <label>
                Printed marks
                <input
                  type="number"
                  min={0}
                  value={q.marks ?? ''}
                  onChange={(e) =>
                    edit(q.id, { marks: e.target.value === '' ? null : Number(e.target.value) })
                  }
                />
              </label>
              <label>
                Source page
                <select value={q.page} onChange={(e) => edit(q.id, { page: Number(e.target.value) })}>
                  <option value={0}>Unspecified</option>
                  {current.a.pages?.map((p) => <option key={p.page}>{p.page}</option>)}
                </select>
              </label>
              <label>
                Topic assignment
                <select
                  value={q.topic}
                  onChange={(e) => edit(q.id, { topic: e.target.value, confirmed: false })}
                >
                  <option value="">Unmapped</option>
                  {o.topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={action.state.status === 'pending'}
                onClick={() =>
                  void action.run(async () => {
                    const match = await matchMappedPassage(o, chunks, q.text);
                    if (!match) return 'No unambiguous match in confirmed passages.';
                    edit(q.id, { topic: match.topic, confirmed: false });
                    return (
                      match.mode +
                      ' suggestion for Q' +
                      q.number +
                      ' · ' +
                      match.passage.title +
                      ' · ' +
                      match.passage.text
                    );
                  })
                }
              >
                Suggest from mapped notes
              </button>
              {q.topic && (
                <label>
                  <input
                    type="checkbox"
                    checked={q.confirmed}
                    onChange={(e) => edit(q.id, { confirmed: e.target.checked })}
                  />{' '}
                  Confirm this mapping
                </label>
              )}
              <button onClick={() => change({ questions: current.p.questions.filter((v) => v.id !== q.id) })}>
                Discard question
              </button>
            </fieldset>
          ))}
          <button
            onClick={() =>
              change({
                questions: [
                  ...current.p.questions,
                  {
                    id: crypto.randomUUID(),
                    number: '',
                    module: '',
                    text: '',
                    page: 0,
                    marks: null,
                    topic: '',
                    confirmed: false,
                  },
                ],
              })
            }
          >
            Add question from source
          </button>
          <button
            disabled={!current.p.questions.length || current.p.questions.some((q) => !q.text.trim())}
            onClick={() =>
              void action.run(async () => {
                await updateObjective(
                  space,
                  (x) => ({
                    ...x,
                    papers: [...x.papers.filter((p) => p.resource !== current.a.id), current.p],
                  }),
                  [current.a],
                );
                setBatch((b) => b.slice(1));
                tutorialAction('paper');
                return 'Paper saved.';
              })
            }
          >
            Save reviewed paper
          </button>
          <button onClick={() => setBatch((b) => b.slice(1))}>Skip paper</button>
        </section>
      )}
      {!!all.length && (
        <label>
          Bank module
          <select value={module} onChange={(e) => setModule(e.target.value)}>
            <option value="">All modules</option>
            {[...new Set(all.map((v) => group(v.q)))].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      )}
      {all
        .filter(({ q }) => !module || group(q) === module)
        .map(({ p, q }) => (
          <details key={p.resource + q.id}>
            <summary>
              {group(q)} · Q{q.number} · {q.text.slice(0, 65)}
            </summary>
            <p>{q.text}</p>
            <p>
              {p.subject} · {p.session || 'Session unspecified'} ·{' '}
              {q.marks === null ? 'Marks unspecified' : q.marks + ' marks'}
            </p>
            <p>
              {q.confirmed ? 'Confirmed' : 'Unconfirmed'} ·{' '}
              {o.topics.find((t) => t.id === q.topic)?.name ?? 'No topic'}
            </p>
            {all
              .filter((v) => v.p.resource !== p.resource && repetition(q.text, v.q.text))
              .map((v) => (
                <p key={v.q.id}>
                  {repetition(q.text, v.q.text)} · {articles.find((a) => a.id === v.p.resource)?.title} · Q
                  {v.q.number}
                </p>
              ))}
            <button onClick={() => open(p.resource, q.page)}>
              Read source {q.page ? '· page ' + q.page : ''}
            </button>
            <button
              onClick={() => {
                const a = articles.find((a) => a.id === p.resource);
                if (a) setBatch([draft(a)]);
              }}
            >
              Correct paper
            </button>
          </details>
        ))}
      <SaveStatus state={action.state} />
    </details>
  );
}
