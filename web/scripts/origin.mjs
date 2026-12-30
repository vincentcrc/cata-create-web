// The loopback companion accepts one origin, selected before packaging.
// Do not infer it from request headers or embed arbitrary environment values.
export const localOrigin = 'http://127.0.0.1:4640'

export function projectOrigin(value = localOrigin) {
  const invalid = () => new Error('CATA_WEB_ORIGIN must be one HTTPS origin or a local loopback origin with a port')
  let url
  try {
    url = new URL(value)
  } catch {
    throw invalid()
  }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  if (
    (value !== url.origin && value !== url.origin + '/') ||
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:' && url.port)) ||
    (!local && !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(url.hostname)) ||
    url.port === '0'
  ) throw invalid()
  return url.origin
}
