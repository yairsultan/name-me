// Android/browser Back inside the app. Every "layer" (open sheet, match
// overlay, family table, a tab other than the deck) pushes one history entry;
// Back closes the top layer instead of leaving the app. Closing a layer from
// the UI (tap outside, Escape, a button) pops its entry again. Layers are read
// from the DOM, so every screen is covered without per-screen wiring.
export function installBackStack() {
  const tabNow = () => document.body.dataset.tab || 'deck'
  const layerCount = () =>
    (tabNow() !== 'deck' ? 1 : 0) +
    (document.querySelector('.ftable') ? 1 : 0) +
    document.querySelectorAll('.sheet-back').length +
    (document.querySelector('.overlay') ? 1 : 0)

  function closeTop() {
    const overlay = document.querySelector('.overlay .mbtn.ghost')
    if (overlay) { overlay.click(); return }
    const backs = document.querySelectorAll('.sheet-back')
    if (backs.length) { backs[backs.length - 1].click(); return }
    const back = document.querySelector('.ftable .fhead .iconbtn')
    if (back) { back.click(); return }
    if (tabNow() !== 'deck') document.querySelector('.bnav .ni')?.click()
  }

  let pushed = 0
  let ignorePops = 0
  let queued = false
  function sync() {
    queued = false
    const n = layerCount()
    while (pushed < n) { history.pushState({ nameMeLayer: pushed + 1 }, ''); pushed++ }
    if (pushed > n) {
      const d = pushed - n
      pushed = n
      ignorePops++
      history.go(-d)
    }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(sync) } }

  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-tab'] })
  window.addEventListener('popstate', () => {
    if (ignorePops > 0) { ignorePops--; return }
    if (pushed > 0) { pushed--; closeTop(); queue() }
  })
}
