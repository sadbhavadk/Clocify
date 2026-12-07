const { execFileSync } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const files = [
  path.join(rootDir, 'relay-server.js'),
  path.join(rootDir, 'lib', 'relayToken.js'),
];

for (const filePath of files) {
  execFileSync(process.execPath, ['--check', filePath], { stdio: 'inherit' });
}

console.log(`Syntax OK for ${files.length} relay files`);
