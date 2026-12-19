/// <reference types="vite/client" />

import type { WardrobeApi } from '@shared/api'
import type { JSX as ReactJSX } from 'react'

declare global {
  namespace JSX {
    type Element = ReactJSX.Element
    interface IntrinsicElements extends ReactJSX.IntrinsicElements {}
  }

  interface Window {
    wardrobe: WardrobeApi
  }
}

export {}

