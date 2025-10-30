export type SiteMeta = {
  name: string;
  url: string; // canonical origin without trailing slash
  titleTemplate: string; // e.g., "%s | Plan a Tour"
  defaultTitle: string;
  defaultDescription: string;
  socialImage: string;
  twitter: string;
};

export const SITE_META: SiteMeta = {
  name: 'Plan a Tour',
  url: (import.meta.env.VITE_SITE_URL as string) || 'https://plan-a-tour.example.com',
  titleTemplate: '%s | Plan a Tour',
  defaultTitle: 'Plan a Tour — Create itineraries, find destinations, and travel smart',
  defaultDescription:
    'Plan your trip with custom itineraries, discover destinations, join travel communities, and manage tours with ease. Free and mobile-friendly.',
  socialImage:
    'https://res.cloudinary.com/dfnpgl0bb/image/upload/v1754735932/ChatGPT_Image_Aug_9_2025_04_08_32_PM_ekvene.png',
  twitter: '@plana_tour',
};

export const buildCanonical = (path: string) => {
  const base = SITE_META.url.replace(/\/$/, '');
  if (!path || path === '/') return base + '/';
  return base + (path.startsWith('/') ? path : `/${path}`);
};
