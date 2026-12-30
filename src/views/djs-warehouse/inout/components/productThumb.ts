const thumbProcess = 'x-oss-process=image/resize,m_lfit,w_96,h_96/quality,q_80';
const reservedParams = new Set(['x-oss-process', 'signature', 'ossaccesskeyid', 'expires', 'x-oss-signature', 'x-oss-credential']);

export function toProductThumbUrl(url?: string): string | undefined {
  if (!url || !/^https?:\/\//i.test(url)) return url;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!/(?:^|\.)oss-[a-z0-9-]+\.aliyuncs\.com$/.test(hostname) || hostname.endsWith('-internal.aliyuncs.com')) return url;
  if (Array.from(parsed.searchParams.keys()).some((key) => reservedParams.has(key.toLowerCase()))) return url;

  const hashIndex = url.indexOf('#');
  const base = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const hash = hashIndex === -1 ? '' : url.slice(hashIndex);
  const separator = !base.includes('?') ? '?' : base.endsWith('?') || base.endsWith('&') ? '' : '&';
  return `${base}${separator}${thumbProcess}${hash}`;
}
