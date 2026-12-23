/** The sections of a page and their tabs: a tab scrolls to its section and lights while that section is on screen; the page stays one page. */
export function createSections(tabs, body) {
  let list = [], held = 0;
  const light = (i) => [...tabs.children].forEach((b, n) => { const on = n === i; if (on !== (b.getAttribute('aria-selected') === 'true')) { b.setAttribute('aria-selected', String(on)); if (on) tabs.scrollTo({ left: b.offsetLeft - 60, behavior: 'smooth' }); } });
  const at = () => { const end = body.scrollTop + body.clientHeight >= body.scrollHeight - 4; return end ? list.length - 1 : Math.max(0, list.findLastIndex((s) => s.offsetTop <= body.scrollTop + 40)); };
  body.addEventListener('scroll', () => { if (performance.now() > held) light(at()); }, { passive: true });
  return {
    /** Draws `sections` ([{ name, el }]) and keeps the place the page was scrolled to. */
    draw(sections) {
      const top = body.scrollTop, names = sections.map((s) => s.name).join();
      list = sections.map(({ name, nodes }) => { const s = document.createElement('section'); s.className = 'sec'; s.append(Object.assign(document.createElement('h3'), { textContent: name }), ...nodes); return s; });
      body.replaceChildren(...list);
      if (tabs.dataset.names !== names) {
        tabs.dataset.names = names;
        tabs.replaceChildren(...sections.map(({ name }, i) => {
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = name; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', 'false');
          b.addEventListener('click', () => { held = performance.now() + 500; light(i); body.scrollTo({ top: list[i].offsetTop, behavior: 'smooth' }); });
          return b;
        }));
      }
      body.scrollTop = top; light(at());
    },
  };
}
