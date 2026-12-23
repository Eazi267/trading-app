// Stage 61: phones and :hover.
// iPhones (Safari) treat the first tap on something with a :hover style as "hover", not "click", so buttons feel slow or need a
// second tap. This tiny PostCSS plugin (PostCSS already ships inside Vite, nothing new to install) wraps every :hover rule in
// `@media (hover: hover)`, which is only true for a real mouse or trackpad. On touch screens the hover styles simply never apply.
// Your CSS files stay exactly as they are: write :hover the normal way and it is handled when the site is built.
const hasHover = (selector) => /:hover/.test(selector.replace(/:not\([^)]*\)/g, '')) // a ":not(:hover)" is left alone

function insideHoverMedia(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === 'atrule' && p.name === 'media' && /hover\s*:\s*hover/.test(p.params)) return true
  }
  return false
}

const hoverGuard = () => ({
  postcssPlugin: 'pulse-hover-guard',
  Rule(rule, { AtRule }) {
    if (insideHoverMedia(rule)) return
    if (rule.parent && rule.parent.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return
    const hoverSelectors = rule.selectors.filter(hasHover)
    if (hoverSelectors.length === 0) return
    const otherSelectors = rule.selectors.filter((s) => !hasHover(s))
    const media = new AtRule({ name: 'media', params: '(hover: hover)' })
    media.append(rule.clone({ selectors: hoverSelectors }))
    if (otherSelectors.length > 0) {
      rule.selectors = otherSelectors // e.g. ".a:hover, .a:focus-visible": focus stays for everyone
      rule.after(media)
    } else {
      rule.replaceWith(media)
    }
  }
})
hoverGuard.postcss = true

export default { plugins: [hoverGuard()] }
