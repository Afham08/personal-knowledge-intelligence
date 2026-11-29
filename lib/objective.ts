import type { SavedArticle } from './library-model';
import { pagesOf } from './documents.ts';
import { isObject } from './ai/provider.ts';

export type Topic = {
  id: string;
  module: string;
  name: string;
  subtopics: string[];
  familiarity: 'New' | 'Some familiarity' | 'Familiar';
  minutes: number;
  priority: boolean;
  studied: number;
  source: string;
  page: number;
};
export type Question = {
  id: string;
  number: string;
  module: string;
  text: string;
  marks: number | null;
  page: number;
  topic: string;
  confirmed: boolean;
};
export type Paper = { resource: string; subject: string; session: string; questions: Question[] };
export type Mapping = { topic: string; resource: string; ref: string; label: string; text: string };
export type Activity = { topic: string; kind: 'studied' | 'reviewed' | 'attempted'; at: number; ref: string };
export type Objective = {
  name: string;
  goal: string;
  date: string;
  daily: number;
  syllabi?: { id: string; text: string }[];
  topics: Topic[];
  papers: Paper[];
  maps: Mapping[];
  activity: Activity[];
};
export const emptyObjective = (name: string, goal: string): Objective => ({
  name,
  goal,
  date: '',
  daily: 30,
  topics: [],
  papers: [],
  maps: [],
  activity: [],
});
export const newTopic = (name: string, module = '', source = '', page = 0): Topic => ({
  id: crypto.randomUUID(),
  name,
  module,
  subtopics: [],
  familiarity: 'New',
  minutes: 30,
  priority: false,
  studied: 0,
  source,
  page,
});
const heading = /^(?:module|unit|chapter)\s*[-:]?\s*(?:\d+|[ivxlcdm]+)\b/i;
export function parseRoadmap(text: string, source = '', page = 0) {
  const result: Topic[] = [];
  let module = '';
  for (const line of text.split(/\r?\n/u)) {
    const value = line.trim();
    if (!value) continue;
    if (heading.test(value)) {
      module = value.slice(0, 160);
      continue;
    }
    if (/^\s{2,}[-•*]/u.test(line) && result.length) {
      result.at(-1)!.subtopics.push(value.replace(/^[-•*]\s*/, ''));
      continue;
    }
    for (const part of value.replace(/^(?:[-•*]|\d+[.)])\s*/, '').split(';')) {
      const [name, ...rest] = part.trim().split(/:\s+/);
      if (!name?.trim()) continue;
      const topic = newTopic(name.trim(), module, source, page);
      topic.subtopics = rest
        .join(': ')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      result.push(topic);
    }
  }
  if (!result.length && module) result.push(newTopic(module, '', source, page));
  return result;
}
export function studyDemoPaper(title: string, text: string): SavedArticle {
  return {
    id: title,
    title,
    text,
    url: 'https://example.invalid/practice',
    truncated: false,
    pages: [{ page: 1, start: 0 }],
  };
}
const noise = new Set(
  'the a an and of to how what explain with in is are on for describe discuss compare does do by this that'.split(
    ' ',
  ),
);
const terms = (s: string) =>
  new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !noise.has(w)));
