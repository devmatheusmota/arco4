// open_url: the system browser from main, where Electron asks the compositor for an activation
// token, so on Wayland the browser comes to the front (xdg-open from a pane opens it behind).
import { shell } from 'electron'

export async function openUrlInSystemBrowser(
  value: string
): Promise<Record<string, unknown> | string> {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return `"${value}" is not a URL`
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return `only http and https addresses open (got ${url.protocol})`
  }
  try {
    await shell.openExternal(url.href, { activate: true })
  } catch (error) {
    return `the browser did not open: ${error instanceof Error ? error.message : String(error)}`
  }
  return { opened: url.href }
}
