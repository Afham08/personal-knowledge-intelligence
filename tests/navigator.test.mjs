import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyObjective,
  newTopic,
  parseRoadmap,
  parsePaper,
  repetition,
  suggestTopic,
  mergeTopic,
  priorities,
  schedule,
  validObjective,
} from '../lib/objective.ts';
import { studyReport } from '../lib/study-report.ts';
import { assemblePages } from '../lib/documents.ts';
import { fromStorage, mergeBackup, validateLibrary } from '../lib/backup.ts';
import { attachArticle, identifyArticle } from '../lib/library-model.ts';
const subject = () => ({
  ...emptyObjective('Networks', 'Compare network mechanisms'),
  topics: parseRoadmap(
    'Module I\nRouting: distance vector, link state\n  - path costs\nModule II\nChecksums',
  ),
});
const paper = {
  id: 'paper',
  title: 'Practice A',
  url: 'https://example.org/a',
  ...assemblePages([
    { page: 2, text: 'Module I\nQ.1(a) Explain routing. (5 marks)\nb) Compare path costs.' },
    { page: 4, text: 'Module II\n2. Calculate the checksum.\nInclude your working.' },
  ]),
};
test('syllabus hierarchy preserves printed wording, location and editable subtopics', () => {
  const ts = parseRoadmap('Module II\nChecksums: sender, receiver\n  - validation', 'source', 3);
  assert.deepEqual(
    ts.map((t) => [t.module, t.name, t.subtopics, t.source, t.page]),
    [['Module II', 'Checksums', ['sender', 'receiver', 'validation'], 'source', 3]],
  );
  assert.equal(parseRoadmap('   ').length, 0);
});
test('paper parser keeps subquestion numbers, printed marks and original nonconsecutive pages', () => {
  const o = subject(),
    qs = parsePaper(paper, o.topics);
  assert.deepEqual(
    qs.map((q) => [q.number, q.page, q.marks, q.confirmed]),
    [
      ['1(a)', 2, 5, false],
      ['1(b)', 2, null, false],
      ['2', 4, null, false],
    ],
  );
  assert.match(qs[2].text, /Include your working/);
  assert.equal(qs[0].topic, o.topics[0].id);
});
test('ties and unrelated material yield no suggested topic; repeated wording and similarity stay distinct', () => {
  assert.equal(suggestTopic('routing', [newTopic('routing'), newTopic('routing')]), undefined);
  assert.equal(suggestTopic('orchards', subject().topics), undefined);
  assert.equal(repetition('Explain routing costs.', 'Explain routing costs.'), 'Exact wording');
  assert.equal(
    repetition('Explain routing path costs', 'Describe routing path costs'),
    'Possible similarity',
  );
  assert.equal(repetition('Calculate parity', 'Describe routing'), '');
});
test('ranking counts only confirmed questions; study, priority, due dates and time estimates remain independent', () => {
  const o = subject(),
    [a, b] = o.topics;
  o.daily = 20;
  o.date = '2026-02-02';
  o.papers = [
    { resource: 'paper', session: '', subject: 'Networks', questions: parsePaper(paper, o.topics) },
  ];
  assert.equal(priorities(o)[0].papers, 0);
  o.papers[0].questions[0].confirmed = true;
  assert.equal(priorities(o)[0].marks, 5);
  assert.equal(a.studied, 0);
  b.priority = true;
  assert.equal(priorities(o)[0].t, b);
  b.priority = false;
  assert.equal(priorities(o, new Set([b.id]))[0].t, b);
  const plan = schedule(o, new Date(2026, 1, 1));
  assert.deepEqual([plan[0].first, plan[0].last, plan[0].late], [1, 2, true]);
  a.studied = 1;
  assert.deepEqual(
    schedule(o).map((r) => r.name),
    ['Checksums'],
  );
});
test('merging and removing topics maintains question, activity and material references', () => {
  const o = subject(),
    [a, b] = o.topics;
  o.papers = [
    { resource: 'paper', session: '', subject: 'Networks', questions: parsePaper(paper, o.topics) },
  ];
  o.papers[0].questions[0].confirmed = true;
  o.maps = [{ topic: a.id, resource: 'paper', ref: 'p2', label: 'Excerpt', text: 'routing' }];
  o.activity = [{ topic: a.id, kind: 'reviewed', at: 1, ref: 'Excerpt' }];
  const merged = mergeTopic(o, a.id, b.id);
  assert.ok(validObjective(merged));
  assert.equal(merged.papers[0].questions[0].topic, b.id);
  assert.equal(merged.activity[0].topic, b.id);
  const removed = mergeTopic(merged, b.id, '');
  assert.ok(validObjective(removed));
  assert.equal(removed.maps.length, 0);
  assert.equal(removed.papers[0].questions[0].confirmed, false);
});
test('offline report retains actual attempts and corrections without converting them into mastery', () => {
  const o = subject();
  const q = parsePaper(paper, o.topics)[0];
  q.confirmed = true;
  o.papers = [{ resource: paper.id, subject: 'Networks', session: '', questions: [q] }];
  o.activity = [{ topic: q.topic, kind: 'attempted', at: 100, ref: q.id }];
  const report = studyReport(
    o,
    [paper],
    [
      {
        card: { question: 'Explain routing' },
        history: [{ id: 'r', at: 200, verdict: 'Incorrect' }],
        overrides: new Map([['r', 'Partially Correct']]),
      },
    ],
  );
  for (const text of [
    'Not marked studied',
    'page 2',
    '5 marks',
    'attempted',
    'Partially Correct (user corrected)',
    'Resource gap',
    'session unspecified',
  ])
    assert.ok(report.includes(text), text);
  assert.ok(!report.includes(q.id));
});
test('legacy spaces remain ordinary; objective backups restore into existing spaces and reject dangling sources', async () => {
  const base = {
    version: 1,
    spaces: [{ id: 's', name: 'Networks', learningGoal: 'Learn routing' }],
    articles: [],
    links: [],
  };
  assert.deepEqual(validateLibrary(base), base);
  const a = await identifyArticle({
    title: 'Notes',
    url: 'https://example.org/notes',
    text: 'Routing',
    truncated: false,
  });
  const lib = attachArticle(base, a, 's', ''),
    o = subject();
  o.maps = [{ topic: o.topics[0].id, resource: a.id, ref: a.id + '/0', label: 'Notes', text: 'Routing' }];
  const data = { ...lib, spaces: lib.spaces.map((s) => ({ ...s, objective: o })) };
  assert.deepEqual(
    mergeBackup(fromStorage({ 'pki.library': base }), fromStorage({ 'pki.library': data })).data[
      'pki.library'
    ],
    data,
  );
  assert.throws(() => validateLibrary({ ...data, links: [] }));
  assert.ok(
    !validObjective({
      ...o,
      papers: [
        {
          resource: a.id,
          subject: '',
          session: '',
          questions: [{ ...parsePaper(paper, o.topics)[0], confirmed: true, topic: '' }],
        },
      ],
    }),
  );
});
