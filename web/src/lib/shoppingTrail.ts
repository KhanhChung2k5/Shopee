import { useEffect } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'

/**
 * "Tiếp tục mua sắm" takes the shopper back to the product list they last left (home, a category page with its
 * filters and page number, or a search) and scrolls to the product they opened there, at the same place on screen.
 * A product detail page is not a list, so it never replaces the remembered list.
 */
const KEY = 'ctm:last-shopping'
const LIST_PATH = /^\/($|danh-muc\/|tim-kiem)/
const PRODUCT_HREF = /\/san-pham\/([^/?#]+)/

interface Trail {
  url: string
  scrollY: number
  /** Product the shopper last clicked on this list, and where its card sat in the viewport at that moment. */
  productId?: string
  productTop?: number
  productViewportTop?: number
  /** id of the page section (flash sale, suggestions…) the product was clicked in, to tell apart repeated cards. */
  productSection?: string
}

export interface RestoreState {
  restoreScrollY?: number
  restoreProductId?: string
  restoreProductTop?: number
  restoreProductViewportTop?: number
  restoreProductSection?: string
}

export function readTrail(): Trail | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed.url === 'string' ? parsed : null
  } catch {
    return null
  }
}

function writeTrail(trail: Trail) {
  try { sessionStorage.setItem(KEY, JSON.stringify(trail)) } catch { /* storage blocked */ }
}

/** The product a click landed on: a card marked with data-product-anchor, or any link to a product page. */
function productFromClick(target: EventTarget | null): { id: string; element: HTMLElement } | null {
  if (!(target instanceof Element)) return null
  const card = target.closest<HTMLElement>('[data-product-anchor]')
  if (card?.dataset.productAnchor) return { id: card.dataset.productAnchor, element: card }
  const link = target.closest<HTMLAnchorElement>('a[href]')
  const match = link?.getAttribute('href')?.match(PRODUCT_HREF)
  return link && match ? { id: decodeURIComponent(match[1]), element: link } : null
}

/** Mounted once in the customer shell: remembers the list page, its scroll position and the product clicked on it. */
export function useShoppingTrail() {
  const { pathname, search } = useLocation()

  useEffect(() => {
    if (!LIST_PATH.test(pathname)) return
    const url = pathname + search
    // Keep the clicked product only while we are still on the list it was clicked on.
    const previous = readTrail()
    let trail: Trail = previous?.url === url ? { ...previous } : { url, scrollY: window.scrollY }

    let frame = 0
    const onScroll = () => {
      trail.scrollY = window.scrollY
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => writeTrail(trail))
    }
    const onClick = (event: MouseEvent) => {
      const hit = productFromClick(event.target)
      if (!hit) return
      const rect = hit.element.getBoundingClientRect()
      trail = {
        url,
        scrollY: window.scrollY,
        productId: hit.id,
        productTop: rect.top + window.scrollY,
        productViewportTop: rect.top,
        productSection: hit.element.closest('section[id]')?.id || undefined,
      }
      writeTrail(trail)
    }

    if (previous?.url !== url) writeTrail(trail)
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('click', onClick, true)
      cancelAnimationFrame(frame)
      writeTrail(trail)
    }
  }, [pathname, search])
}

/** Every element on the page that stands for this product: its card if it has one, otherwise a link to it. */
function productElements(productId: string): HTMLElement[] {
  const cards = [...document.querySelectorAll<HTMLElement>('[data-product-anchor]')]
    .filter((element) => element.dataset.productAnchor === productId)
  const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href]')]
    .filter((link) => !link.closest('[data-product-anchor]'))
    .filter((link) => decodeURIComponent(link.getAttribute('href')?.match(PRODUCT_HREF)?.[1] ?? '') === productId)
  return [...cards, ...links]
}

