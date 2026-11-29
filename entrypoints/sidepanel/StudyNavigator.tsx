import { tutorialAction } from '../../lib/tutorial';
import { matchMappedPassage } from '../../lib/topic-search';
import { useEffect, useMemo, useState } from 'react';
import { chunksFor, type Chunk } from '../../lib/retrieval';
import { search } from '../../lib/knowledge-store';
import { revisionQueue } from '../../lib/revision';
import { articleFingerprint, reopenReview } from '../../lib/ai/analysis';
import { reviewsFor } from '../../lib/ai/local-store';
import { identifyArticle, type Library, type KnowledgeSpace } from '../../lib/library-model';
import type { ExtractedArticle } from '../../lib/article';
import { annotateCurrent } from '../../lib/annotation-actions';
import {
  daysLeft,
  priorities,
  schedule,
  suggestTopic,
  type Mapping,
  type Objective,
} from '../../lib/objective';
import { TopicExplanation } from './TopicExplanation';
import { spaceProgress } from '../../lib/study';
import { studyReport, topicCards } from '../../lib/study-report';
import { updateObjective } from '../../lib/objective-store';
import { useKnowledge } from './Intelligence';
import { useStudy } from './useStudy';
import { ObjectiveSetup, RoadmapEditor, readPage, readPdf } from './RoadmapEditor';
import { QuestionBank } from './QuestionBank';
import { useAction } from './useAction';
import { SaveStatus } from './SaveStatus';
type Props = {
  model: string;
  space: KnowledgeSpace;
  library: Library;
  home: boolean;
  open: (id: string, page?: number) => void;
  go: () => void;
};
const insertMap = (o: Objective, m: Mapping) => ({
  ...o,
  maps: [...o.maps.filter((x) => !(x.ref === m.ref && x.resource === m.resource && x.topic === m.topic)), m],
});
export function StudyNavigator(props: Props) {
  if (!props.space.objective) return props.home ? null : <ObjectiveSetup space={props.space} />;
  return <Navigator {...props} o={props.space.objective} />;
}
function Navigator({ space, library, home, open, go, o, model }: Props & { o: Objective }) {
  const action = useAction(),
    { data } = useKnowledge(),
    { records } = useStudy();
  const articles = useMemo(
    () =>
      library.articles.filter((a) =>
        library.links.some((l) => l.spaceId === space.id && l.articleId === a.id),
      ),
    [library, space.id],
  );
  const chunks = useMemo(() => chunksFor(library, space.id), [library, space.id]);
  const queue = useMemo(
    () => revisionQueue(data, Object.values(records)).filter((r) => r.card.spaceId === space.id),
    [data, records, space.id],
  );
  const due = new Set(
    o.topics
      .filter((t) => topicCards(o, t.id, articles, queue).some((r) => r.due <= Date.now()))
      .map((t) => t.id),
  );
  const ranked = priorities(o, due);
  const [focus, setFocus] = useState(''),
    [session, start] = useState(false),
    [hits, setHits] = useState<{ topic: string; rows: Chunk[] }>({ topic: '', rows: [] }),
    [manual, setManual] = useState(''),
    [web, setWeb] = useState<ExtractedArticle>(),
    [attempt, setAttempt] = useState(''),
    [examQ, setExamQ] = useState('');
  const row = ranked.find((r) => r.t.id === focus) ?? ranked[0],
    topic = row?.t;
  const [matchMode, setMatchMode] = useState('');
  const materialChunks = chunks.filter(
    (c) =>
      !o.papers.some((p) => p.resource === c.articleId) && !o.topics.some((t) => t.source === c.articleId),
  );
  useEffect(() => {
    setHits({ topic: '', rows: [] });
    setManual('');
    setAttempt('');
    setExamQ('');
  }, [topic?.id]);
  async function change(f: (x: Objective) => Objective, msg: string) {
    await updateObjective(space.id, f);
    return msg;
  }
  async function suggest() {
    if (!topic) return '';
    const r = await search(
      materialChunks,
      [topic.name, ...topic.subtopics].join(' '),
      new AbortController().signal,
    );
    const extra: Chunk[] = [];
    for (const a of articles.filter((a) => materialChunks.some((c) => c.articleId === a.id))) {
      const term = (s: string) => suggestTopic(s, o.topics)?.t.id === topic.id;
      for (const review of await reviewsFor(await articleFingerprint(a))) {
        if (review.goal !== o.goal) continue;
        const result = await reopenReview(a, review);
        for (const c of result.analysis.concepts) {
          const p = result.passages.find((p) => p.id === c.evidence);
          if (p && term(c.term + ' ' + c.explanation + ' ' + p.text))
            extra.push({
              articleId: a.id,
              url: a.url,
              start: 0,
              id: a.id + '/analysis/' + review.savedAt + '/' + c.term,
              title: a.title + ' · analysis: ' + c.term,
              text: p.text,
            });
        }
      }
      for (const { card } of queue.filter(
        (r) => r.card.url === a.url && term(r.card.question + ' ' + r.card.passage),
      ))
        extra.push({
          articleId: a.id,
          title: a.title + ' · recall: ' + card.question,
          url: a.url,
          start: 0,
          id: a.id + '/recall/' + card.question,
          text: card.passage,
        });
    }
    setHits({ topic: topic.id, rows: [...r.hits, ...extra] });
    setMatchMode(r.mode);
    return 'Inspect the evidence before confirming a mapping.';
  }
  function confirmMap(c: Chunk) {
    if (topic)
      void action.run(async () => {
        const msg = await change(
          (x) =>
            insertMap(x, {
              topic: topic.id,
              ref: c.id,
              resource: c.articleId,
              label: c.title,
              text: c.text.slice(0, 2000),
            }),
          'Material mapped.',
        );
        tutorialAction('mapping');
        return msg;
      });
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob(
        [
          studyReport(o, articles, queue, new Date(), {
            highlights: library.highlights?.filter((h) => h.spaceId === space.id).length ?? 0,
            attemptedRecall: spaceProgress(Object.values(records), space.id).attempts,
          }),
        ],
        { type: 'text/markdown' },
      ),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'PKI-study-report.md';
    a.click();
    tutorialAction('report');
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  const cards = topic ? topicCards(o, topic.id, articles, queue) : [];
  const target = daysLeft(o.date),
    studied = o.topics.filter((t) => t.studied).length;
  const picked = row?.qs.find((q) => q.id === examQ) ?? row?.qs[0];
  const recommendation = ranked.find((r) => !r.t.studied || due.has(r.t.id));
  return (
    <section className="card" data-tour="navigator" aria-label="Study navigator">
      <h2>{o.name}</h2>
      <p>{o.goal}</p>
      <p>
        {studied}/{o.topics.length} topics marked studied · {due.size} topics with due practice
        {target === null ? '' : target < 0 ? ' · Target date has passed' : ' · ' + target + ' days to target'}
      </p>
      {recommendation && (
        <p>
          <strong>Recommended: {recommendation.t.name}</strong>
          <br />
          {recommendation.reasons.join(' · ')}
        </p>
      )}
      {!topic && <p>Build your roadmap from a syllabus or enter a topic to begin.</p>}
      {home && !topic && <button onClick={go}>Open roadmap</button>}
      {topic && (
        <>
          <label>
            Study topic
            <select value={topic.id} onChange={(e) => setFocus(e.target.value)}>
              {o.topics.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.module} · {t.name}
                </option>
              ))}
            </select>
          </label>
          <button
            className="button-primary"
            onClick={() => {
              setFocus(topic.id);
              start(!session);
              if (!session) tutorialAction('study-now');
            }}
          >
            {session ? 'Close study session' : 'Study now'}
          </button>
        </>
      )}
      {home && topic && (
        <details>
          <summary>Compare current webpage to objective</summary>
          <button
            onClick={() =>
              void action.run(async () => {
                const a = await readPage();
                setWeb(a);
                const mapped = await matchMappedPassage(o, chunks, a.title + ' ' + a.text.slice(0, 700));
                if (mapped) {
                  setFocus(mapped.topic);
                  return mapped.mode + ' suggestion · ' + mapped.passage.title + ' · ' + mapped.passage.text;
                }
                const best = suggestTopic(a.title + ' ' + a.text.slice(0, 3000), o.topics);
                if (best) setFocus(best.t.id);
                return best
                  ? 'Suggested ' + best.t.name + ' · matching words: ' + best.common.join(', ')
                  : 'No clear keyword match. Select a topic manually.';
              })
            }
          >
            Check current webpage
          </button>
          {web && topic && (
            <>
              <p>
                {web.title} ·{' '}
                {row!.materials.length ? 'Existing material for this topic' : 'Potential resource gap'}
              </p>
              {row!.qs.map((q) => (
                <p key={q.id}>
                  Q{q.number} · {q.text}{' '}
                  <button
                    onClick={() =>
                      open(o.papers.find((p) => p.questions.some((x) => x.id === q.id))!.resource, q.page)
                    }
                  >
                    Read question source
                  </button>
                </p>
              ))}
              <button
                onClick={() =>
                  void action.run(async () => {
                    const capture = await identifyArticle(web);
                    const a = library.articles.find((v) => v.id === capture.id) ?? capture;
                    await updateObjective(
                      space.id,
                      (x) =>
                        insertMap(x, {
                          topic: topic.id,
                          resource: a.id,
                          ref: a.id + '/0',
                          label: a.title,
                          text: a.text.slice(0, 700),
                        }),
                      [a],
                    );
                    return 'Page saved to topic.';
                  })
                }
              >
                Save page to topic
              </button>
              <button
                onClick={() => void action.run(() => annotateCurrent(space.id, 'gold', '', true, topic.id))}
              >
                Save current selection to topic
              </button>
              <button onClick={() => void action.run(suggest)}>Find related lecture passages</button>
            </>
          )}
        </details>
      )}
      {!home && (
        <>
          <ObjectiveSetup space={space} />
          <RoadmapEditor space={space.id} o={o} library={library} open={open} />
          <QuestionBank o={o} space={space.id} articles={articles} chunks={chunks} open={open} />
        </>
      )}
      {topic && (!home || session) && (
        <section>
          <h3>{topic.name}</h3>
          <p>{[topic.module, ...topic.subtopics].filter(Boolean).join(' · ')}</p>
          <p>
            {topic.familiarity} · {topic.minutes} min estimated ·{' '}
            {topic.studied ? 'Marked studied' : 'Not marked studied'}
          </p>
          <button
            onClick={() =>
              void action.run(() =>
                change(
                  (x) => ({
                    ...x,
                    topics: x.topics.map((t) => (t.id === topic.id ? { ...t, priority: !t.priority } : t)),
                  }),
                  'Priority updated.',
                ),
              )
            }
          >
            {topic.priority ? 'Unpin priority' : 'Pin priority'}
          </button>
          <details open={session || undefined}>
            <summary>Topic materials and evidence ({row!.materials.length})</summary>
            {!row!.materials.length && (
              <p>No confirmed material. Import notes or inspect suggestions below.</p>
            )}
            {row!.materials.map((m) => (
              <details key={m.resource + m.ref}>
                <summary>{m.label}</summary>
                <p>Saved evidence at confirmation</p>
                <blockquote>{m.text}</blockquote>
                <button
                  onClick={() => {
                    open(m.resource);
                  }}
                >
                  Open reader, analysis and recall
                </button>
                <button
                  onClick={() =>
                    void action.run(() =>
                      change(
                        (x) => ({
                          ...x,
                          activity: [
                            ...x.activity,
                            { topic: topic.id, at: Date.now(), kind: 'reviewed', ref: m.label },
                          ],
                        }),
                        'Resource review recorded.',
                      ),
                    )
                  }
                >
                  Record resource reviewed
                </button>
                <button
                  onClick={() =>
                    void action.run(() =>
                      change(
                        (x) => ({
                          ...x,
                          maps: x.maps.filter(
                            (v) => !(v.topic === m.topic && v.ref === m.ref && v.resource === m.resource),
                          ),
                        }),
                        'Mapping removed.',
                      ),
                    )
                  }
                >
                  Remove mapping
                </button>
              </details>
            ))}
            <label>
              Import lecture notes
              <input
                type="file"
                accept=".pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f)
                    void action.run(async () => {
                      const a = await readPdf(f);
                      await updateObjective(space.id, (x) => x, [a]);
                      tutorialAction('lecture');
                      return 'Notes imported. Inspect suggested or manually selected passages.';
                    });
                }}
              />
            </label>
            <button onClick={() => void action.run(suggest)}>Suggest topic material</button>
            <label>
              Or choose a source passage
              <select value={manual} onChange={(e) => setManual(e.target.value)}>
                <option value="">Choose passage</option>
                {materialChunks.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.title}: {c.text.slice(0, 45)}
                  </option>
                ))}
              </select>
            </label>
            {manual && materialChunks.find((c) => c.id === manual) && (
              <>
                <p>{materialChunks.find((c) => c.id === manual)!.text}</p>
                <button onClick={() => confirmMap(materialChunks.find((c) => c.id === manual)!)}>
                  Confirm chosen passage
                </button>
              </>
            )}
          </details>
          {session && (
            <>
              <TopicExplanation
                key={JSON.stringify([model, topic.id, row!.materials])}
                topic={topic.name}
                maps={row!.materials}
                model={model}
              />
              <h4>Exam practice</h4>
              {picked ? (
                <>
                  <label>
                    Question
                    <select
                      value={picked.id}
                      onChange={(e) => {
                        setExamQ(e.target.value);
                        setAttempt('');
                      }}
                    >
                      {row!.qs.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.number} · {q.text}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>{picked.text}</p>
                  <label>
                    Answer from memory
                    <textarea value={attempt} onChange={(e) => setAttempt(e.target.value)} />
                  </label>
                  <button
                    disabled={!attempt.trim()}
                    onClick={() =>
                      void action.run(async () => {
                        await change(
                          (x) => ({
                            ...x,
                            activity: [
                              ...x.activity,
                              { topic: topic.id, kind: 'attempted', at: Date.now(), ref: picked.id },
                            ],
                          }),
                          '',
                        );
                        setAttempt('');
                        tutorialAction('exam');
                        return 'Attempt recorded. This exercise is ungraded.';
                      })
                    }
                  >
                    Record exam attempt
                  </button>
                </>
              ) : (
                <p>No confirmed paper questions for this topic.</p>
              )}
              <p>
                {cards.length} recall items from mapped resources ·{' '}
                {cards.filter((c) => c.latest === 'Correct').length} most recently rated Correct. Use the
                saved reader to practice or Daily review for due items.
              </p>
              <p>
                For a source-grounded explanation or recall question, open a mapped reader and choose Analyze
                with AI or Open saved analysis.
              </p>
              <button
                disabled={!!topic.studied}
                onClick={() =>
                  void action.run(() =>
                    change(
                      (x) => ({
                        ...x,
                        topics: x.topics.map((t) => (t.id === topic.id ? { ...t, studied: Date.now() } : t)),
                        activity: [
                          ...x.activity,
                          { topic: topic.id, at: Date.now(), kind: 'studied', ref: topic.name },
                        ],
                      }),
                      'Topic marked studied by you.',
                    ),
                  )
                }
              >
                Mark as studied
              </button>
              {recommendation && recommendation.t.id !== topic.id && (
                <button onClick={() => setFocus(recommendation.t.id)}>
                  Study next: {recommendation.t.name}
                </button>
              )}
            </>
          )}
        </section>
      )}
      {hits.rows.length > 0 && topic && hits.topic === topic.id && (
        <details open>
          <summary>
            {matchMode} suggestions for {topic.name}
          </summary>
          {hits.rows.map((c) => (
            <details key={c.id}>
              <summary>{c.title}</summary>
              <p>{c.text}</p>
              <button onClick={() => confirmMap(c)}>Confirm mapping to {topic.name}</button>
            </details>
          ))}
        </details>
      )}
      {!home && (
        <details>
          <summary>Progress, gaps and estimated schedule</summary>
          <p>
            {ranked.filter((r) => !r.materials.length).length} material gaps ·{' '}
            {ranked.filter((r) => !r.qs.length).length} topics without confirmed past questions. Frequency
            describes only imported papers.
          </p>
          {ranked.map((r) => (
            <p key={r.t.id}>
              <strong>{r.t.name}</strong> · {r.reasons.join(' · ')}
            </p>
          ))}
          <h4>Estimated plan</h4>
          <p>
            Day 1 is today. The plan divides remaining topic estimates across {o.daily} minutes per day;
            review those estimates in the roadmap.
          </p>
          {schedule(o).map((s, i) => (
            <p key={i}>
              Day {s.first}
              {s.last !== s.first ? '–' + s.last : ''}: {s.name} · {s.minutes} min
              {s.late ? ' · exceeds available days' : ''}
            </p>
          ))}
          <button onClick={download}>Export study report</button>
        </details>
      )}
      <SaveStatus state={action.state} />
    </section>
  );
}
