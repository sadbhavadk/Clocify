const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');

const rootDir = path.resolve(__dirname, '..');
const filesToCheck = [
  path.join(rootDir, 'App.js'),
];

function collectJsFiles(dirPath) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const entryPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      collectJsFiles(entryPath);
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.js')) {
      filesToCheck.push(entryPath);
    }
  }
}

collectJsFiles(path.join(rootDir, 'src'));

for (const filePath of filesToCheck) {
  const source = fs.readFileSync(filePath, 'utf8');
  parser.parse(source, {
    sourceType: 'module',
    plugins: ['jsx'],
  });
}

console.log(`Syntax OK for ${filesToCheck.length} mobile files`);
