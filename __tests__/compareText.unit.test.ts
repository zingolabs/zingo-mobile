import { compareText } from '@app/utils/compareText';

describe('compareText', () => {
  test('Tests that it orders strings as localeCompare does when sorting mixed labels', () => {
    const labels = ['zeta', 'Álvaro', 'alpha', 'Beta', 'beta', '10', '2'];
    const expected = [...labels].sort((a, b) => a.localeCompare(b));
    expect([...labels].sort(compareText)).toEqual(expected);
  });
});
