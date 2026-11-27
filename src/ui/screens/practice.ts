import { startPractice } from '../../practice/practice';
import { el, link } from '../dom';
import { PATHS } from '../routes';
import { STRINGS } from '../strings';
import type { Screen } from './types';

export const practiceScreen: Screen = (root, { store }) => {
  const canvas = el('canvas', { id: 'stage', width: '1280', height: '720' });
  const back = store.get().user ? PATHS.home : PATHS.welcome;
  root.append(canvas, link(`← ${STRINGS.back}`, back, 'button overlay'));
  return startPractice(canvas);
};
