import type { DemoScript } from '@x10/shared/demo';

export const script: DemoScript = {
  title: 'Lamplighter Rota',
  scenes: [
    {
      id: 'step-1',
      say: ['Winter on-call rotas usually go to whoever speaks last in team chat.'],
      run: async (h) => {
        const page = h.page;
        await h.goto('/');
        await page.getByTestId('lamplighter-lane').waitFor();
      },
    },
    {
      id: 'step-2',
      say: ['Lamplighter Rota turns twenty-one holiday days into a snowy lane of street lamps.'],
      run: async (h) => {
      },
    },
    {
      id: 'step-3',
      say: ['Each post height is the day weight, so Christmas Day towers above an ordinary Tuesday.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: 'Burden weight' }));
      },
    },
    {
      id: 'step-4',
      say: ['Switching to the carry-forward lens shows who carried extra last winter and starts lighter this year.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: 'Carry-forward' }));
      },
    },
    {
      id: 'step-5',
      say: ['The Today panel flags unfilled lanterns, rule warnings, and the spread across the team.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('button', { name: /unfilled lantern/i }));
      },
    },
    {
      id: 'step-6',
      say: ['Clicking any item focuses that lamp post and opens every shift and effective holder.'],
      run: async (h) => {
        const page = h.page;
        await page.getByTestId('day-inspector').waitFor();
      },
    },
    {
      id: 'step-7',
      say: ['View-as switches between the rota manager perspective and an engineer looking at their own lamps.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('radio', { name: 'Engineer' }));
      },
    },
    {
      id: 'step-8',
      say: ['Every lamp on the lane matches the accessible rota grid, including replayed accepted swaps.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('radio', { name: 'Grid' }));
        await page.getByTestId('rota-grid-view').waitFor();
      },
    },
    {
      id: 'step-9',
      say: ['At the Swap post, engineers offer shifts with a live eleven-hour rest and leave check.'],
      run: async (h) => {
        await h.goto('/swaps');
      },
    },
    {
      id: 'step-10',
      say: ['A swap that breaks the EU eleven-hour daily rest minimum is blocked before it can be posted.'],
      run: async (h) => {
      },
    },
    {
      id: 'step-11',
      say: ['On the Rota desk, the manager adjusts holiday weights and runs the deterministic pair-swap solver.'],
      run: async (h) => {
        await h.goto('/desk');
      },
    },
    {
      id: 'step-12',
      say: ['Filling the remaining gap brings coverage to one hundred percent and unlocks publishing.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('button', { name: 'Fill gaps with solver' }));
      },
    },
    {
      id: 'step-13',
      say: ['The Burden ledger tracks running points and computes next winter carry-forward automatically.'],
      run: async (h) => {
        await h.goto('/ledger');
      },
    },
    {
      id: 'step-14',
      say: ['Fair holiday on-call, remembered across years and built on Microsoft Fabric Apps.'],
      run: async (h) => {
      },
    },
  ],
};
