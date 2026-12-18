import { useEffect, useRef } from 'react'
import { useGSAP } from '@gsap/react'
import gsap from 'gsap'

gsap.registerPlugin(useGSAP)

// Only animate mounted visual regions; dialogs live in a portal and are unaffected.
export function PageMotion({ children }) {
  const root = useRef(null)
  useGSAP(() => {
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const sections = Array.from(root.current.children).filter(el =>
        el.getBoundingClientRect().top < window.innerHeight + 80
      ).slice(0, 6)
      if (sections.length) gsap.from(sections, {
        y: 12, opacity: 0, duration: 0.34, stagger: 0.045,
        ease: 'power2.out', clearProps: 'transform,opacity',
      })
    })
    return () => mm.revert()
  }, { scope: root })
  return <div ref={root} className="workspace-content">{children}</div>
}

export function useAuthMotion(root, mode) {
  useGSAP(() => {
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      tl.from('[data-auth-form] > *', { y: 12, opacity: 0, stagger: 0.065, duration: 0.4, clearProps: 'transform,opacity' })
    })
    return () => mm.revert()
  }, { scope: root, dependencies: [mode], revertOnUpdate: true })

  useGSAP(() => {
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('[data-auth-image]', { scale: 1.07, duration: 1.25, ease: 'power3.out', clearProps: 'transform' })
      gsap.from('[data-auth-story] > *', { y: 18, opacity: 0, duration: 0.58, stagger: 0.095, ease: 'power3.out', clearProps: 'transform,opacity' })
    })
    return () => mm.revert()
  }, { scope: root })
}

export function useHeroMotion(root, enabled) {
  useEffect(() => {
    if (!enabled) return
    const preference = window.matchMedia('(min-width: 768px) and (prefers-reduced-motion: no-preference)')
    let alive = true
    let mm
    let loading = false
    const setup = async () => {
      if (!preference.matches || loading || mm) return
      loading = true
      try {
        // Defer ScrollTrigger until a dashboard/catalog banner actually needs it.
        const { ScrollTrigger } = await import('gsap/ScrollTrigger')
        if (!alive) return
        gsap.registerPlugin(ScrollTrigger)
        mm = gsap.matchMedia()
        mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
          const image = root.current
          const hero = image?.closest('[data-hero]')
          if (!hero) return
          gsap.fromTo(image, { scale: 1.015, yPercent: 0 }, {
            scale: 1.095, yPercent: 3, ease: 'none',
            scrollTrigger: { trigger: hero, start: 'top 75%', end: 'bottom top', scrub: 0.5 },
          })
        })
      } catch {
        // A failed optional motion chunk must not block the static interface.
      } finally { loading = false }
    }
    setup()
    preference.addEventListener('change', setup)
    return () => {
      alive = false
      preference.removeEventListener('change', setup)
      mm?.revert()
    }
  }, [root, enabled])
}
