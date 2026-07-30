const fs = require('node:fs');
const https = require('node:https');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const outputDir = path.join(projectRoot, 'public', 'widget');
const widgetBaseUrl =
  'https://cdn.dorafactory.org/maci-explorer-widget';
const widgetFiles = ['ping-widget.js', 'main-d3ee09ae.js'];

const doraMetadata = {
  description: 'Dora Vota native token',
  denom_units: [
    { denom: 'peaka', exponent: 0, aliases: [] },
    { denom: 'DORA', exponent: 18, aliases: ['dora'] },
  ],
  base: 'peaka',
  display: 'DORA',
  name: 'Dora',
  symbol: 'DORA',
  uri: '',
  uri_hash: '',
};

function download(url, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (response) => {
        if (
          response.statusCode >= 300 &&
          response.statusCode < 400 &&
          response.headers.location
        ) {
          response.resume();

          if (redirectCount >= 5) {
            reject(new Error(`Too many redirects while downloading ${url}.`));
            return;
          }

          resolve(
            download(
              new URL(response.headers.location, url).toString(),
              redirectCount + 1
            )
          );
          return;
        }

        if (response.statusCode !== 200) {
          response.resume();
          reject(
            new Error(
              `Unable to download ${url}: HTTP ${response.statusCode}.`
            )
          );
          return;
        }

        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve(Buffer.concat(chunks)));
      })
      .on('error', reject);
  });
}

async function main() {
  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });

  for (const file of widgetFiles) {
    const content = await download(`${widgetBaseUrl}/${file}`);
    fs.writeFileSync(path.join(outputDir, file), content);
  }

  const mainPath = path.join(outputDir, 'main-d3ee09ae.js');
  const originalBundle = fs.readFileSync(mainPath, 'utf8');
  const initializationNeedle = 'A.value = {}, E.value = "input"';
  const replacement = [
    'A.value = {},',
    '["doravota", "doravotatestnet"].includes(o.registryName || "") &&',
    `(A.value.peaka = ${JSON.stringify(doraMetadata)}),`,
    'E.value = "input"',
  ].join(' ');

  const matchCount = originalBundle.split(initializationNeedle).length - 1;

  if (matchCount !== 1) {
    throw new Error(
      `Unable to patch Dora metadata safely: expected one initialization point, found ${matchCount}.`
    );
  }

  fs.writeFileSync(
    mainPath,
    originalBundle.replace(initializationNeedle, replacement)
  );

  console.log(
    `Prepared Dora widget with DORA/peaka metadata in ${outputDir}.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
