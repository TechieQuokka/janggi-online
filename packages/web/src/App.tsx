import { Route, Routes } from 'react-router-dom';
import { AiGame } from './pages/AiGame.js';
import { Home } from './pages/Home.js';
import { LocalGame } from './pages/LocalGame.js';
import { OnlineGame } from './pages/OnlineGame.js';
import { OnlineLobby } from './pages/OnlineLobby.js';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/local" element={<LocalGame />} />
      <Route path="/ai" element={<AiGame />} />
      <Route path="/online" element={<OnlineLobby />} />
      <Route path="/online/game/:id" element={<OnlineGame />} />
    </Routes>
  );
}
