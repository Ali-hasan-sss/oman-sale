'use client';

import { useEffect } from 'react';

import { getApiBaseUrl } from '@/lib/api-base-url';
import { api } from '@/lib/api';
import { setMediaAccess, setMediaBaseUrl } from '@/lib/media-url';

export function MediaConfigBootstrap() {
  useEffect(() => {
    let active = true;

    api
      .get<{ data: { publicBaseUrl: string | null; access?: 'private' | 'public' | 'local' } }>('/media/config')
      .then((response) => {
        if (!active) return;

        const { publicBaseUrl, access } = response.data.data;
        setMediaAccess(access ?? null);

        if (access === 'public' && publicBaseUrl) {
          // Direct S3/CDN URLs — browsers never pull media bytes through the API.
          setMediaBaseUrl(publicBaseUrl);
          return;
        }

        // Private/local keep the stable API media route (now a lightweight S3 redirect).
        setMediaBaseUrl(`${getApiBaseUrl()}/media/files`);
      })
      .catch(() => {
        setMediaAccess('private');
        setMediaBaseUrl(`${getApiBaseUrl()}/media/files`);
      });

    return () => {
      active = false;
    };
  }, []);

  return null;
}
