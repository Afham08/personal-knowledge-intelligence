import { search } from './knowledge-store';
import type { Chunk } from './retrieval';
import type { Objective } from './objective';

// A passage shared by several topics cannot identify one of them unambiguously.
export async function matchMappedPassage(o: Objective, chunks: Chunk[], query: string) {
  const mapped = chunks.filter((c) =>
    o.maps.some((m) => m.ref === c.id && m.resource === c.articleId && m.text === c.text),
  );
  if (!mapped.length) return;
  const result = await search(mapped, query, new AbortController().signal);
  const hit = result.hits[0];
  if (!hit) return;
  const ids = new Set(
    o.maps.filter((m) => m.ref === hit.id && m.resource === hit.articleId).map((m) => m.topic),
  );
  if (ids.size !== 1) return;
  return { topic: [...ids][0]!, passage: hit, mode: result.mode };
}
