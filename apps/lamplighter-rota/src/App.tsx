import { Navigate, Route, Routes } from 'react-router-dom';

import { AboutPage } from './pages/AboutPage';
import { DeskPage } from './pages/DeskPage';
import { HomePage } from './pages/HomePage';
import { LeavePage } from './pages/LeavePage';
import { LedgerPage } from './pages/LedgerPage';
import { RoundPage } from './pages/RoundPage';
import { SwapsPage } from './pages/SwapsPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/round" element={<RoundPage />} />
      <Route path="/swaps" element={<SwapsPage />} />
      <Route path="/desk" element={<DeskPage />} />
      <Route path="/ledger" element={<LedgerPage />} />
      <Route path="/leave" element={<LeavePage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
