jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import RPCModule from '@app/RPCModule';
import { fetchFiatPrice, readFiatPrice } from '@app/price/fiatPrice';
import { fiatFigure, fiatsFor, isFiatCode } from '@app/price/fiatCurrencies';

const { nymHttpGet } = RPCModule as unknown as Record<string, jest.Mock>;

const answer = (status: number, body: string) =>
  JSON.stringify({ status, body: Buffer.from(body).toString('base64') });

const COINGECKO = 0;
const COINBASE = 1;

beforeEach(() => nymHttpGet.mockReset());

test('Tests that CoinGecko and Coinbase answers read as prices when they name the currency', () => {
  expect(
    readFiatPrice(COINGECKO, 200, '{"zcash":{"eur":704.02}}', 'EUR'),
  ).toEqual({ kind: 'price', price: 704.02 });
  expect(
    readFiatPrice(
      COINBASE,
      200,
      '{"data":{"amount":"703.357","base":"ZEC","currency":"EUR"}}',
      'EUR',
    ),
  ).toEqual({ kind: 'price', price: 703.357 });
});

test.each([
  ['an error status', COINGECKO, 429, '{"zcash":{"eur":704.02}}'],
  [
    'another currency',
    COINBASE,
    200,
    '{"data":{"amount":"1","currency":"USD"}}',
  ],
  ['a zero price', COINGECKO, 200, '{"zcash":{"eur":0}}'],
  ['a body that is not JSON', COINBASE, 200, 'rate limited'],
])(
  'Tests that no price is read when the answer has %s',
  (_case, source, status, body) => {
    expect(readFiatPrice(source, status, body, 'EUR')).toEqual({
      kind: 'none',
    });
  },
);

test('Tests that the first valid price wins when both sources answer', async () => {
  nymHttpGet.mockImplementation(async (url: string) =>
    url.includes('coinbase')
      ? answer(200, '{"data":{"amount":"703","currency":"EUR"}}')
      : new Promise(() => {}),
  );
  await expect(fetchFiatPrice('EUR')).resolves.toEqual({
    kind: 'fiatPrice',
    price: 703,
  });
});

test('Tests that the fetch fails when neither source gives a price', async () => {
  nymHttpGet.mockRejectedValue(
    Object.assign(new Error('no exit'), { code: 'Unreached' }),
  );
  await expect(fetchFiatPrice('ISK')).resolves.toMatchObject({
    kind: 'error',
    errorKey: 'info.error-price-fetch',
  });
});

test('Tests that a figure takes its sign before it, or its code after it when the sign is shared', () => {
  expect(fiatFigure('EUR', '12.30')).toBe('€12.30');
  expect(fiatFigure('SEK', '12.30')).toBe('12.30 SEK');
});

test('Tests that only listed codes read as currencies when a stored setting is checked', () => {
  expect(isFiatCode('ARS')).toBe(true);
  expect(isFiatCode('')).toBe(false);
  expect(isFiatCode('XYZ')).toBe(false);
});

test('Tests that the device region currencies come first, once each, when they are listed', () => {
  const { recommended, rest } = fiatsFor(['EUR', 'USD', 'EUR', 'XOF']);
  expect(recommended).toEqual(['EUR', 'USD']);
  expect(rest).not.toContain('EUR');
  expect(rest).not.toContain('USD');
  expect(recommended.length + rest.length).toBe(32);
});

test('Tests that nothing is recommended when the region currency is not listed', () => {
  expect(fiatsFor(['VND']).recommended).toEqual([]);
});
