import { Link } from 'react-router-dom';

/** Wordmark used across entry screens: a red seal-stamp with the hanja for
 *  janggi, next to a gold-foil latin name. */
export function Brand() {
  return (
    <Link className="brand" to="/">
      <span className="brand-seal" aria-hidden>
        將棋
      </span>
      <span className="brand-name gold-text">Janggi</span>
    </Link>
  );
}
