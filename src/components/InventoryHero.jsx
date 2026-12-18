import { useRef, useState } from 'react'
import { useHeroMotion } from './Motion.jsx'

const original = '/inventory-hero.png'
const responsive = "/_vercel/image?url=%2Finventory-hero.png&w=480&q=70 480w, /_vercel/image?url=%2Finventory-hero.png&w=640&q=70 640w, /_vercel/image?url=%2Finventory-hero.png&w=960&q=70 960w, /_vercel/image?url=%2Finventory-hero.png&w=1440&q=70 1440w"

export default function InventoryHero({ className, sizes = '(min-width: 1024px) 54vw, 100vw', priority = false }) {
  const [failed, setFailed] = useState(false)
  const imageRef = useRef(null)
  useHeroMotion(imageRef, !priority)
  const optimized = __VERCEL_IMAGE_OPTIMIZATION__ && !failed
  return <img ref={imageRef} src={optimized ? '/_vercel/image?url=%2Finventory-hero.png&w=960&q=70' : original}
    srcSet={optimized ? responsive : undefined} sizes={optimized ? sizes : undefined}
    alt="" aria-hidden="true" className={className} width={1568} height={672}
    fetchpriority={priority ? 'high' : 'auto'} decoding="async" onError={() => setFailed(true)} />
}

