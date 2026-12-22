// Checks the built site in dist/. Run with `npm run check`, which builds first.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const html = readFileSync('dist/index.html', 'utf8')
const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])

// Visible words only: tags out, spaces collapsed, no space left before punctuation.
const text = (s) =>
  s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.:;])/g, '$1').trim()

const pngSize = (file) => {
  const b = readFileSync(file)
  return [b.readUInt32BE(16), b.readUInt32BE(20)]
}

const PRODUCTS = [
  'https://www.permanenthomes.org/',
  'https://www.homezero.md/',
  'https://github.com/peteknowsai/ship',
]
// Shown on the page but not open to visitors, so each says so and none has a link.
const NOT_OPEN = ['Once Upon a Blank', 'K Dice', 'heySwain, with AI', 'Transparent Towns']
const FOOT = [
  'https://www.linkedin.com/in/peteknowsai',
  'https://github.com/peteknowsai',
  'https://x.com/peteknowsai',
]
const BOOKING = 'https://cal.com/peteknowai/30min'
const SITE = 'https://www.peteknowsai.xyz/'

test('one h1 with the headline', () => {
  const h1 = html.match(/<h1[ >][\s\S]*?<\/h1>/g) || []
  assert.equal(h1.length, 1)
  assert.match(text(h1[0]), /I used to lead the team\. Now I am the team\./)
})

test("the words are the design of record's", () => {
  const words = (s) => text(s.replace(/<!--[\s\S]*?-->/g, '').replace(/<svg[\s\S]*?<\/svg>/g, ''))
  const board = words(readFileSync('specs/designs/2026-12-21-portfolio.html', 'utf8'))
  assert.ok(board.length > 2000, `only ${board.length} characters read from the design`)
  assert.equal(words(html.match(/<body>([\s\S]*)<\/body>/)[1]), board)
})

test('the projects people can open are linked, in order', () => {
  assert.deepEqual(hrefs.filter((h) => PRODUCTS.includes(h)), PRODUCTS)
})

