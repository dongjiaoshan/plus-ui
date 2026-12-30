import { describe, expect, it } from 'vitest';
import { toProductThumbUrl } from './productThumb';

const ossUrl = 'https://warehouse.oss-cn-hangzhou.aliyuncs.com/product%20photo.jpg';
const process = 'x-oss-process=image/resize,m_lfit,w_96,h_96/quality,q_80';

describe('toProductThumbUrl', () => {
  it.each([
    [ossUrl, `${ossUrl}?${process}`],
    ['https://oss-cn-hangzhou.aliyuncs.com/warehouse/product.jpg', `https://oss-cn-hangzhou.aliyuncs.com/warehouse/product.jpg?${process}`],
    [`${ossUrl}?`, `${ossUrl}?${process}`],
    [`${ossUrl}#photo`, `${ossUrl}?${process}#photo`],
    [`${ossUrl}?v=1&name=a%20b#photo`, `${ossUrl}?v=1&name=a%20b&${process}#photo`],
    [ossUrl.replace('https:', 'http:'), `${ossUrl.replace('https:', 'http:')}?${process}`]
  ])('appends the resize and quality settings to %s', (url, expected) => {
    expect(toProductThumbUrl(url)).toBe(expected);
  });

  it.each(['sIgNaTuRe', 'OSSAccessKeyId', 'expires', 'X-OSS-Signature', 'x-oss-credential', 'X-OSS-PROCESS', '%53ignature'])(
    'preserves OSS URLs containing %s',
    (parameter) => {
      const url = `${ossUrl}?v=1&${parameter}=existing`;
      expect(toProductThumbUrl(url)).toBe(url);
    }
  );

  it.each([
    undefined,
    '',
    '/product/photo.jpg',
    '//warehouse.oss-cn-hangzhou.aliyuncs.com/product.jpg',
    'http://localhost:9000/warehouse/product.jpg',
    'http://minio.example.com/warehouse/product.jpg',
    'https://warehouse.oss-cn-hangzhou-internal.aliyuncs.com/product.jpg',
    'https://oss-cn-hangzhou-internal.aliyuncs.com/warehouse/product.jpg',
    'https://ecs.aliyuncs.com/product.jpg',
    'https://warehouse.oss-cn-hangzhou.aliyuncs.com.example.com/product.jpg',
    'ftp://warehouse.oss-cn-hangzhou.aliyuncs.com/product.jpg',
    'https://%/product.jpg'
  ])('returns %s untouched', (url) => {
    expect(toProductThumbUrl(url)).toBe(url);
  });
});
