/**
 * On phones, tables are shown as cards (see "Mobile tables" in styles.css).
 * Each cell needs its column name to show beside the value, so copy the
 * header text into data-label on every cell. Runs on every table on the page,
 * including ones that appear later, so no page has to do anything.
 */
export function labelTables(root = document) {
  root.querySelectorAll('table.table').forEach((table) => {
    const headRow = table.querySelector(':scope > thead > tr');
    if (!headRow) return;
    const labels = [];
    for (const th of headRow.children) {
      const text = (th.textContent || '').replace(/\s+/g, ' ').trim();
      // "Sales30 days · all time" -> keep the main label only.
      const main = th.firstChild && th.firstChild.nodeType === 3 ? th.firstChild.textContent.trim() : text;
      const span = Number(th.colSpan) || 1;
      for (let i = 0; i < span; i += 1) labels.push(i ? '' : main);
    }
    table.querySelectorAll(':scope > tbody > tr').forEach((tr) => {
      let col = 0;
      for (const cell of tr.children) {
        const label = labels[col] ?? '';
        if (cell.getAttribute('data-label') !== label) cell.setAttribute('data-label', label);
        col += Number(cell.colSpan) || 1;
      }
    });
    if (!table.classList.contains('table--cards')) table.classList.add('table--cards');
  });
}

/**
 * Rows that swipe sideways on phones (steps, tabs, filter chips): when the
 * selected item changes, scroll it into view inside its row.
 */
const lastActive = new WeakMap();
export function revealActiveTabs(root = document) {
  root.querySelectorAll('.stepper, .tabs, .filters').forEach((row) => {
    if (row.scrollWidth <= row.clientWidth) return;
    const active = row.querySelector('.stepper__item--active, .tabs__tab--active, .chip--active');
    if (!active || lastActive.get(row) === active) return;
    lastActive.set(row, active);
    const left = active.offsetLeft - row.offsetLeft;
    const target = Math.max(0, left - (row.clientWidth - active.offsetWidth) / 2);
    row.scrollTo({ left: target, behavior: 'smooth' });
  });
}

/** Keep labels in step with the page. Returns a function that stops watching. */
export function watchTables(root = document.body) {
  let frame = 0;
  const run = () => {
    frame = 0;
    labelTables(root);
    revealActiveTabs(root);
  };
  run();
  // Setting data-label must not re-trigger this, so attributes other than
  // class (which marks the selected step or tab) are not watched.
  const observer = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(run);
  });
  observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  return () => {
    observer.disconnect();
    if (frame) cancelAnimationFrame(frame);
  };
}