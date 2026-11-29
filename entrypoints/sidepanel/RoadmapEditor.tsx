import { tutorialAction } from '../../lib/tutorial';
import { useState } from 'react';
import type { KnowledgeSpace, Library, SavedArticle } from '../../lib/library-model';
import { identifyArticle } from '../../lib/library-model';
import { pagesOf } from '../../lib/documents';
import { extractFromTab } from '../../lib/extract-from-tab';
import { getActiveTab } from '../../lib/active-tab';
import { mergeTopic, newTopic, parseRoadmap, type Objective, type Topic } from '../../lib/objective';
import { updateObjective } from '../../lib/objective-store';
import { useAction } from './useAction';
import { SaveStatus } from './SaveStatus';
export async function readPdf(file: File) {
  const { extractPdf } = await import('../../lib/import-pdf');
  return identifyArticle(await extractPdf(file, new AbortController().signal));
}
export async function readPage() {
  const tab = await getActiveTab();
  if (!tab) throw new Error('Open the syllabus webpage and click PKI on its toolbar.');
  return identifyArticle(await extractFromTab(tab));
}
export function ObjectiveSetup({ space }: { space: KnowledgeSpace }) {
  const action = useAction(),
    [name, setName] = useState(space.objective?.name ?? space.name),
    [goal, setGoal] = useState(space.objective?.goal ?? space.learningGoal),
    [date, setDate] = useState(space.objective?.date ?? ''),
    [daily, setDaily] = useState(space.objective?.daily ?? 30);
  return (
    <details className="card" data-tour={space.objective ? undefined : 'navigator'}>
      <summary>{space.objective ? 'Objective settings' : 'Add study objective'}</summary>
      <p>Give this space a roadmap and a study budget. The exam date is optional.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(async () => {
            await updateObjective(space.id, (o) => ({
              ...o,
              name: name.trim(),
              goal: goal.trim(),
              daily,
              date,
            }));
            tutorialAction('objective');
            return 'Objective saved.';
          });
        }}
      >
        <label>
          Objective name
          <input required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Objective goal
          <textarea required maxLength={600} value={goal} onChange={(e) => setGoal(e.target.value)} />
        </label>
        <label>
          Target date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Minutes available per day
          <input
            type="number"
            min={1}
            max={1440}
            value={daily}
            onChange={(e) => setDaily(Number(e.target.value))}
          />
        </label>
        <button>Save objective</button>
      </form>
      <SaveStatus state={action.state} />
    </details>
  );
}
export function RoadmapEditor({
  space,
  o,
  library,
  open,
}: {
  space: string;
  o: Objective;
  library: Library;
  open: (id: string, page?: number) => void;
}) {
  const [raw, setRaw] = useState(''),
    [preview, setPreview] = useState<Topic[]>([]),
    [paste, setPaste] = useState<{ id: string; text: string }>(),
    [source, setSource] = useState<SavedArticle>(),
    [merge, setMerge] = useState('');
  const action = useAction();
  function prepare(a?: SavedArticle) {
    setSource(a);
    const original = a ? undefined : { id: crypto.randomUUID(), text: raw };
    setPaste(original);
    let module = '';
    const rows = (a?.pages ? pagesOf(a) : [{ page: 0, text: a?.text ?? raw }]).flatMap((p) => {
      const parsed = parseRoadmap(p.text, a?.id ?? '', p.page);
      for (const t of parsed) {
        if (t.module) module = t.module;
        else t.module = module;
        if (original) t.source = original.id;
      }
      return parsed;
    });
    setPreview(rows);
  }
  function modify(t: Topic, change: Partial<Topic>) {
    setPreview((ps) => ps.map((p) => (p.id === t.id ? { ...p, ...change } : p)));
  }
  function reorder(list: Topic[], index: number, delta: number) {
    if (index < 0 || index + delta < 0 || index + delta >= list.length) return list;
    const next = [...list];
    const x = next.splice(index, 1)[0];
    if (x) next.splice(index + delta, 0, x);
    return next;
  }
  return (
    <details className="card">
      <summary>Syllabus and roadmap ({o.topics.length})</summary>
      <label>
        Paste syllabus or type topics
        <textarea
          maxLength={100000}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder={'Module 1\nRouting: distance vector, link state'}
        />
      </label>
      <button disabled={!raw.trim()} onClick={() => prepare()}>
        Preview syllabus
      </button>{' '}
      <button
        onClick={() => {
          setPaste(undefined);
          setSource(undefined);
          setPreview([newTopic('')]);
        }}
      >
        Add topic manually
      </button>
      <label>
        Syllabus PDF
        <input
          type="file"
          accept=".pdf"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f)
              void action.run(async () => {
                prepare(await readPdf(f));
                return 'Review the extracted topics below.';
              });
          }}
        />
      </label>
      <button
        onClick={() =>
          void action.run(async () => {
            prepare(await readPage());
            return 'Review the captured syllabus.';
          })
        }
      >
        Preview current syllabus webpage
      </button>
      {preview.length > 0 && (
        <section>
          <h3>Confirm roadmap changes</h3>
          <p>Review each heading and topic. Separate subtopics with a semicolon.</p>
          {preview.map((t, i) => (
            <fieldset key={t.id}>
              <legend>
                Topic {i + 1}
                {t.page ? ' · page ' + t.page : ''}
              </legend>
              <label>
                Module
                <input
                  maxLength={160}
                  value={t.module}
                  onChange={(e) => modify(t, { module: e.target.value })}
                />
              </label>
              <label>
                Topic name
                <input maxLength={500} value={t.name} onChange={(e) => modify(t, { name: e.target.value })} />
              </label>
              <label>
                Subtopics
                <input
                  value={t.subtopics.join(';')}
                  onChange={(e) => modify(t, { subtopics: e.target.value.split(';') })}
                />
              </label>
              <label>
                Familiarity
                <select
                  value={t.familiarity}
                  onChange={(e) => modify(t, { familiarity: e.target.value as Topic['familiarity'] })}
                >
                  {['New', 'Some familiarity', 'Familiar'].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>
                Estimated minutes
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={t.minutes}
                  onChange={(e) => modify(t, { minutes: Number(e.target.value) })}
                />
              </label>
              <button disabled={!i} onClick={() => setPreview(reorder(preview, i, -1))}>
                Move up
              </button>
              <button disabled={i === preview.length - 1} onClick={() => setPreview(reorder(preview, i, 1))}>
                Move down
              </button>
              <button onClick={() => setPreview(preview.filter((p) => p.id !== t.id))}>Discard row</button>
            </fieldset>
          ))}
          <button
            disabled={preview.some((t) => !t.name.trim() || t.minutes < 1)}
            onClick={() =>
              void action.run(async () => {
                await updateObjective(
                  space,
                  (current) => {
                    const ids = new Set(preview.map((t) => t.id));
                    const existing = current.topics.some((t) => ids.has(t.id));
                    return {
                      ...current,
                      ...(paste ? { syllabi: [...(current.syllabi ?? []), paste] } : {}),
                      topics: existing
                        ? current.topics.map((t) => preview.find((p) => p.id === t.id) ?? t)
                        : [...current.topics, ...preview],
                    };
                  },
                  source ? [source] : [],
                );
                setPreview([]);
                setRaw('');
                tutorialAction('roadmap');
                return 'Roadmap saved.';
              })
            }
          >
            Confirm topics
          </button>{' '}
          <button onClick={() => setPreview([])}>Cancel preview</button>
        </section>
      )}
      {o.topics.map((t, i) => (
        <details key={t.id}>
          <summary>
            {t.module} · {t.name}
          </summary>
          <p>{t.subtopics.join(' · ')}</p>
          {library.articles.some((a) => a.id === t.source) ? (
            <button onClick={() => open(t.source, t.page)}>
              Open syllabus {t.page ? '· page ' + t.page : ''}
            </button>
          ) : o.syllabi?.some((s) => s.id === t.source) ? (
            <details>
              <summary>Original pasted syllabus</summary>
              <pre className="article-text">{o.syllabi.find((s) => s.id === t.source)?.text}</pre>
            </details>
          ) : (
            <p>{t.source || 'Manually entered'}</p>
          )}
          <button
            onClick={() => {
              setPaste(undefined);
              setSource(undefined);
              setPreview([{ ...t }]);
            }}
          >
            Edit topic
          </button>
          <button
            disabled={!i}
            onClick={() =>
              void action.run(async () => {
                await updateObjective(space, (x) => ({
                  ...x,
                  topics: reorder(
                    x.topics,
                    x.topics.findIndex((v) => v.id === t.id),
                    -1,
                  ),
                }));
                return 'Order updated.';
              })
            }
          >
            Earlier in roadmap
          </button>
          <label>
            Merge into
            <select value={merge} onChange={(e) => setMerge(e.target.value)}>
              <option value="">Choose topic</option>
              {o.topics
                .filter((v) => v.id !== t.id)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
            </select>
          </label>
          <button
            disabled={!merge || merge === t.id}
            onClick={() =>
              void action.run(async () => {
                await updateObjective(space, (x) => mergeTopic(x, t.id, merge));
                setMerge('');
                return 'Topics merged.';
              })
            }
          >
            Merge topics
          </button>
          <button
            onClick={() => {
              if (confirm('Remove this topic, its mappings and topic activity? Source documents are kept.'))
                void action.run(async () => {
                  await updateObjective(space, (x) => mergeTopic(x, t.id, ''));
                  return 'Topic removed.';
                });
            }}
          >
            Remove topic
          </button>
        </details>
      ))}
      <SaveStatus state={action.state} />
    </details>
  );
}
