import type { AEStudioAPI } from '../shared/ipc'

declare global {
  interface Window {
    aeStudio: AEStudioAPI
  }
}

export {}
