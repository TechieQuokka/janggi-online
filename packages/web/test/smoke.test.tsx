import { createInitialState } from '@janggi/engine';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App.js';
import { BoardSvg } from '../src/board/BoardSvg.js';

function renderAt(path: string): string {
  return renderToString(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('page render smoke test', () => {
  it('renders the home menu', () => {
    expect(renderAt('/')).toContain('Janggi Online');
  });
  it('renders the local setup screen', () => {
    const html = renderAt('/local');
    expect(html).toContain('Formation');
    expect(html).toContain('Start');
  });
  it('renders the AI setup screen', () => {
    expect(renderAt('/ai')).toContain('Start game');
  });
  it('renders the online lobby without crashing', () => {
    expect(() => renderAt('/online')).not.toThrow();
  });
  it('renders the online game (connecting state) without crashing', () => {
    expect(() => renderAt('/online/game/test-id')).not.toThrow();
  });
});

describe('board rendering', () => {
  it('draws an SVG board with piece glyphs from the initial position', () => {
    const state = createInitialState();
    const html = renderToString(
      <BoardSvg
        board={state.board}
        flipped={false}
        selected={null}
        legalTargets={new Set()}
        lastMove={null}
        checkSquare={null}
        onSquareClick={() => {}}
      />,
    );
    expect(html).toContain('<svg');
    expect(html).toContain('楚'); // Cho general glyph
    expect(html).toContain('漢'); // Han general glyph
  });
});
