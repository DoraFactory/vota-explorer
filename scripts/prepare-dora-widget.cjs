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

function replaceExactly(source, needle, replacement, description) {
  const matchCount = source.split(needle).length - 1;

  if (matchCount !== 1) {
    throw new Error(
      `Unable to patch ${description} safely: expected one match, found ${matchCount}.`
    );
  }

  return source.replace(needle, replacement);
}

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
  let patchedBundle = fs.readFileSync(mainPath, 'utf8');
  const initializationNeedle = 'A.value = {}, E.value = "input"';
  const initializationReplacement = [
    'A.value = {},',
    '["doravota", "doravotatestnet"].includes(o.registryName || "") &&',
    `(A.value.peaka = ${JSON.stringify(doraMetadata)}),`,
    'E.value = "input"',
  ].join(' ');

  patchedBundle = replaceExactly(
    patchedBundle,
    initializationNeedle,
    initializationReplacement,
    'Dora metadata'
  );

  const converterNeedle = `  baseToDisplay(n, o = 6) {
    const d = this.metadata[n.denom];
    if (!d)
      return n;
    const u = d.denom_units.find((c) => c.denom === d.display);
    return u ? {
      amount: BigNumber(Number(n.amount)).div(BigNumber(10).pow(u.exponent)).toFixed(o),
      denom: u.denom.toUpperCase()
    } : n;
  }
  baseToUnit(n, o, d = 6) {
    const u = this.metadata[n.denom];
    if (!u)
      return n;
    const l = u.denom_units.find((A) => A.denom === o);
    if (!l)
      return n;
    const c = BigNumber(Number(n.amount)).div(BigNumber(10).pow(l.exponent));
    return {
      amount: parseFloat(c.toFixed(d)).toString(),
      denom: l.denom
    };
  }
  displayToBase(n, o) {
    const d = this.metadata[n];
    if (!d)
      return o;
    const u = d.denom_units.find((c) => c.denom === o.denom);
    return u ? {
      amount: BigNumber(Number(o.amount)).times(BigNumber(10).pow(u.exponent)).toFixed(),
      denom: n
    } : o;
  }`;
  const converterReplacement = `  baseToDisplay(n, o = 6) {
    const d = this.metadata[n.denom];
    if (!d)
      return n;
    const u = d.denom_units.find((c) => c.denom === d.display);
    return u ? {
      amount: BigNumber(n.amount).div(BigNumber(10).pow(u.exponent)).toFixed(o),
      denom: u.denom.toUpperCase()
    } : n;
  }
  baseToUnit(n, o, d) {
    const u = this.metadata[n.denom];
    if (!u)
      return n;
    const l = u.denom_units.find((A) => A.denom === o);
    if (!l)
      return n;
    const c = BigNumber(n.amount).div(BigNumber(10).pow(l.exponent));
    const A = c.toFixed(d == null ? l.exponent : d);
    return {
      amount: A.includes(".") ? A.replace(/0+$/, "").replace(/\\.$/, "") : A,
      denom: l.denom
    };
  }
  displayToBase(n, o) {
    const d = this.metadata[n];
    if (!d)
      return o;
    const u = d.denom_units.find((c) => c.denom === o.denom);
    return u ? {
      amount: BigNumber(o.amount).times(BigNumber(10).pow(u.exponent)).toFixed(),
      denom: n
    } : o;
  }`;

  patchedBundle = replaceExactly(
    patchedBundle,
    converterNeedle,
    converterReplacement,
    'exact token conversion'
  );

  const validationNeedle =
    'Number(I.value) > 0 || ($ = !1, w = "Amount should be great than 0"), { ok: $, error: w }';
  const validationReplacement =
    'Number(I.value) > 0 || ($ = !1, w = "Amount should be great than 0"), BigNumber(C.value[0].value.amount.amount).lte(BigNumber(B.value.amount || "0")) || ($ = !1, w = "Amount exceeds available balance"), BigNumber(B.value.amount || "0").gt(0) || ($ = !1, w = "No delegation balance available for this validator"), { ok: $, error: w }';

  patchedBundle = replaceExactly(
    patchedBundle,
    validationNeedle,
    validationReplacement,
    'redelegation balance validation'
  );

  const availableBalanceNeedle =
    'const $ = new TokenUnitConverter(o.metadata), w = B.value || { amount: "0", denom: A.value };';
  const availableBalanceReplacement =
    'const $ = new TokenUnitConverter(o.metadata), w = B.value && B.value.denom ? B.value : { amount: "0", denom: A.value };';

  patchedBundle = replaceExactly(
    patchedBundle,
    availableBalanceNeedle,
    availableBalanceReplacement,
    'missing redelegation balance display'
  );

  const delegationLoadNeedle = `      getDelegations(o.endpoint, d.value.validator_address, o.sender).then(($) => {
        B.value = $.delegation_response.balance;
      }).catch(($) => {
        G.value = $;
      }), getStakingParam(o.endpoint).then(($) => {`;
  const delegationLoadReplacement = `      getDelegations(o.endpoint, d.value.validator_address, o.sender).then(($) => {
        const w = $ && $.delegation_response && $.delegation_response.balance;
        if (!w) {
          B.value = { amount: "0", denom: "" };
          G.value = $.message || "No delegation balance available for this validator";
          return;
        }
        B.value = w, G.value = "";
      }).catch(($) => {
        B.value = { amount: "0", denom: "" };
        G.value = $.message || "Unable to load delegation balance";
      }), getStakingParam(o.endpoint).then(($) => {`;

  patchedBundle = replaceExactly(
    patchedBundle,
    delegationLoadNeedle,
    delegationLoadReplacement,
    'missing redelegation response handling'
  );

  patchedBundle = replaceExactly(
    patchedBundle,
    'disabled: l.value',
    'disabled: l.value || !V.value.isValid.ok',
    'invalid transaction submit state'
  );

  const maxButtonNeedle = `              [vModelText, I.value]
            ]),
            withDirectives(createBaseVNode("select", {`;
  const maxButtonReplacement = `              [vModelText, I.value]
            ]),
            createBaseVNode("button", {
              type: "button",
              class: "btn btn-outline join-item",
              onClick: () => I.value = P.value.display.amount
            }, "MAX"),
            withDirectives(createBaseVNode("select", {`;

  patchedBundle = replaceExactly(
    patchedBundle,
    maxButtonNeedle,
    maxButtonReplacement,
    'redelegation MAX button'
  );

  const unbondValidationNeedle =
    'return o.sender || (C = !1, O = "Sender is empty"), d.value.validator_address || (C = !1, O = "Validator is empty"), Number(l.value) > 0 || (C = !1, O = "Amount should be great than 0"), { ok: C, error: O };';
  const unbondValidationReplacement =
    'return o.sender || (C = !1, O = "Sender is empty"), d.value.validator_address || (C = !1, O = "Validator is empty"), Number(l.value) > 0 || (C = !1, O = "Amount should be great than 0"), BigNumber(I.value[0].value.amount.amount).lte(BigNumber(V.value.base.amount || "0")) || (C = !1, O = "Amount exceeds available balance"), BigNumber(V.value.base.amount || "0").gt(0) || (C = !1, O = "No delegation balance available for this validator"), { ok: C, error: O };';

  patchedBundle = replaceExactly(
    patchedBundle,
    unbondValidationNeedle,
    unbondValidationReplacement,
    'unbond balance validation'
  );

  const unbondLoadNeedle = `      getDelegations(o.endpoint, d.value.validator_address, o.sender).then((C) => {
        u.value = C.delegation_response;
      }).catch((C) => {
        A.value = C;
      });`;
  const unbondLoadReplacement = `      getDelegations(o.endpoint, d.value.validator_address, o.sender).then((C) => {
        if (!C || !C.delegation_response || !C.delegation_response.balance) {
          u.value = { balance: { amount: "0", denom: "" } };
          A.value = C.message || "No delegation balance available for this validator";
          return;
        }
        u.value = C.delegation_response, A.value = "";
      }).catch((C) => {
        u.value = { balance: { amount: "0", denom: "" } };
        A.value = C.message || "Unable to load delegation balance";
      });`;

  patchedBundle = replaceExactly(
    patchedBundle,
    unbondLoadNeedle,
    unbondLoadReplacement,
    'missing unbond response handling'
  );

  const unbondMaxNeedle = `            }, null, 8, _hoisted_7$9), [
              [vModelText, l.value]
            ]),
            withDirectives(createBaseVNode("select", {`;
  const unbondMaxReplacement = `            }, null, 8, _hoisted_7$9), [
              [vModelText, l.value]
            ]),
            createBaseVNode("button", {
              type: "button",
              class: "btn btn-outline join-item",
              onClick: () => l.value = V.value.display.amount
            }, "MAX"),
            withDirectives(createBaseVNode("select", {`;

  patchedBundle = replaceExactly(
    patchedBundle,
    unbondMaxNeedle,
    unbondMaxReplacement,
    'unbond MAX button'
  );

  fs.writeFileSync(mainPath, patchedBundle);

  console.log(
    `Prepared Dora widget with DORA/peaka metadata in ${outputDir}.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
