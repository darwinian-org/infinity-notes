import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync} from 'node:fs'
import {mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const args = process.argv.slice(2)
const option = (name) => {
  const index = args.indexOf(name)
  return index === -1 ? undefined : args[index + 1]
}
const configPath = option('--config')
const genericConfig = configPath ? JSON.parse(readFileSync(configPath, 'utf8')) : null
const evidenceOut = option('--evidence-out')
const baseUrl = (
  args.find((argument) => /^https?:\/\//.test(argument)) ||
  genericConfig?.frontendUrl ||
  'http://127.0.0.1:4173'
).replace(/\/+$/, '')
const chromeBin =
  process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const port = 9300 + Math.floor(Math.random() * 500)
const userDataDir = await mkdtemp(join(tmpdir(), 'infinity-notes-mobile-smoke-'))

const chrome = spawn(
  chromeBin,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  {stdio: ['ignore', 'ignore', 'pipe']},
)

const cleanup = async () => {
  chrome.kill('SIGTERM')
  await new Promise((resolve) => setTimeout(resolve, 250))
  await rm(userDataDir, {recursive: true, force: true, maxRetries: 5, retryDelay: 100})
}

const fail = async (message) => {
  console.error(`mobile-smoke: ${message}`)
  await cleanup()
  process.exit(1)
}

const waitForDebugger = async () => {
  const deadline = Date.now() + 10000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`)
      if (response.ok) return
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }

  await fail('Chrome debugger did not become available')
}

let commandId = 0

const openPage = async () => {
  const target = await fetch(
    `http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`,
    {method: 'PUT'},
  ).then((response) => response.json())
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  const pending = new Map()

  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message)
      pending.delete(message.id)
    }
  })

  await new Promise((resolve) => ws.addEventListener('open', resolve, {once: true}))

  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++commandId
      pending.set(id, resolve)
      ws.send(JSON.stringify({id, method, params}))
    })

  const evaluate = async (expression) => {
    const response = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (response.result.exceptionDetails) {
      throw new Error(JSON.stringify(response.result.exceptionDetails))
    }
    return response.result.result.value
  }

  await send('Page.enable')
  await send('Runtime.enable')

  return {send, evaluate, close: () => ws.close()}
}

const routeUrl = (route) => `${baseUrl}${route}`

const routes = [
  '/',
  '/books/surfaces-and-essences',
  '/books/surfaces-and-essences/Welcome?stacked=About',
  '/books/surfaces-and-essences/threads/Analogy%20as%20the%20Core%20of%20Cognition',
  '/books/surfaces-and-essences/concepts/Analogy-Categorization%20Identity',
]

const inspect = async (route, width, height = 844) => {
  const page = await openPage()
  await page.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 3,
    mobile: true,
  })
  await page.send('Page.navigate', {url: routeUrl(route)})
  await new Promise((resolve) => setTimeout(resolve, 5000))
  const data = await page.evaluate(`(() => ({
    url: location.href,
    mode: document.querySelector('.browser') ? 'browser' : document.querySelector('.fallback') ? 'fallback' : 'unknown',
    headings: Array.from(document.querySelectorAll('[data-note-path] h1')).map((heading) => heading.textContent.trim()),
    stackEdges: Array.from(document.querySelectorAll('[data-mobile-stack-edge]')).map((edge) => {
      const rect = edge.getBoundingClientRect()
      const title = edge.querySelector('.mobile-stack-trail-edge-title')
      const titleRect = title?.getBoundingClientRect()
      const titleRange = title ? document.createRange() : null
      titleRange?.selectNodeContents(title)
      const textRect = titleRange?.getBoundingClientRect()
      return {
        label: edge.getAttribute('aria-label'),
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
        titleWidth: titleRect?.width ?? 0,
        titleHeight: titleRect?.height ?? 0,
        textTop: textRect?.top ?? 0,
        textBottom: textRect?.bottom ?? 0,
        boxShadow: getComputedStyle(edge).boxShadow,
      }
    }),
    bookHeader: (() => {
      const header = document.querySelector('[data-book-page-header]')
      if (!header) return null
      const rect = header.getBoundingClientRect()
      const home = header.querySelector('[data-header-home]')
      const title = header.querySelector('[data-header-title]')
      const about = header.querySelector('[data-header-about]')
      const homeRect = home?.getBoundingClientRect()
      const aboutRect = about?.getBoundingClientRect()
      const titleStyle = title ? getComputedStyle(title) : null
      return {
        top: rect.top,
        bottom: rect.bottom,
        height: rect.height,
        boxShadow: getComputedStyle(header).boxShadow,
        homeSize: homeRect ? Math.min(homeRect.width, homeRect.height) : 0,
        aboutSize: aboutRect ? Math.min(aboutRect.width, aboutRect.height) : 0,
        homeHref: home?.getAttribute('href') ?? null,
        aboutHref: about?.getAttribute('href') ?? null,
        title: title?.textContent?.trim() ?? null,
        whiteSpace: titleStyle?.whiteSpace ?? null,
        overflow: titleStyle?.overflow ?? null,
        textOverflow: titleStyle?.textOverflow ?? null,
      }
    })(),
    activeNote: (() => {
      const note = document.querySelector('.mobile-active-note')
      const rect = note?.getBoundingClientRect()
      return rect ? {
        top: rect.top,
        bottom: rect.bottom,
        boxShadow: getComputedStyle(note).boxShadow,
      } : null
    })(),
    readerTop: document.querySelector('.fallback')?.getBoundingClientRect().top ?? null,
    trailBackgroundImage: (() => {
      const trail = document.querySelector('.mobile-stack-trail')
      return trail ? getComputedStyle(trail).backgroundImage : 'none'
    })(),
    coverImageCount: document.querySelectorAll('.feed-cover-image').length,
    text: document.body.innerText,
    scroll: {
      documentWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      bodyWidth: document.body.scrollWidth,
      bodyClientWidth: document.body.clientWidth
    }
  }))()`)
  const screenshot = await page.send('Page.captureScreenshot', {format: 'png', fromSurface: true})
  data.screenshotSha256 = createHash('sha256').update(Buffer.from(screenshot.result.data, 'base64')).digest('hex')
  page.close()
  return data
}

const assertNoHorizontalOverflow = (route, width, data) => {
  const documentOverflow = data.scroll.documentWidth - data.scroll.clientWidth
  const bodyOverflow = data.scroll.bodyWidth - data.scroll.bodyClientWidth
  if (documentOverflow > 1 || bodyOverflow > 1) {
    throw new Error(
      `${route} overflowed at ${width}px: document +${documentOverflow}, body +${bodyOverflow}`,
    )
  }
}

try {
  chrome.stderr.on('data', () => {})
  await waitForDebugger()

  if (genericConfig) {
    if (
      typeof genericConfig.bookId !== 'string' ||
      typeof genericConfig.shelfLabel !== 'string' ||
      !Array.isArray(genericConfig.representativeRoutes) ||
      !Array.isArray(genericConfig.searchTerms)
    ) throw new Error('parameterized smoke config requires bookId, shelfLabel, representativeRoutes, and searchTerms')

    const routesToInspect = [...new Set(['/', `/books/${genericConfig.bookId}`, ...genericConfig.representativeRoutes])]
    const screenshots = {}
    const observations = []
    for (const width of genericConfig.widths ?? [320, 390, 430]) {
      for (const route of routesToInspect) {
        const data = await inspect(route, width)
        assertNoHorizontalOverflow(route, width, data)
        if (width === 390) screenshots[route] = data.screenshotSha256
        observations.push({route, width, mode: data.mode, screenshotSha256: data.screenshotSha256})
      }
    }
    const homepage = await inspect('/', 390)
    if (!homepage.text.includes(genericConfig.shelfLabel)) throw new Error('configured shelf label is absent from the homepage')
    for (const term of genericConfig.searchTerms) {
      if (!homepage.text.toLowerCase().includes(String(term).toLowerCase())) {
        throw new Error(`configured search term is absent from the homepage: ${term}`)
      }
    }
    const evidence = {schema_version: 1, observed_at: new Date().toISOString(), frontend_url: baseUrl,
      book_id: genericConfig.bookId, screenshots, observations,
      ui_assertions: {
        shelf_label_sha256: createHash('sha256').update(genericConfig.shelfLabel).digest('hex'),
        search_term_sha256s: genericConfig.searchTerms.map((term) => createHash('sha256').update(String(term)).digest('hex')),
      }}
    if (evidenceOut) writeFileSync(evidenceOut, `${JSON.stringify(evidence, null, 2)}\n`, {flag: 'wx', mode: 0o600})
    console.log(JSON.stringify(evidence))
    await cleanup()
    process.exit(0)
  }

  const homepage = await inspect('/', 390)
  if (
    !homepage.text.includes('How Do We Understand and Communicate?') ||
    homepage.text.includes('Mind & Cognition') ||
    homepage.coverImageCount < 1
  ) {
    throw new Error(`production homepage contract regressed: ${JSON.stringify(homepage)}`)
  }
  console.log('ok production homepage contract is preserved')

  const compactStack = await inspect(
    '/books/complete-conversations-with-god/Welcome?stacked=threads%2FFrom+personal+choice+to+shared+worlds',
    390,
  )
  const compactEdge = compactStack.stackEdges[0]
  if (
    compactStack.stackEdges.length !== 1 ||
    compactEdge.label !== 'Open Welcome' ||
    compactEdge.height < 24 ||
    compactEdge.height > 36 ||
    compactEdge.width < 280 ||
    compactEdge.titleWidth < 200 ||
    compactEdge.textTop < compactEdge.top ||
    compactEdge.textBottom > compactEdge.bottom ||
    compactStack.readerTop === null ||
    Math.abs(compactEdge.top - compactStack.readerTop) > 1 ||
    !compactStack.activeNote ||
    compactStack.activeNote.top >= 844 ||
    compactStack.activeNote.boxShadow !== 'none' ||
    compactStack.trailBackgroundImage !== 'none' ||
    compactStack.stackEdges.some((edge) => edge.boxShadow !== 'none')
  ) {
    throw new Error(
      `mobile stack edge is not a compact horizontal title strip: ${JSON.stringify(compactStack)}`,
    )
  }
  console.log('ok mobile stack edge is a compact horizontal title strip')

  const header = compactStack.bookHeader
  if (
    !header ||
    header.height < 59 ||
    header.height > 61 ||
    header.boxShadow !== 'none' ||
    header.homeSize < 40 ||
    header.aboutSize < 40 ||
    header.homeHref !== '/' ||
    header.aboutHref !== '/books/complete-conversations-with-god/About' ||
    header.title !== 'The Complete Conversations with God' ||
    header.whiteSpace !== 'nowrap' ||
    header.overflow !== 'hidden' ||
    header.textOverflow !== 'ellipsis' ||
    compactStack.readerTop === null ||
    Math.abs(header.bottom - compactStack.readerTop) > 1
  ) {
    throw new Error(
      `book header contract regressed: ${JSON.stringify(compactStack)}`,
    )
  }
  console.log('ok book header preserves compact identity and stack alignment')

  for (const width of [320, 390, 430]) {
    for (const route of routes) {
      const data = await inspect(route, width)
      assertNoHorizontalOverflow(route, width, data)
      console.log(`ok overflow ${width}px ${route}`)
    }
  }

  const stacked = await inspect(
    '/books/surfaces-and-essences/Welcome?stacked=About',
    390,
  )
  if (
    stacked.headings.includes('Surfaces and Essences') ||
    !stacked.headings.includes('About These Notes') ||
    stacked.stackEdges.length !== 1 ||
    stacked.stackEdges[0].label !== 'Open Welcome' ||
    stacked.stackEdges[0].height < 24 ||
    stacked.stackEdges[0].height > 36
  ) {
    throw new Error(`mobile stack did not render one active note: ${JSON.stringify(stacked)}`)
  }
  console.log('ok mobile stack renders one active note and one edge')

  const deepStacked = await inspect(
    '/books/complete-conversations-with-god/Welcome?stacked=threads%2FFrom+personal+choice+to+shared+worlds&stacked=threads%2FDiscernment+before+deference',
    390,
  )
  if (deepStacked.stackEdges.length !== 2) {
    throw new Error(`mobile three-page stack did not render two edges: ${JSON.stringify(deepStacked)}`)
  }
  console.log('ok mobile three-page stack renders two edges')

  const clickPage = await openPage()
  await clickPage.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 3,
    mobile: true,
  })
  await clickPage.send('Page.navigate', {
    url: routeUrl('/books/complete-conversations-with-god/Welcome?stacked=threads%2FFrom+personal+choice+to+shared+worlds'),
  })
  await new Promise((resolve) => setTimeout(resolve, 5000))
  const clickResult = await clickPage.evaluate(`(async () => {
    const link = Array.from(document.querySelectorAll('a')).find((anchor) => anchor.textContent.trim() === 'Discernment before deference')
    if (!link) return {clicked: false, reason: 'link missing', url: location.href, headings: []}
    link.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, view: window}))
    await new Promise((resolve) => setTimeout(resolve, 2500))
    return {
      clicked: true,
      url: location.href,
      headings: Array.from(document.querySelectorAll('[data-note-path] h1')).map((heading) => heading.textContent.trim())
    }
  })()`)
  clickPage.close()
  if (
    !clickResult.clicked ||
    !clickResult.url.includes('stacked=threads%2FDiscernment+before+deference') ||
    !clickResult.headings.includes('Discernment before deference') ||
    clickResult.headings.includes('From personal choice to shared worlds')
  ) {
    throw new Error(`mobile backlink did not append stack: ${JSON.stringify(clickResult)}`)
  }
  console.log('ok mobile backlink appends to stack')

  const desktopPage = await openPage()
  await desktopPage.send('Emulation.setDeviceMetricsOverride', {
    width: 1400,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await desktopPage.send('Page.navigate', {
    url: routeUrl('/books/surfaces-and-essences/Welcome?stacked=About'),
  })
  await new Promise((resolve) => setTimeout(resolve, 5000))
  const desktopMode = await desktopPage.evaluate(
    `document.querySelector('.browser') ? 'browser' : document.querySelector('.fallback') ? 'fallback' : 'unknown'`,
  )
  desktopPage.close()
  if (desktopMode !== 'browser') {
    throw new Error(`desktop route used ${desktopMode} mode`)
  }
  console.log('ok desktop keeps browser mode')

  const dictionaryPage = await openPage()
  await dictionaryPage.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 3,
    mobile: true,
  })
  await dictionaryPage.send('Page.navigate', {
    url: routeUrl('/books/surfaces-and-essences/threads/Analogy%20as%20the%20Core%20of%20Cognition'),
  })
  await new Promise((resolve) => setTimeout(resolve, 5000))
  const buttonSizes = await dictionaryPage.evaluate(`(() => {
    const dictionaryButton = Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim().startsWith('Concept Dictionary'))
    dictionaryButton?.scrollIntoView()
    dictionaryButton?.click()
    return Array.from(document.querySelectorAll('button'))
      .filter((button) => /^[A-Z]$/.test(button.textContent.trim()))
      .map((button) => {
        const rect = button.getBoundingClientRect()
        return {text: button.textContent.trim(), width: rect.width, height: rect.height}
      })
  })()`)
  dictionaryPage.close()
  const smallButton = buttonSizes.find((button) => button.width < 44 || button.height < 44)
  if (smallButton) {
    throw new Error(`concept dictionary button too small: ${JSON.stringify(smallButton)}`)
  }
  console.log('ok mobile concept dictionary touch targets')
} catch (error) {
  await fail(error instanceof Error ? error.message : String(error))
}

await cleanup()
