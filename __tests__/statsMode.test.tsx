import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { modeToOpen } from '../src/config/statsMode';
import { ModeSelectionScreen } from '../src/screens/ModeSelectionScreen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('modeToOpen', () => {
  it('sends a saved Stats Mode choice to the picker while it is unavailable', () => {
    expect(modeToOpen('stats', false)).toBeNull();
  });

  it('opens a saved Stats Mode choice once it is available', () => {
    expect(modeToOpen('stats', true)).toBe('stats');
  });

  it('leaves Quick Mode and no choice alone', () => {
    expect(modeToOpen('quick', false)).toBe('quick');
    expect(modeToOpen(null, false)).toBeNull();
  });
});

it('shows Stats Mode as disabled and Quick Mode as usable', async () => {
  const onSelect = jest.fn();
  let renderer!: ReturnType<typeof ReactTestRenderer.create>;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<ModeSelectionScreen onSelect={onSelect} />);
  });
  const card = (label: string) =>
    renderer.root.findAll(n => String(n.props.accessibilityLabel).startsWith(label), { deep: false })[0];
  const quick = card('Open Quick Mode');
  const stats = card('Stats Mode, coming soon');
  expect(stats.props.disabled).toBe(true);
  expect(stats.props.onPress).toBeUndefined();
  quick.props.onPress();
  expect(onSelect).toHaveBeenCalledWith('quick');
  await ReactTestRenderer.act(() => renderer.unmount());
});
