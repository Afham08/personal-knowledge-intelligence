import { useState } from 'react';
import { allowed } from '../../lib/knowledge-store';
import { ollamaProvider } from '../../lib/ai/ollama';
import { validateAnswer } from '../../lib/retrieval';
import type { Mapping } from '../../lib/objective';
import { useTask } from './Intelligence';
export function TopicExplanation({ topic, maps, model }: { topic: string; maps: Mapping[]; model: string }) {
  const task = useTask();
  const [answer, setAnswer] = useState<ReturnType<typeof validateAnswer>>();
  const sources = maps
    .slice(0, 6)
    .map((m, i) => ({
      id: String(i + 1),
      articleId: m.resource,
      title: m.label,
      text: m.text.slice(0, 700),
      start: 0,
      url: '',
    }));
  const question = 'Explain ' + topic + ' using the supplied study notes.';
  if (!model || !sources.length) return null;
  return (
    <section>
      <button
        disabled={task.busy}
        onClick={() =>
          void task.run(async (signal) => {
            if (!(await allowed())) throw Error('Enable local AI in Settings first.');
            const result = await ollamaProvider.ask(
              model,
              question,
              sources.map((s) => s.text),
              [],
              signal,
            );
            signal.throwIfAborted();
            setAnswer(validateAnswer(result, sources, question));
            return 'Compare the explanation with the cited excerpts.';
          })
        }
      >
        Explain this topic locally
      </button>
      {task.busy && <button onClick={task.cancel}>Cancel explanation</button>}
      <p role="status">{task.busy ? 'Reading confirmed excerpts…' : task.message}</p>
      {answer?.claims.map((claim, i) => (
        <div key={i}>
          <p>{claim.point}</p>
          {claim.refs.map((ref) => {
            const s = sources.find((s) => s.id === ref);
            return (
              s && (
                <details key={ref}>
                  <summary>{s.title}</summary>
                  <blockquote>{s.text}</blockquote>
                </details>
              )
            );
          })}
        </div>
      ))}
      {answer?.limitation && <p>{answer.limitation}</p>}
    </section>
  );
}
