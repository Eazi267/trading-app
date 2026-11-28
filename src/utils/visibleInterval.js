// setInterval that sleeps while the tab is hidden and refreshes once when
// the person comes back. Returns a cleanup function (use it in useEffect).
export function visibleInterval(fn, ms) {
  const tick = () => { if (!document.hidden) fn() }
  const id = setInterval(tick, ms)
  const onVisible = () => { if (!document.hidden) fn() }
  document.addEventListener('visibilitychange', onVisible)
  return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVisible) }
}