function highlight(element: HTMLElement) {
  element.animate?.(
    [
      { boxShadow: '0 0 0 3px var(--color-primary, #1f6477)', offset: 0 },
      { boxShadow: '0 0 0 3px var(--color-primary, #1f6477)', offset: 0.6 },
      { boxShadow: '0 0 0 3px transparent' },
    ],
    { duration: 1800, easing: 'ease-out' },
  )
}

/**
 * Sections above the product (banner, flash sale…) may finish loading after we scrolled and push it down. Keep the
 * product at the same spot on screen for a couple of seconds, and stop as soon as the shopper scrolls themselves.
 */
let stopPinning: (() => void) | null = null

function pinWhileLayoutSettles(element: HTMLElement, viewportTop: number) {
  stopPinning?.()
  let ticks = 0
  const stop = () => {
    window.clearInterval(timer)
    for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown'] as const) window.removeEventListener(type, stop)
    if (stopPinning === stop) stopPinning = null
  }
  const timer = window.setInterval(() => {
    if (!element.isConnected || ++ticks > 25) { stop(); return }
    const drift = element.getBoundingClientRect().top - viewportTop
    if (Math.abs(drift) > 1) window.scrollBy({ top: drift })
  }, 100)
  for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown'] as const) {
    window.addEventListener(type, stop, { passive: true })
  }
  stopPinning = stop
}

/**
 * Mounted once in the customer shell: a navigation that carries a restore state scrolls back to the product the
 * shopper opened (same spot on screen, highlighted for a moment), or to the old scroll position if that product is no
 * longer on the page. Lists load after the route renders, so keep trying for a few seconds.
 */
export function useRestoreScroll() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const state = (location.state as RestoreState | null) ?? {}
  const { restoreScrollY, restoreProductId, restoreProductTop, restoreProductViewportTop, restoreProductSection } = state

  useEffect(() => {
    // Going back/forward in history restores where this entry was last scrolled to (useScrollMemory) instead.
    if (navigationType === 'POP') return
    if (typeof restoreScrollY !== 'number' && !restoreProductId) return
    let tries = 0
    const timer = window.setInterval(() => {
      tries += 1
      if (restoreProductId) {
        // Cards for the same product can sit in several sections and load at different times: when we know which
        // section it was clicked in, wait for that one instead of jumping to whichever copy appears first.
        const section = restoreProductSection ? document.getElementById(restoreProductSection) : null
        const all = productElements(restoreProductId)
        const candidates = restoreProductSection ? all.filter((element) => section?.contains(element)) : all
        if (candidates.length > 0) {
          // The same product can sit in several sections (flash sale, suggestions…): take the one it was clicked in.
          const pageTop = (element: HTMLElement) => element.getBoundingClientRect().top + window.scrollY
          const element = candidates.reduce((best, current) =>
            Math.abs(pageTop(current) - (restoreProductTop ?? 0)) < Math.abs(pageTop(best) - (restoreProductTop ?? 0)) ? current : best)
          // Exactly the same spot on screen as when it was clicked.
          const viewportTop = restoreProductViewportTop ?? window.innerHeight / 3
          window.clearInterval(timer)
          window.scrollTo({ top: Math.max(0, pageTop(element) - viewportTop) })
          highlight(element)
          pinWhileLayoutSettles(element, viewportTop)
          return
        }
      }
      const target = restoreScrollY ?? 0
      const reachable = document.documentElement.scrollHeight - window.innerHeight >= target
      // Give the product a few seconds to appear before falling back to the plain scroll position.
      if (tries > 50 || (!restoreProductId && reachable)) {
        window.clearInterval(timer)
        window.scrollTo({ top: target })
      }
    }, 100)
    return () => window.clearInterval(timer)
  }, [location.key, navigationType, restoreScrollY, restoreProductId, restoreProductTop, restoreProductViewportTop, restoreProductSection])
}

