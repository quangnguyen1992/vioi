// Renders the roadmap (roadmap.ts). Live things on the site carry the filled lime dot; everything here carries
// the hollow one and the words "Sắp có", so nothing on this list can be mistaken for something you can use today.
import { Icon } from '../app/icons.tsx';
import { ROADMAP } from './roadmap.ts';

export function Soon({ label = 'Sắp có' }: { label?: string }) {
  return <span className="soon"><span className="soon-dot" aria-hidden="true" />{label}</span>;
}

export function RoadmapStages({ compact = false }: { compact?: boolean }) {
  return (
    <ol className={`stages${compact ? ' compact' : ''}`}>
      {ROADMAP.map((s, i) => (
        <li key={s.id} id={compact ? undefined : `lo-trinh-${s.id}`} className="stage rv" style={{ ['--i' as string]: i }}>
          <p className="stage-when"><span className="sr-only">Sắp có: </span><Soon label={s.when} /><span className="stage-plan">{s.plan}</span></p>
          <h3>{s.title}</h3>
          <ul>
            {s.items.map(it => (
              <li key={it.name}>
                <span className="stage-icon" aria-hidden="true"><Icon name={it.icon} size={18} /></span>
                <div><b>{it.name}</b>{!compact && <p>{it.body}</p>}</div>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
