import { Route, Routes } from 'react-router-dom';
import { MeProvider, useMeContext } from './online/MeContext.js';
import { AiGame } from './pages/AiGame.js';
import { Gate } from './pages/Gate.js';
import { Home } from './pages/Home.js';
import { LocalGame } from './pages/LocalGame.js';
import { OnlineGame } from './pages/OnlineGame.js';
import { OnlineLobby } from './pages/OnlineLobby.js';
import { Brand } from './ui/Brand.js';

function Splash() {
  return (
    <div className="page hall splash">
      <Brand />
    </div>
  );
}

/** Members-only gate: no session, no app. AI and local play cost the server
 *  nothing, but access is still restricted to signed-up players by design. */
function Gated() {
  const { me } = useMeContext();
  if (me === undefined) return <Splash />;
  if (me === null) return <Gate />;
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

export function App() {
  return (
    <MeProvider>
      <Gated />
    </MeProvider>
  );
}
