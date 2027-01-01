import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { ExtrasSheet } from '../src/components/ExtrasSheet';
import { tallyDeliveryRuns } from '../src/utils/deliveryScoring';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

it.each([
  ['Wide', 'wide', [1, 2, 3, 4], [2, 3, 4, 5]],
  ['No-ball', 'no-ball', [1, 2, 3, 4, 6], [2, 3, 4, 5, 7]],
  ['Bye', 'bye', [1, 2, 3, 4], [1, 2, 3, 4]],
  ['Leg bye', 'leg-bye', [1, 2, 3, 4], [1, 2, 3, 4]],
])('%s offers only possible runs, each scored with one tap', async (label, type, runs, totals) => {
  const onSelect = jest.fn();
  const onClose = jest.fn();
  let renderer!: ReturnType<typeof ReactTestRenderer.create>;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<ExtrasSheet onClose={onClose} onSelect={onSelect} />);
  });
  const buttons = (match: (name: string) => boolean) =>
    renderer.root.findAll(
      n => n.props.onPress != null && match(String(n.props.accessibilityLabel)),
      { deep: false },
    );
  // No tab to open first: every kind is there at once.
  const choices = buttons(n => n.startsWith(`${label}, `));
  expect(choices.map(c => c.props.accessibilityLabel)).toEqual(
    runs.map((r, i) => `${label}, ${r} ${r === 1 ? 'run' : 'runs'}, ${totals[i]} in total`),
  );
  await ReactTestRenderer.act(() => choices.forEach(c => c.props.onPress()));
  const scored = onSelect.mock.calls.map(call => call[0]);
  expect(scored.map(tallyDeliveryRuns)).toEqual(totals);
  expect(scored.every(d => d.type === type)).toBe(true);
  expect(onClose).toHaveBeenCalledTimes(runs.length);
  await ReactTestRenderer.act(() => renderer.unmount());
});
