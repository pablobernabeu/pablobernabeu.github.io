// Boxes of code, and tables, that are wider than the page scroll sideways. A mouse
// or a finger can scroll them wherever they are, but a keyboard only once they
// take the focus, which Safari does not give them by itself. This script makes the
// boxes that overflow focusable, and leaves the others out of the tab order. The
// code embedded from GitHub arrives after the page, hence the observer.
(function () {
  const BOXES = 'pre, pre code, table.hljs-ln, .article-style table, .table-responsive';

  function update() {
    document.querySelectorAll(BOXES).forEach(function (box) {
      const overflows = box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1;
      const style = overflows ? getComputedStyle(box) : null;
      const scrolls = overflows && (
        (box.scrollWidth > box.clientWidth + 1 && /auto|scroll/.test(style.overflowX)) ||
        (box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(style.overflowY)));
      if (scrolls && !box.hasAttribute('tabindex')) {
        box.setAttribute('tabindex', '0');
        box.dataset.scrollable = 'true';
      } else if (!scrolls && box.dataset.scrollable) {
        box.removeAttribute('tabindex');
        delete box.dataset.scrollable;
      }
    });
  }

  let waiting;
  function later() {
    clearTimeout(waiting);
    waiting = setTimeout(update, 250);
  }

  window.addEventListener('load', update);
  window.addEventListener('resize', later);
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
})();
