import React from 'react';
import { StyleSheet } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { Pellet } from '../src/components/Pellet';
import { getPelletStyle } from '../src/theme/pelletColors';
import type { Delivery } from '../src/types/match';

async function background(ball: Delivery, onDark: boolean) {
  let renderer!: ReturnType<typeof ReactTestRenderer.create>;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<Pellet ball={ball} onDark={onDark} />);
  });
  const tree = renderer.toJSON() as ReactTestRenderer.ReactTestRendererJSON;
  await ReactTestRenderer.act(() => renderer.unmount());
  return StyleSheet.flatten(tree.props.style).backgroundColor;
}

const extras = ['no-ball', 'bye', 'leg-bye'] as const;
const others = ['dot', 'single', 'two', 'three', 'four', 'five', 'six', 'wicket', 'wide'] as const;

it.each(extras)('a %s is light on the dark card only', async type => {
  const ball: Delivery = { type, label: '' };
  expect(await background(ball, true)).toBe('#FFFFFF');
  expect(await background(ball, false)).toBe(getPelletStyle(ball).bg);
});

it.each(others)('a %s keeps its colour on the dark card', async type => {
  const ball: Delivery = { type, label: '' };
  expect(await background(ball, true)).toBe(getPelletStyle(ball).bg);
});