/** Returns a handler that goes back to the last product list and product (or home if there is none). */
export function useContinueShopping() {
  const navigate = useNavigate()
  return () => {
    const trail = readTrail()
    if (!trail) { navigate('/'); return }
    const state: RestoreState = {
      restoreScrollY: trail.scrollY,
      restoreProductId: trail.productId,
      restoreProductTop: trail.productTop,
      restoreProductViewportTop: trail.productViewportTop,
      restoreProductSection: trail.productSection,
    }
    navigate(trail.url, { state })
  }
}

/* ---------------------------------------------------------------------------------------------------------------
 * Scroll memory for every customer page. A navigation forward opens the new page at the top; going back (the
 * browser's back button or a "Quay lại" button) returns to the exact scroll position the page had when it was left,
 * whether that was the home page, a category, a search or the cart.
 * ------------------------------------------------------------------------------------------------------------- */
const SCROLL_PREFIX = 'ctm:scroll:'
let currentUrl: string | null = null
let previousUrl: string | null = null
let seenKey: string | null = null

function readScroll(key: string): number | null {
  try {
    const raw = sessionStorage.getItem(SCROLL_PREFIX + key)
    const value = raw === null ? NaN : Number(raw)
    return Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

function writeScroll(key: string, y: number) {
  try { sessionStorage.setItem(SCROLL_PREFIX + key, String(Math.round(y))) } catch { /* storage blocked */ }
}

/** Mounted once in the customer shell. */
export function useScrollMemory() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const state = (location.state as RestoreState | null) ?? {}
  const hasRestoreState = typeof state.restoreScrollY === 'number' || !!state.restoreProductId

  // Remember where this history entry is scrolled to. The last value comes from scroll events (not read at cleanup
  // time, when the next page may already have clamped the scroll position).
  useEffect(() => {
    const key = location.key
    let last = window.scrollY
    let frame = 0
    const onScroll = () => {
      last = window.scrollY
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => writeScroll(key, last))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
      writeScroll(key, last)
    }
  }, [location.key])

  // Forward navigation to another page starts at the top; back/forward restores the remembered position.
  useEffect(() => {
    const url = location.pathname + location.search
    const pathChanged = currentUrl === null || currentUrl.split('?')[0] !== location.pathname
    if (seenKey !== location.key) {
      previousUrl = currentUrl
      currentUrl = url
      seenKey = location.key
    }
    if (navigationType !== 'POP' && hasRestoreState) return
    if (location.hash) return

    if (navigationType === 'POP') {
      const target = readScroll(location.key)
      if (target === null) return
      let tries = 0
      let settled = 0
      const stop = () => {
        window.clearInterval(timer)
        for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown'] as const) window.removeEventListener(type, stop)
      }
      const timer = window.setInterval(() => {
        tries += 1
        const reachable = document.documentElement.scrollHeight - window.innerHeight >= target - 1
        if (reachable) {
          if (Math.abs(window.scrollY - target) > 2) window.scrollTo({ top: target })
          // Images and sections above may still be loading: keep the position for a moment, then let go.
          if (++settled > 12) stop()
        } else if (tries > 50) {
          window.scrollTo({ top: target })
          stop()
        }
      }, 100)
      for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown'] as const) window.addEventListener(type, stop, { passive: true })
      return stop
    }
    // A new page (not just new filters/page number on the same list) opens at the top.
    if (pathChanged) window.scrollTo({ top: 0 })
  }, [location.key, location.pathname, location.search, location.hash, navigationType, hasRestoreState])
}

/**
 * "Quay lại": returns to the page the buyer came from at the scroll position they left it. If they came from a
 * product list, that is the list-and-product restore of "Tiếp tục mua sắm" (it survives lists that load late);
 * otherwise it is a plain history step back. With no history inside the shop (opened from a link) it goes home.
 */
export function useGoBack() {
  const navigate = useNavigate()
  const continueShopping = useContinueShopping()
  return () => {
    const trail = readTrail()
    if (trail && previousUrl === trail.url) { continueShopping(); return }
    const index = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (index > 0) { navigate(-1); return }
    continueShopping()
  }
}
