/**
 * App configuration. No React imports here: tools/seed-fabric.mjs loads this file in Node to export seed rows.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  { sub: 'demo-manager', name: 'Elena Vance', email: 'elena@example.com', isAdmin: true, role: 'Rota manager' },
  { sub: 'demo-pri-1', name: 'Maren Lindqvist', email: 'maren@example.com', isAdmin: false, role: 'Primary (−6 carry)' },
  { sub: 'demo-pri-2', name: 'Devon Okafor', email: 'devon@example.com', isAdmin: false, role: 'Primary (−2 carry)' },
  { sub: 'demo-pri-5', name: 'Priya Nair', email: 'priya@example.com', isAdmin: false, role: 'Primary (+8 carry)' },
  { sub: 'demo-sec-1', name: 'Clara Rossi', email: 'clara@example.com', isAdmin: false, role: 'Secondary' },
];

export const config: AppConfig<Schema> = {
  appId: 'lamplighter-rota',
  title: 'Lamplighter Rota',
  tagline: 'Holiday On-Call',
  accent: 'amber',
  logoPaths: [
    'M12 3v2',
    'M8 7h8l-1 8H9L8 7Z',
    'M10 15h4',
    'M12 15v6',
    'M9 21h6',
    'M12 9.5c.8 1 .8 2.2 0 3-.8-.8-.8-2 0-3Z',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Lane', end: true },
    { to: '/round', label: 'Round' },
    { to: '/swaps', label: 'Swap post' },
    { to: '/desk', label: 'Rota desk' },
    { to: '/ledger', label: 'Burden ledger' },
    { to: '/leave', label: 'Leave book' },
    { to: '/about', label: 'About' },
  ],
};
