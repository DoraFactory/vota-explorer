// Local development transport only. Production and other chains keep their selected endpoint.
export function delegateEndpoint(type: string, endpoint: string, chain: string, origin: string) {
  if (type === 'delegate' && chain === 'doravotatestnet' && origin === 'http://127.0.0.1:5173'
      && endpoint.replace(/\/$/, '') === 'https://vota-testnet-rest.dorafactory.org') {
    return `${origin}/pqc-rest`;
  }
  return endpoint;
}
