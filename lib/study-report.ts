import { priorities, type Objective } from './objective.ts';
import type { SavedArticle } from './library-model';
import type { revisionQueue } from './revision';
export type Queue = ReturnType<typeof revisionQueue>;
export function topicCards(o: Objective, topic: string, articles: SavedArticle[], queue: Queue) {
  const urls = new Set(
    o.maps.filter((m) => m.topic === topic).map((m) => articles.find((a) => a.id === m.resource)?.url),
  );
  return queue.filter((r) => urls.has(r.card.url));
}
export function studyReport(
  o: Objective,
  articles: SavedArticle[],
  queue: Queue,
  now = new Date(),
  stats = { highlights: 0, attemptedRecall: 0 },
) {
  const lines = [
    '# ' + o.name,
    o.goal,
    'Generated ' + now.toLocaleDateString(),
    o.date ? 'Target date: ' + o.date : 'No target date',
    'Daily study budget (estimate): ' + o.daily + ' minutes',
    '## Roadmap',
  ];
  for (const row of priorities(o)) {
    const { t } = row;
    lines.push(
      '### ' + [t.module, t.name].filter(Boolean).join(' / '),
      'Subtopics: ' + (t.subtopics.join(', ') || 'none recorded'),
      'Status: ' +
        (t.studied ? 'Marked studied on ' + new Date(t.studied).toLocaleDateString() : 'Not marked studied'),
      row.materials.length ? 'Confirmed material:' : 'Resource gap: no confirmed material.',
    );
    for (const m of row.materials) lines.push('- ' + m.label + ' — ' + m.text);
    for (const p of o.papers)
      for (const q of p.questions.filter((q) => q.confirmed && q.topic === t.id))
        lines.push(
          '- ' +
            (articles.find((a) => a.id === p.resource)?.title ?? 'Paper') +
            ' · ' +
            (p.session || 'session unspecified') +
            ' · Q' +
            q.number +
            (q.page ? ' · page ' + q.page : '') +
            ' · ' +
            q.text +
            (q.marks === null ? '' : ' (' + q.marks + ' marks)'),
        );
    if (!row.qs.length) lines.push('No confirmed questions from the imported papers.');
  }
  lines.push(
    '## Saved sources',
    ...articles.map((a) => '- ' + a.title + ' · ' + (a.pages ? 'Local PDF' : a.url)),
    '## Activity',
  );
  for (const a of [...o.activity].sort((a, b) => a.at - b.at))
    lines.push(
      '- ' +
        new Date(a.at).toLocaleDateString() +
        ' · ' +
        a.kind +
        ' · ' +
        (o.topics.find((t) => t.id === a.topic)?.name ?? 'Topic') +
        ' · ' +
        (a.kind === 'attempted'
          ? (o.papers.flatMap((p) => p.questions).find((q) => q.id === a.ref)?.text ?? 'Archived question')
          : a.ref),
    );
  lines.push(
    '## Recall and revision in this space',
    'Saved highlights: ' + stats.highlights,
    'Distinct recall questions with a saved answer or assessment: ' + stats.attemptedRecall,
    'Recorded session completions ending in this space: ' +
      queue.reduce((n, r) => n + r.history.filter((h) => h.completedSession).length, 0),
  );
  for (const r of queue)
    for (const h of r.history)
      lines.push(
        '- ' +
          new Date(h.at).toLocaleDateString() +
          ' · ' +
          r.card.question +
          ' · ' +
          (r.overrides.get(h.id) ?? h.verdict) +
          (r.overrides.has(h.id) ? ' (user corrected)' : ''),
      );
  lines.push('Dates and ratings describe recorded actions. Study time is an estimate.');
  return lines.join('\n\n');
}
