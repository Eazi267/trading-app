// Very large amounts (a 12-digit balance, say) can be wider than the box they sit in.
// Rather than let them push the whole page sideways, shrink just that number's font
// until it fits (never below 10px). Numbers that already fit are not touched, so
// normal screens look exactly as designed. Runs again when the page content or the
// window size changes.
const FIT_SELECTOR = [
  '.ph-bal-num', '.tm-kpis b', '.ph-card-big', '.ad-ph-big', '.ph-bal-split b', '.ad-kpi-value', '.dz-num', '.cl-bal', '.rf-item > .mono',
  '.tm-card b', '.tm-price', '.tm-stat b', '.stat-value', '.pg-balance .mono', '.st-num', '.dz-stats strong', '.dz-bignum', '.ph-card-big', '.pa-big', '.pa-periods b', '.ph-bal-split b', '.pa-rows dd', '.pa-alloc-top b', '.pg-split-legend strong', '.pg-hist-stats strong', '.pg-bal-line b', '.entity-card .mono'
].join(',')

function fit(el) {
  el.style.fontSize = ''
  let size = parseFloat(getComputedStyle(el).fontSize)
  let guard = 0
  while (el.scrollWidth > el.clientWidth + 1 && size > 10 && guard < 30) {
    size -= 1
    el.style.fontSize = size + 'px'
    guard += 1
  }
}

export function fitAllNumbers(root = document) {
  root.querySelectorAll(FIT_SELECTOR).forEach(fit)
}

// Call once from the page layout. Returns a cleanup function.
export function startFittingNumbers(container) {
  let queued = false
  const run = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => { queued = false; fitAllNumbers() })
  }
  run()
  const observer = new MutationObserver(run) // only childList/text: style changes made by fit() do not retrigger it
  if (container) observer.observe(container, { childList: true, subtree: true, characterData: true })
  window.addEventListener('resize', run)
  return () => { observer.disconnect(); window.removeEventListener('resize', run) }
}
