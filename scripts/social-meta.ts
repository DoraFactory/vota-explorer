import type { HtmlTagDescriptor } from 'vite';

// Share crawlers read the initial HTML, before the Vue router starts.
export function socialMeta(mainnet: boolean): HtmlTagDescriptor[] {
  const network = mainnet ? 'Mainnet' : 'Testnet';
  const origin = mainnet
    ? 'https://vota-explorer.dorafactory.org'
    : 'https://vota-testnet-explorer.dorafactory.org';
  const image = origin + '/social/' + network.toLowerCase() + '-v1.png';
  const title = 'Dora Vota Explorer · ' + network;
  const description = 'Explore blocks, transactions, validators and governance proposals on the Dora Vota ' + network + '.';
  const alt = title + ' — three orange blocks bearing the Dora Vota logo.';
  const tags = {
    description,
    'og:type': 'website',
    'og:site_name': 'Dora Vota Explorer',
    'og:url': origin + '/',
    'og:title': title,
    'og:description': description,
    'og:image': image,
    'og:image:type': 'image/png',
    'og:image:width': '1200',
    'og:image:height': '630',
    'og:image:alt': alt,
    'twitter:card': 'summary_large_image',
    'twitter:site': '@DoraFactory',
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': image,
    'twitter:image:alt': alt,
  };
  return Object.entries(tags).map(([key, content]) => ({
    tag: 'meta',
    attrs: { [key.startsWith('og:') ? 'property' : 'name']: key, content },
  }));
}
