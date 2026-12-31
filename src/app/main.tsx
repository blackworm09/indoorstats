import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { openLocalData } from '../infrastructure/persistence/storage';
import './index.css';

const local = openLocalData();
const testTeamInitialization = local.initializeTestTeams();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App local={local} testTeamInitialization={testTeamInitialization} />
  </StrictMode>,
);
