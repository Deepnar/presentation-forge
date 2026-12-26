/**
 * One tick for a whole team, above its rows. A person not ticked is named on
 * the title slide and says nothing; in most teams all of them speak.
 */
export default function EveryoneSpeaks({ people, onChange }) {
  const speaking = people.filter((p) => p.presenting).length, all = speaking === people.length;
  if (people.length < 2) return null;
  return (
    <label data-everyone-speaks className="flex w-fit cursor-pointer items-center gap-2 text-ui text-fg">
      <input type="checkbox" className="h-4 w-4 accent-ember" checked={all} ref={(el) => { if (el) el.indeterminate = speaking > 0 && !all; }}
        onChange={() => onChange(people.map((p) => ({ ...p, presenting: !all })))} />
      Everyone speaks{!all && <span className="text-fg-muted">{speaking} of {people.length} now</span>}
    </label>
  );
}
