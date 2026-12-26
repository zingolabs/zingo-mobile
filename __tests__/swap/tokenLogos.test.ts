jest.mock('@app/RPCModule', () =>
  require('../../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import { Buffer } from 'buffer';
import RPCModule from '@app/RPCModule';
import {
  clearLogos,
  logoDataUri,
  logoState,
  settledLogo,
  watchLogo,
} from '@app/swap/tokenLogos';

const { nymHttpGet } = RPCModule as unknown as Record<string, jest.Mock>;
const PNG = Buffer.from('89504e470d0a1a0a0000', 'hex');

const answer = (status: number, body: Buffer) =>
  JSON.stringify({ status, body: body.toString('base64') });

const settled = (url: string) =>
  new Promise<void>(done => {
    const stop = watchLogo(url, () => {
      stop();
      done();
    });
  });

afterEach(() => {
  clearLogos();
  nymHttpGet.mockReset();
});

test('Tests that a PNG reads as a data URI when its first bytes name it', () => {
  expect(logoDataUri(PNG)).toBe(
    `data:image/png;base64,${PNG.toString('base64')}`,
  );
  expect(logoDataUri(Buffer.from('<svg/>'))).toBeUndefined();
});

test('Tests that a logo is downloaded over Nym once when it is asked twice', async () => {
  nymHttpGet.mockResolvedValue(answer(200, PNG));
  const url = 'https://cdn.example/eth.png';
  expect(logoState(url)).toEqual({ kind: 'loading' });
  await settled(url);
  expect(logoState(url)).toEqual({
    kind: 'ready',
    uri: `data:image/png;base64,${PNG.toString('base64')}`,
  });
  expect(nymHttpGet).toHaveBeenCalledTimes(1);
});

test('Tests that a logo the CDN refuses is not asked for again when it is needed again', async () => {
  nymHttpGet.mockResolvedValue(answer(404, Buffer.from('nope')));
  const url = 'https://cdn.example/gone.png';
  logoState(url);
  await settled(url);
  expect(logoState(url)).toEqual({ kind: 'failed' });
  expect(nymHttpGet).toHaveBeenCalledTimes(1);
});

test('Tests that a logo Nym did not carry is asked again when it is next needed', async () => {
  nymHttpGet.mockRejectedValueOnce(
    Object.assign(new Error('Offline'), { code: 'Offline' }),
  );
  const url = 'https://cdn.example/later.png';
  logoState(url);
  await settled(url);
  expect(settledLogo(url)).toEqual({ kind: 'failed' });
  nymHttpGet.mockResolvedValueOnce(answer(200, PNG));
  expect(logoState(url)).toEqual({ kind: 'loading' });
  expect(nymHttpGet).toHaveBeenCalledTimes(2);
});

test('Tests that no more than three logos download at once when many are asked', () => {
  nymHttpGet.mockReturnValue(new Promise(() => {}));
  ['a', 'b', 'c', 'd', 'e'].forEach(name =>
    logoState(`https://cdn.example/${name}.png`),
  );
  expect(nymHttpGet).toHaveBeenCalledTimes(3);
});

test('Tests that the oldest logos are dropped when the kept ones pass 16 MiB', async () => {
  const big = Buffer.concat([PNG, Buffer.alloc(250 * 1024)]);
  nymHttpGet.mockResolvedValue(answer(200, big));
  const urls = Array.from(
    { length: 60 },
    (_, i) => `https://cdn.example/${i}.png`,
  );
  for (const url of urls) {
    const done = settled(url);
    logoState(url);
    await done;
  }
  expect(settledLogo(urls[0])).toEqual({ kind: 'failed' });
  expect(settledLogo(urls[59]).kind).toBe('ready');
});
