/**
 * Obvious automated clients, judged from the User-Agent header alone. The header is read and thrown away:
 * nothing about it is stored (the consent log keeps only a browser family). Only catches honest bots, crawlers,
 * headless browsers and scripts; a bot that pretends to be Chrome looks like a visitor, and that is accepted.
 */
const BOT_UA = /((?<!cu)bot|crawler|spider|slurp)\b|headless|phantomjs|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|puppeteer|playwright|selenium|webdriver|curl\/|wget|python|aiohttp|httpx|requests\/|node-fetch|undici|axios|go-http|java\/|libwww|scrapy|okhttp\/[0-9.]+$/i;

export function isBotUa(ua: string | null | undefined): boolean {
  if (!ua || ua.length < 12) return true; // real browsers send a long header; none at all is a script
  return BOT_UA.test(ua);
}
