export function modKeyLabel(platform: string): string {
  return platform === 'darwin' ? '⌘' : 'Ctrl+'
}

export function shortcut(platform: string, key: string): string {
  return platform === 'darwin' ? `⌘${key}` : `Ctrl+${key}`
}