export function suggestTopic(text: string, topics: Topic[]) {
  const words = terms(text);
  const scores = topics
    .map((t) => {
      const tokens = terms([t.name, ...t.subtopics].join(' '));
      const common = [...tokens].filter((w) => words.has(w));
      return { t, score: common.length / Math.sqrt(tokens.size || 1), common };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scores[0] && scores[0].score !== (scores[1]?.score ?? 0) ? scores[0] : undefined;
}
export function parsePaper(article: SavedArticle, topics: Topic[]): Question[] {
  let module = '',
    primary = '';
  const questions: Question[] = [];
  for (const p of article.pages ? pagesOf(article) : [{ page: 0, text: article.text }]) {
    let active: Question | undefined;
    for (const line of p.text.split(/\n/)) {
      const s = line.trim();
      if (!s) continue;
      if (heading.test(s)) {
        module = s;
        primary = '';
        active = undefined;
        continue;
      }
      const numbered =
        /^(?:q(?:uestion)?\.?\s*)?(\d{1,3}(?:\s*\([a-z]\)|[a-z])?|\([a-z]\))\s*[.):\-]\s*(.+)$/i.exec(s) ??
        /^Q\.?\s*(\d+(?:\([a-z]\))?)\s+(.+)$/i.exec(s);
      const sub = /^\(?([a-z])[.)]\s+(.+)$/i.exec(s);
      const part = /^(?:q\.?\s*)?(\d{1,3})\s*[.)]?\s*\(?([a-z])\)\s*(.+)$/i.exec(s);
      const item = part
        ? [s, part[1] + '(' + part[2] + ')', part[3]]
        : (numbered ?? (sub && primary ? [s, primary + '(' + sub[1] + ')', sub[2]] : null));
      if (item) {
        primary = item[1]!.match(/^\d+/)?.[0] ?? primary;
        active = {
          id: crypto.randomUUID(),
          number: item[1]!,
          module,
          text: item[2]!,
          page: p.page,
          marks: null,
          topic: '',
          confirmed: false,
        };
        questions.push(active);
      } else if (active) active.text += ' ' + s;
    }
  }
  for (const q of questions) {
    const m = q.text.match(/(?:\[|\()?(\d{1,3})\s*marks?\s*(?:\]|\))?\s*$/i);
    if (m) {
      q.marks = Number(m[1]);
      q.text = q.text.slice(0, m.index).trim();
    }
    q.topic = suggestTopic(q.text, topics)?.t.id ?? '';
  }
  return questions;
}
const normalize = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ');
export function repetition(text: string, other: string) {
  if (normalize(text) === normalize(other)) return 'Exact wording';
  const a = terms(text),
    b = terms(other),
    overlap = [...a].filter((w) => b.has(w)).length;
  return overlap >= 2 && overlap / new Set([...a, ...b]).size >= 0.5 ? 'Possible similarity' : '';
}
export function mergeTopic(o: Objective, id: string, into: string): Objective {
  if (id === into || !o.topics.some((t) => t.id === id) || (into && !o.topics.some((t) => t.id === into)))
    return o;
  const old = o.topics.find((t) => t.id === id)!;
  const maps = o.maps.map((m) => (m.topic === id ? { ...m, topic: into } : m)).filter((m) => m.topic);
  return {
    ...o,
    topics: o.topics
      .filter((t) => t.id !== id)
      .map((t) =>
        t.id === into ? { ...t, subtopics: [...new Set([...t.subtopics, old.name, ...old.subtopics])] } : t,
      ),
    maps: maps.filter(
      (m, i) =>
        maps.findIndex((x) => x.topic === m.topic && x.resource === m.resource && x.ref === m.ref) === i,
    ),
    papers: o.papers.map((p) => ({
      ...p,
      questions: p.questions.map((q) =>
        q.topic === id ? { ...q, topic: into, confirmed: !!into && q.confirmed } : q,
      ),
    })),
    activity: o.activity.map((a) => (a.topic === id ? { ...a, topic: into } : a)).filter((a) => a.topic),
  };
}
export function priorities(o: Objective, due = new Set<string>()) {
  return o.topics
    .map((t) => {
      const papers = o.papers.filter((p) => p.questions.some((q) => q.topic === t.id && q.confirmed));
      const qs = papers.flatMap((p) => p.questions.filter((q) => q.topic === t.id && q.confirmed));
      const marks = qs.filter((q) => q.marks !== null).reduce((n, q) => n + q.marks!, 0);
      const materials = o.maps.filter((m) => m.topic === t.id);
      const score =
        Number(t.priority) * 1000 +
        Number(due.has(t.id)) * 100 +
        Number(!t.studied) * 50 +
        Math.min(10, papers.length) * 2 +
        Math.min(marks, 30) / 10 +
        Number(!!materials.length);
      return {
        t,
        papers: papers.length,
        qs,
        marks,
        materials,
        score,
        reasons: [
          ...(t.priority ? ['Pinned by you'] : []),
          ...(due.has(t.id) ? ['Revision due'] : []),
          t.studied ? 'Marked studied' : 'Not marked studied',
          materials.length ? 'Material mapped' : 'Resource gap',
          papers.length + ' confirmed paper(s)',
          ...(marks ? [marks + ' recorded marks'] : []),
        ],
      };
    })
    .sort((a, b) => b.score - a.score);
}
export function daysLeft(target: string, now = new Date()) {
  if (!target) return null;
  return Math.round(
    (Date.parse(target + 'T00:00:00Z') - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) /
      86400000,
  );
}
export function schedule(o: Objective, now = new Date()) {
  let used = 0;
  const left = daysLeft(o.date, now);
  return priorities(o)
    .filter((r) => !r.t.studied)
    .map(({ t }) => {
      const first = Math.floor(used / o.daily) + 1;
      used += t.minutes;
      const last = Math.ceil(used / o.daily);
      return {
        name: t.name,
        first,
        last,
        minutes: t.minutes,
        late: left !== null && last > Math.max(0, left),
      };
    });
}
const str = (s: unknown, max: number) => typeof s === 'string' && s.length <= max;
const num = (v: unknown, max: number) => Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= max;
export function validObjective(o: unknown): o is Objective {
  if (
    !isObject(o) ||
    !str(o.name, 160) ||
    !str(o.goal, 600) ||
    !str(o.date, 10) ||
    (o.date && !/^\d{4}-\d{2}-\d{2}$/.test(String(o.date))) ||
    !num(o.daily, 1440) ||
    !o.daily ||
    !Array.isArray(o.topics) ||
    !Array.isArray(o.maps) ||
    !Array.isArray(o.papers) ||
    !Array.isArray(o.activity)
  )
    return false;
  if (
    o.syllabi !== undefined &&
    (!Array.isArray(o.syllabi) ||
      !o.syllabi.every((s) => isObject(s) && str(s.id, 100) && str(s.text, 100000)))
  )
    return false;
  if (
    !o.topics.every(
      (t) =>
        isObject(t) &&
        str(t.id, 100) &&
        !!t.id &&
        str(t.name, 500) &&
        !!t.name &&
        str(t.module, 160) &&
        Array.isArray(t.subtopics) &&
        t.subtopics.every((s) => str(s, 500)) &&
        ['New', 'Some familiarity', 'Familiar'].includes(String(t.familiarity)) &&
        num(t.minutes, 10000) &&
        t.minutes &&
        typeof t.priority === 'boolean' &&
        num(t.studied, 8640000000000000) &&
        str(t.source, 100000) &&
        num(t.page, 500),
    )
  )
    return false;
  const ids = new Set(o.topics.map((t) => t.id));
  return (
    ids.size === o.topics.length &&
    !!String(o.name).trim() &&
    !!String(o.goal).trim() &&
    new Set(o.papers.map((p) => p?.resource)).size === o.papers.length &&
    o.maps.every(
      (m) =>
        isObject(m) &&
        ids.has(m.topic) &&
        str(m.resource, 64) &&
        str(m.ref, 4000) &&
        str(m.label, 500) &&
        str(m.text, 2000),
    ) &&
    o.papers.every(
      (p) =>
        isObject(p) &&
        str(p.resource, 64) &&
        str(p.subject, 160) &&
        str(p.session, 160) &&
        Array.isArray(p.questions) &&
        new Set(p.questions.map((q) => q?.id)).size === p.questions.length &&
        p.questions.every(
          (q) =>
            isObject(q) &&
            str(q.id, 100) &&
            str(q.number, 40) &&
            str(q.module, 160) &&
            str(q.text, 10000) &&
            !!q.text &&
            num(q.page, 500) &&
            (q.marks === null || num(q.marks, 1000)) &&
            (q.topic === '' || ids.has(q.topic)) &&
            typeof q.confirmed === 'boolean' &&
            (!q.confirmed || !!q.topic),
        ),
    ) &&
    o.activity.every(
      (a) =>
        isObject(a) &&
        ids.has(a.topic) &&
        ['studied', 'reviewed', 'attempted'].includes(String(a.kind)) &&
        num(a.at, 8640000000000000) &&
        str(a.ref, 4000),
    )
  );
}
