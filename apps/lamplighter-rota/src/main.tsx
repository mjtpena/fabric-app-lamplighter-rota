import { ArrowLeftRight, CalendarOff, Flame, Info, Scale, Sliders, Sparkles } from 'lucide-react';
import { mountApp } from '@x10/shared/runtime';

import { App } from './App';
import { config } from './app.config';
import './index.css';

const icons = [
  <Sparkles size={18} key="lane" />,
  <Flame size={18} key="round" />,
  <ArrowLeftRight size={18} key="swaps" />,
  <Sliders size={18} key="desk" />,
  <Scale size={18} key="ledger" />,
  <CalendarOff size={18} key="leave" />,
  <Info size={18} key="about" />,
];
const nav = config.nav.map((item, idx) => ({ ...item, icon: icons[idx] }));

mountApp({ ...config, nav }, <App />);
