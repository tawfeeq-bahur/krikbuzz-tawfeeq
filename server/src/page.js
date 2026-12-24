// The HTML page with a title and description for the link being shared, so WhatsApp and
// other apps preview the match instead of a bare address.
import fs from 'node:fs/promises';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function createPage({ file, matches, store, cfg }) {
  async function about(pathname) {
    const [a, id, cycle] = pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return ''; } });
    if (a === 'matches' && id) {
      const m = matches.list().find((x) => x.id === id);
      if (!m) return null;
      const bat = m.teams.find((t) => t.code === m.score.battingTeam);
      return { title: `${m.teams[0].name} v ${m.teams[1].name}`, text: `${bat.short} ${m.score.runs}/${m.score.wickets} after ${m.score.overs} overs${m.score.target ? `, chasing ${m.score.target}` : ''}. Simulated ${m.title} match, ball by ball.` };
    }
    if (a === 'results' && id && /^\d{1,9}$/.test(cycle || '')) {
      const r = await matches.finished(id, Number(cycle));
      return r && { title: `${r.teams[0].name} v ${r.teams[1].name}`, text: `${r.result}. Scorecard and highlights from a simulated ${r.league} match.` };
    }
    if (a === 'leagues' && id) {
      const l = await store.league(id.toUpperCase());
      return l && { title: `Join ${l.name} on Krikbuzz`, text: `${l.owner_name} invited you to a cricket prediction league. Call the runs in each over and see who tops the table.` };
    }
    return null;
  }

  return async (pathname) => {
    const x = await about(pathname).catch(() => null);
    const title = x ? x.title : 'Krikbuzz Live';
    const text = x ? x.text : 'Ball-by-ball cricket scores, predictions and fan chat.';
    const tags = [
      ['og:site_name', 'Krikbuzz Live'], ['og:type', 'website'], ['og:title', title], ['og:description', text],
      ...(cfg.publicUrl ? [['og:url', cfg.publicUrl + pathname], ['og:image', `${cfg.publicUrl}/icons/icon-192.png`]] : []),
    ].map(([k, v]) => `<meta property="${k}" content="${esc(v)}" />`).join('');
    const html = await fs.readFile(file, 'utf8');
    return html.replace('</head>', () => `${tags}</head>`);
  };
}