test('projects that are not open say so and have no link', () => {
  for (const name of NOT_OPEN) {
    const at = html.indexOf(`<p class="name">${name}</p>`)
    assert.ok(at > 0, `${name} is missing`)
    const part = html.slice(at, html.indexOf('</section>', at))
    assert.match(part, /(isn't open|Not open) to/, name)
    assert.doesNotMatch(part, /<a\b/, name)
  }
})

test('the only booking is the free 30-minute call', () => {
  const cal = hrefs.filter((h) => h.includes('cal.com'))
  assert.ok(cal.length >= 1, 'no booking link')
  assert.deepEqual([...new Set(cal)], [BOOKING])
  assert.doesNotMatch(html, /consult/i)
})

test('email, resume and the foot links', () => {
  assert.ok(hrefs.includes('mailto:pete@peteknowsai.xyz'))
  assert.ok(hrefs.includes('/resume.pdf'))
  for (const link of FOOT) assert.equal(hrefs.filter((h) => h === link).length, 1, link)
  assert.ok(existsSync('dist/resume.pdf'))
})

test('names no town', () => {
  assert.doesNotMatch(html, /Paonia|Colorado/i)
  assert.doesNotMatch(readFileSync('scripts/og.html', 'utf8'), /Paonia|Colorado/i)
})

test('nothing loads from another host, no script, no form', () => {
  assert.doesNotMatch(html, /<script/i)
  assert.doesNotMatch(html, /<form/i)
  const local = /^\/(?!\/)/
  const srcs = [...html.matchAll(/\ssrc="([^"]*)"/g)].map((m) => m[1])
  assert.ok(srcs.length >= 6, `only ${srcs.length} pictures`)
  for (const src of srcs) assert.match(src, local)
  const loading = [...html.matchAll(/<link\b[^>]*>/g)]
    .map((m) => m[0])
    .filter((l) => /rel="(stylesheet|preload|modulepreload|icon|apple-touch-icon)"/.test(l))
  assert.ok(loading.some((l) => l.includes('rel="stylesheet"')), 'no stylesheet')
  for (const link of loading) assert.match(link.match(/href="([^"]*)"/)[1], local)
  for (const file of readdirSync('dist/assets').filter((f) => f.endsWith('.css'))) {
    const css = readFileSync(`dist/assets/${file}`, 'utf8')
    assert.doesNotMatch(css, /url\(\s*['"]?(https?:)?\/\//)
    assert.doesNotMatch(css, /@import/)
  }
})

test('every outside address is one the page is meant to have', () => {
  const allowed = [...PRODUCTS, ...FOOT, BOOKING]
  const urls = [...html.matchAll(/https?:\/\/[^"'\s)<>]+/g)].map((m) => m[0])
  assert.ok(urls.length >= 10, `only ${urls.length} addresses found`)
  for (const url of urls) {
    assert.ok(allowed.includes(url) || url.startsWith(SITE), `unexpected address: ${url}`)
  }
  assert.doesNotMatch(html, /(?:src|href|srcset|content)="\/\//)
  assert.doesNotMatch(html, /url\(\s*['"]?\/\//)
})

test('font preloads name the files the stylesheet loads', () => {
  const css = readdirSync('dist/assets')
    .filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(`dist/assets/${f}`, 'utf8'))
    .join('')
  const preloads = [...html.matchAll(/<link rel="preload"[^>]*href="([^"]+)"/g)].map((m) => m[1])
  assert.equal(preloads.length, 2)
  for (const href of preloads) assert.ok(css.includes(href), `${href} is preloaded but never used`)
})

test('link preview points at www', () => {
  const meta = (key) =>
    (html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`)) || [])[1] || ''
  for (const key of ['og:url', 'og:image', 'twitter:image']) {
    assert.ok(meta(key).startsWith(SITE), `${key} is "${meta(key)}"`)
  }
  assert.match(html, new RegExp(`<link rel="canonical" href="${SITE}"`))
  assert.deepEqual(pngSize('dist/og.png'), [1200, 630])
})

test('icons', () => {
  assert.deepEqual(pngSize('dist/icon.png'), [48, 48])
  assert.deepEqual(pngSize('dist/apple-touch-icon.png'), [180, 180])
})

test('the old pages are gone', () => {
  assert.ok(!existsSync('dist/whatsapp.html'))
  assert.ok(!existsSync('dist/images/whatsapp.png'))
})

test('crawlers get a real robots.txt, not the page', () => {
  assert.match(readFileSync('dist/robots.txt', 'utf8'), /^User-agent: \*\nAllow: \/\n$/)
})

test('every image has an alt attribute', () => {
  for (const img of html.matchAll(/<img\b[^>]*>/g)) assert.match(img[0], /\salt="/)
})

test('history has eight rows with the career break', () => {
  const hist = html.match(/<ul class="hist"[^>]*>([\s\S]*?)<\/ul>/)
  assert.ok(hist, 'no history list')
  assert.equal((hist[1].match(/<li\b/g) || []).length, 8)
  assert.match(hist[1], /Career break/)
  const titles = [...hist[1].matchAll(/<span class="ti">([^<]*)<\/span>/g)].map((m) => m[1])
  assert.equal(titles.length, 8)
  for (const title of titles) assert.doesNotMatch(title, /\bSr\b/, `spell out Senior: ${title}`)
})

test('the resume has no phone number and no town', () => {
  let words
  try {
    words = execFileSync('pdftotext', ['dist/resume.pdf', '-'], { encoding: 'utf8' })
  } catch (e) {
    assert.fail(e.code === 'ENOENT' ? 'pdftotext not found: install poppler' : String(e))
  }
  assert.doesNotMatch(words, /\(?\d{3}\)?[\s.\-–]*\d{3}[\s.\-–]*\d{4}/)
  assert.doesNotMatch(words, /Paonia|Colorado/i)
  assert.match(words, /heySwain/)
  assert.doesNotMatch(words, /Cells/)
})
