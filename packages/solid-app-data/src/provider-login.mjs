import './metro-runtime.mjs';
import { discover, register, validateIdToken } from '@muze-nl/metro-oidc';
import oauth2 from '@muze-nl/metro-oauth2/oauth2';
import dpop from '@muze-nl/metro-oauth2/dpop';
import { authorizePopup } from '@muze-labs/jsfs-solid';
import { refreshAuthorizationUrl } from './authorization.mjs';
import { httpUrl } from './url.mjs';

export function accountAddress(input) {
  const address = String(input || '').trim();
  if (!address || /\s/.test(address)) {
    throw new Error('solid-app-data: Enter your WebID or your provider’s address.');
  }
  return httpUrl(address.includes('://') ? address : 'https://' + address);
}

export async function authorizeProvider(issuer, popup, requireCurrent, onProvider) {
  const providerStore = metro.oidcStore(issuer);
  const metadata = providerStore.get('openid_configuration') ||
    await discover({ issuer });
  if (httpUrl(metadata.issuer) !== issuer) {
    throw new Error('solid-app-data: The provider returned a different issuer.');
  }
  requireCurrent();
  const redirect = new URL('../redirect.html', location.href).href;
  let registration = providerStore.get('client_info');
  if (!registration?.client_id || !registration.redirect_uris?.includes(redirect)) {
    if (!metadata.registration_endpoint) {
      throw new Error('solid-app-data: This provider cannot register Workbench.');
    }
    registration = await register({
      registration_endpoint: metadata.registration_endpoint,
      client: metro.client(),
      client_info: {
        client_name: 'Muze Solid Apps',
        redirect_uris: [redirect],
        token_endpoint_auth_method: 'none',
        response_types: ['code'],
        grant_types: ['authorization_code', 'refresh_token']
      }
    });
  }
  requireCurrent();
  providerStore.set('openid_configuration', metadata);
  providerStore.set('client_info', registration);
  const tokens = new Map();
  const state = new Map();
  const nonce = crypto.randomUUID();
  const probe = new URL('../redirect.html', location.href);
  probe.searchParams.set('solid-sign-in', nonce);
  let identity;
  const transport = metro.client(issuer).with(async (request, next) => {
    requireCurrent();
    if (request.url === probe.href) {
      // Finish Metro's authorization without sending a token to a resource.
      return metro.response(null, { status: 204 });
    }
    const response = await next(request);
    if (request.url === metadata.token_endpoint && response.ok) {
      identity = (await response.clone().json()).id_token;
    }
    return response;
  }).with(dpop({
    site: issuer, token_endpoint: metadata.token_endpoint,
    dpop_signing_alg_values_supported: metadata.dpop_signing_alg_values_supported
  }));
  const client = transport.with(oauth2({
    client: transport,
    tokens,
    state: {
      get: () => state.get('value'),
      set: (value) => state.set('value', value),
      has: () => state.has('value'),
      delete: () => state.delete('value')
    },
    force_authorization: true,
    oauth2_configuration: {
      client_id: registration.client_id,
      token_endpoint_auth_method: 'none',
      token_type: 'DPoP',
      grant_type: 'authorization_code',
      response_type: 'code',
      response_mode: 'query',
      authorization_endpoint: metadata.authorization_endpoint,
      token_endpoint: metadata.token_endpoint,
      redirect_uri: redirect,
      scope: 'openid webid',
      issuer,
      authorization_response_iss_parameter_supported:
        metadata.authorization_response_iss_parameter_supported,
      nonce
    },
    authorize_callback: (url) => {
      onProvider?.(issuer);
      return authorizePopup(refreshAuthorizationUrl(url, issuer), { popup });
    }
  }));
  await client.get(probe.href);
  requireCurrent();
  const response = await metro.client().get(metadata.jwks_uri);
  if (!response.ok) {
    throw new Error('solid-app-data: The provider’s signing keys are unavailable.');
  }
  const { claims } = await validateIdToken(identity, {
    issuer,
    client_id: registration.client_id,
    jwks: await response.json(),
    openid_configuration: metadata,
    nonce
  });
  const webId = httpUrl(claims.webid || claims.sub);
  requireCurrent();
  return { webId, tokens, identity, claims };
}
