const blockedHosts = ['localhost', 'local', 'internal', 'home.arpa']
const ports = new Set(['', '80', '443', '8080', '8443'])
const ipv4Ranges: Array<[string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3]
]

function ipv4Number(address: string): number {
  return address.split('.').reduce((value, octet) => (value << 8) | Number(octet), 0)
}

const blockedIpv4 = ipv4Ranges.map(([address, bits]) => ({ prefix: ipv4Number(address) >>> (32 - bits), bits }))

function publicIpv4(address: number): boolean {
  return !blockedIpv4.some(({ prefix, bits }) => (address >>> (32 - bits)) === prefix)
}

export function isPublicHttpHost(hostname: string): boolean {
  // The URL constructor canonicalizes IP literals before this check.
  const host = hostname.toLowerCase().replace(/\.+$/, '')
  if (host.startsWith('[')) {
    const mapped = /^\[::ffff:([a-f\d]{1,4}):([a-f\d]{1,4})\]$/.exec(host)
    if (mapped) return publicIpv4((parseInt(mapped[1], 16) << 16) | parseInt(mapped[2], 16))
    const [first, second] = host.slice(1, -1).split(':', 2).map((part) => parseInt(part || '0', 16))
    return first >= 0x2000 && first < 0x4000 && first !== 0x2002 &&
      !(first === 0x2001 && (second < 0x200 || second === 0xdb8)) &&
      !(first === 0x3fff && second < 0x1000)
  }
  if (/^(?:\d+\.){3}\d+$/.test(host)) {
    return publicIpv4(ipv4Number(host))
  }
  return host.includes('.') && !blockedHosts.some((name) => host === name || host.endsWith(`.${name}`))
}

export function parseHttpUrl(value: string): URL | null {
  if (!value || value.length > 2048) return null
  try {
    const url = new URL(value)
    return url.href.length <= 2048 && (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.username && !url.password && ports.has(url.port) ? url : null
  } catch {
    return null
  }
}
