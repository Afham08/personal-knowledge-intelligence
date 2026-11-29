import { validateLibrary } from './backup';
import { updateLibrary } from './library';
import { attachArticle, type SavedArticle } from './library-model';
import { emptyObjective, validObjective, type Objective } from './objective';
export function updateObjective(
  spaceId: string,
  change: (o: Objective) => Objective,
  resources: SavedArticle[] = [],
) {
  return updateLibrary((current) => {
    const space = current.spaces.find((s) => s.id === spaceId);
    if (!space) throw new Error('This space is unavailable.');
    const next = change(space.objective ?? emptyObjective(space.name, space.learningGoal));
    if (!validObjective(next))
      throw new Error('Check the field lengths, dates and numeric values before saving.');
    const lib = resources.reduce((l, a) => attachArticle(l, a, spaceId, ''), current);
    return validateLibrary({
      ...lib,
      spaces: lib.spaces.map((s) =>
        s.id === spaceId
          ? {
              ...s,
              learningGoal: space.objective?.goal === next.goal ? s.learningGoal : next.goal,
              objective: next,
            }
          : s,
      ),
    });
  });
}
