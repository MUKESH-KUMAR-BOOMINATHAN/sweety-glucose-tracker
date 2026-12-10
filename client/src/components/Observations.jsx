const ICONS = { alert: '!', warn: '▲', info: 'i', good: '✓' };
const LEVEL_WORDS = { alert: 'Needs attention', warn: 'Watch', info: 'Note', good: 'On target' };

// Plain-language findings, most serious first. The level is shown as an icon AND a word, so it
// never depends on colour alone.
export default function Observations({ items }) {
  if (items.length === 0) {
    return <p className="empty-state">Not enough readings in this period to draw any findings.</p>;
  }

  return (
    <ul className="observations">
      {items.map((item) => (
        <li key={item.title} className={`observation observation-${item.level}`}>
          <span className="observation-icon" aria-hidden="true">
            {ICONS[item.level]}
          </span>
          <div>
            <p className="observation-title">
              <span className="visually-hidden">{LEVEL_WORDS[item.level]}: </span>
              {item.title}
            </p>
            <p className="observation-text">{item.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
