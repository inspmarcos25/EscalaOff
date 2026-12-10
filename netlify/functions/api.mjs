import { getStore } from '@netlify/blobs';
import { createHandler } from '../lib/core.mjs';

export default async (req) => {
  const handle = createHandler({
    sessions: getStore({ name: 'sessions', consistency: 'strong' }),
    userdata: getStore({ name: 'userdata', consistency: 'strong' }),
    accounts: getStore({ name: 'accounts', consistency: 'strong' }),
    cache: getStore('cache'),
    opensky: { clientId: process.env.OPENSKY_CLIENT_ID || '', clientSecret: process.env.OPENSKY_CLIENT_SECRET || '' },
    clientId: process.env.GOOGLE_CLIENT_ID || '',
  });
  return handle(req);
};

export const config = { path: '/api/*' };
