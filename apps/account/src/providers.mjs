// First six hosted pod providers from https://solidproject.org/get_a_pod.
// Each entry pairs the directory's registration link and metadata with its
// verified OpenID Provider issuer address for signing in afterwards.
export const podProviders = [
  {
    id: 'brolly.id',
    name: 'brolly.id',
    url: 'https://www.brolly.id/',
    displayHost: 'www.brolly.id',
    organization: 'Stucco Software',
    location: 'US',
    issuer: 'https://brolly.id/'
  },
  {
    id: 'data-pod',
    name: 'Data Pod',
    url: 'https://igrant.io/datapod.html',
    displayHost: 'igrant.io/datapod.html',
    organization: 'iGrant.io.Sweden',
    location: 'EU',
    issuer: 'https://datapod.igrant.io/'
  },
  {
    id: 'inrupt-pod-spaces',
    name: 'Inrupt Pod Spaces',
    url: 'https://start.inrupt.com/profile',
    displayHost: 'start.inrupt.com/profile',
    organization: 'Inrupt Inc.',
    location: 'US & EU; or Asia Pacific',
    issuer: 'https://login.inrupt.com/'
  },
  {
    id: 'privatedatapod.com',
    name: 'privatedatapod.com',
    url: 'https://privatedatapod.com/',
    displayHost: 'privatedatapod.com',
    organization: 'Pod42 LLC',
    location: 'US',
    issuer: 'https://privatedatapod.com/'
  },
  {
    id: 'redpencil.io',
    name: 'redpencil.io',
    url: 'https://solid.redpencil.io/',
    displayHost: 'solid.redpencil.io',
    organization: 'redpencil.io',
    location: 'EU',
    issuer: 'https://solid.redpencil.io/'
  },
  {
    id: 'solid.openlinksw.com',
    name: 'solid.openlinksw.com',
    url: 'https://solid.openlinksw.com:8445/register',
    displayHost: 'solid.openlinksw.com:8445',
    organization: 'OpenLink Software',
    location: 'US',
    issuer: 'https://solid.openlinksw.com:8445/'
  }
];

export function shuffledProviders(random = Math.random) {
  const list = podProviders.slice();
  for (let index = list.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = list[index];
    list[index] = list[swap];
    list[swap] = current;
  }
  return list;
}

export function findProvider(id) {
  return podProviders.find((provider) => provider.id === id) || null;
}
