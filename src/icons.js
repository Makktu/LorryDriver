import { createIcons } from 'lucide'

// Each screen owns its icon dictionary. Once converted, an SVG no longer
// needs to be replaced (or looked up) on subsequent HUD updates.
export function renderIcons(root, icons) {
  createIcons({ root, icons })
  for (const svg of root.querySelectorAll('svg[data-lucide]')) svg.removeAttribute('data-lucide')
}
