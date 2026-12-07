const test = require('node:test');
const assert = require('node:assert/strict');

const {
  getDefaultRouteAddress,
  getPreferredIp,
  listCandidateIps,
  scoreInterfaceName,
} = require('../lib/networkSelection');

test('scoreInterfaceName prefers wifi over ethernet over unknown', () => {
  assert.equal(scoreInterfaceName('Wi-Fi'), 4);
  assert.equal(scoreInterfaceName('Ethernet'), 3);
  assert.equal(scoreInterfaceName('Some Adapter'), 1);
});

test('getDefaultRouteAddress parses Windows default route address', () => {
  const address = getDefaultRouteAddress({
    platform: 'win32',
    execFileSyncImpl: () => '192.168.1.10\r\n',
  });

  assert.equal(address, '192.168.1.10');
});

test('getDefaultRouteAddress parses Linux route source address', () => {
  const address = getDefaultRouteAddress({
    platform: 'linux',
    execFileSyncImpl: () => '1.1.1.1 via 192.168.1.1 dev wlan0 src 192.168.1.10 uid 1000',
  });

  assert.equal(address, '192.168.1.10');
});

test('listCandidateIps strongly prefers the default-route address', () => {
  const candidates = listCandidateIps({
    interfaces: {
      Ethernet: [{ family: 'IPv4', internal: false, address: '192.168.1.5' }],
      'Wi-Fi': [{ family: 'IPv4', internal: false, address: '192.168.1.10' }],
    },
    preferredAddress: '192.168.1.10',
  });

  assert.deepEqual(
    candidates.map(({ address, isDefaultRoute }) => ({ address, isDefaultRoute })),
    [
      { address: '192.168.1.10', isDefaultRoute: true },
      { address: '192.168.1.5', isDefaultRoute: false },
    ]
  );
  assert.equal(getPreferredIp(candidates), '192.168.1.10');
});
