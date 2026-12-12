/** Hosts a Gladnod snippet may point at. */
const KNOWN_HOSTS = ["gladnod.cc", "cdn.gladnod.cc", "gladnod.mrcru96.workers.dev"]

/** Banner script URL from a site key or a whole snippet, or null when it isn't a Gladnod one. */
export function scriptUrl(input: string): string | null {
  const v = input.trim()
  if (/^[a-z2-9]{6,16}$/i.test(v)) return `https://gladnod.cc/s/${v.toLowerCase()}.js`
  const m = /https:\/\/([a-z0-9.-]+)\/s\/([a-z2-9]{6,16})\.js/i.exec(v)
  if (!m || !KNOWN_HOSTS.includes(m[1].toLowerCase())) return null
  return `https://${m[1].toLowerCase()}/s/${m[2].toLowerCase()}.js`
}

export const tag = (url: string) => `<script src="${url}" data-cfasync="false" data-gn-via="framer"></script>`

/** The script URL in HTML this plugin set earlier, if any. */
export function urlInHtml(html: string | null | undefined): string | null {
  const m = html ? /src="([^"]+)"/.exec(html) : null
  return m ? scriptUrl(m[1]) : null
}
