const baseUrl = import.meta.env.BASE_URL || '/';

export function sitePath(path = '/'): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const cleanPath = path.replace(/^\/+/, '');

  return `${base}${cleanPath}`;
}

export function currentRoutePath(): string {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const base = baseUrl.replace(/\/+$/, '');

  if (base && pathname.startsWith(base)) {
    return pathname.slice(base.length) || '/';
  }

  return pathname;
}
