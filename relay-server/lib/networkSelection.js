const { execFileSync } = require('child_process');

function scoreInterfaceName(name) {
  const normalizedName = String(name ?? '').toLowerCase();

  return (
    /tailscale/.test(normalizedName) ? 5 :
    /wi-?fi|wlan|wireless/.test(normalizedName) ? 4 :
    /ethernet|eth/.test(normalizedName) ? 3 :
    /local area/.test(normalizedName) ? 2 :
    1
  );
}

function normalizeCommandOutput(value) {
  return String(value ?? '').trim();
}

function getDefaultRouteAddress({
  platform = process.platform,
  execFileSyncImpl = execFileSync,
} = {}) {
  try {
    if (platform === 'win32') {
      const command = [
        "$cfg = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -ne $null } | Sort-Object -Property InterfaceMetric | Select-Object -First 1",
        "if ($cfg -and $cfg.IPv4Address) { $cfg.IPv4Address.IPAddress }",
      ].join('; ');

      return normalizeCommandOutput(
        execFileSyncImpl(
          'powershell',
          ['-NoProfile', '-Command', command],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
        )
      ) || null;
    }

    if (platform === 'linux') {
      const output = normalizeCommandOutput(
        execFileSyncImpl(
          'ip',
          ['route', 'get', '1.1.1.1'],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
        )
      );
      const match = output.match(/\bsrc\s+(\d+\.\d+\.\d+\.\d+)/);
      return match?.[1] ?? null;
    }

    if (platform === 'darwin') {
      const routeOutput = normalizeCommandOutput(
        execFileSyncImpl(
          'route',
          ['-n', 'get', 'default'],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
        )
      );
      const interfaceMatch = routeOutput.match(/interface:\s+([^\s]+)/);
      if (!interfaceMatch?.[1]) {
        return null;
      }

      const interfaceOutput = normalizeCommandOutput(
        execFileSyncImpl(
          'ipconfig',
          ['getifaddr', interfaceMatch[1]],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
        )
      );
      return interfaceOutput || null;
    }
  } catch {
    return null;
  }

  return null;
}

function listCandidateIps({
  interfaces,
  preferredAddress = null,
} = {}) {
  const candidates = [];

  for (const [name, entries] of Object.entries(interfaces ?? {})) {
    for (const entry of entries ?? []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;

      const score = scoreInterfaceName(name) + (entry.address === preferredAddress ? 100 : 0);
      candidates.push({
        name,
        address: entry.address,
        score,
        isDefaultRoute: entry.address === preferredAddress,
      });
    }
  }

  return candidates.sort((left, right) => right.score - left.score);
}

function getPreferredIp(candidates) {
  return candidates[0]?.address ?? 'unknown';
}

module.exports = {
  getDefaultRouteAddress,
  getPreferredIp,
  listCandidateIps,
  scoreInterfaceName,
};
