// Keyboard support: Escape closes the top sheet; arrow keys swipe the deck
// (right = like, left = pass, up = super like) when no sheet or overlay is open.
export function installKeys() {
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'Escape') {
      const backs = document.querySelectorAll('.sheet-back')
      if (backs.length) { backs[backs.length - 1].click(); e.preventDefault() }
      return
    }
    const map = { ArrowRight: '.abtn.like', ArrowLeft: '.abtn.pass', ArrowUp: '.abtn.star' }
    const sel = map[e.key]
    if (!sel) return
    const t = e.target
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
    if (document.querySelector('.sheet-back, .overlay, .tour')) return
    const btn = document.querySelector(sel)
    if (btn && !btn.disabled) { btn.click(); e.preventDefault() }
  })
}
