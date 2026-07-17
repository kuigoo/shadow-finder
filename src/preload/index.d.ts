import type { FinderApi } from '../shared/contracts'

declare global {
  interface Window {
    finder: FinderApi
  }
}

export {}
