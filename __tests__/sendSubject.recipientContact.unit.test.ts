jest.mock('@app/RPCModule', () =>
  require('../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import {
  AddressBookFileClass,
  ChainNameEnum,
  ToAddrClass,
} from '@app/AppState';
import { recipientContactOf } from '@screens/Send/sendSubject';

const contact = (label: string, address: string, znsAlias?: string) =>
  new AddressBookFileClass(
    label,
    address,
    '#e35f36',
    false,
    ChainNameEnum.mainChainName,
    'ZEC',
    znsAlias,
  );

const recipient = (to: string, znsAlias: string): ToAddrClass =>
  Object.assign(new ToAddrClass(0), { to, znsAlias });

describe('recipientContactOf', () => {
  test('Tests that a contact saved from another name is not shown when the recipient was reached by a name', () => {
    const pepe = contact('Pepe', 'u1ana', 'pepe.zec');
    expect(
      recipientContactOf(recipient('u1ana', 'ana.zec'), [pepe]),
    ).toBeUndefined();
    expect(recipientContactOf(recipient('u1new', 'pepe.zcash'), [pepe])).toBe(
      pepe,
    );
  });

  test('Tests that a contact saved from an address is shown when the name leads to that address', () => {
    const ana = contact('Ana', 'u1ana');
    expect(recipientContactOf(recipient('u1ana', 'ana.zec'), [ana])).toBe(ana);
  });
});
