import { leaderboard } from './leaderboard.mjs';
import { overall, validAlias } from './scorecard.mjs';

const $ = (selector) => document.querySelector(selector);
const site = 'https://sobbe81.github.io/gympa/';

// Only the published game and the local Worker test server use the service.
// A copied HTML file, even when shared over Wi-Fi, remains fully private.
function serviceURL() {
  if (location.origin === new URL(site).origin) return $('meta[name="leaderboard-api"]').content;
  if (['localhost', '127.0.0.1'].includes(location.hostname)) return '/v1/results';
  return '';
}

export function setupRankings({ player, branches, levels, svg, chip, showDialog, closeDialog, dismissDialog, ding, compete }) {
  const scores = leaderboard(serviceURL());
  const labels = [...branches.map((b) => b.title), 'Totalt'];
  const modal = $('#modal');
  const retry = () => {
    if (scores.pending && scores.issue !== 'alias') scores.sync();
  };
  window.addEventListener('online', retry);
  retry();

  function dialog(title, html, back, style = 'ranking-settings') {
    showDialog(title, html, back);
    modal.className = style;
  }

  // First competition only. Existing local nicknames are never published
  // automatically, and the player can always continue without sharing.
  function chooseAlias(done, back) {
    const taken = scores.issue === 'alias';
    dialog(taken ? 'Namnet är upptaget' : 'Ditt tävlingsnamn',
      '<p>' + (taken
        ? 'Välj ett annat smeknamn. Din tävling finns kvar.'
        : 'Alla med länken kan se ditt smeknamn och dina poäng efter varje hel tävling.') + '</p>' +
      '<form id="alias-form"><label for="alias">Smeknamn på topplistorna</label>' +
      '<input id="alias" maxlength="16" spellcheck="false" autocomplete="off" placeholder="Till exempel Stjärnan" aria-describedby="alias-hint">' +
      '<p id="alias-hint" role="status">Använd ett smeknamn utan efternamn.</p>' +
      '<button class="action purple" id="share-score">' + svg('cup') +
      (done ? 'Tävla och dela poäng' : 'Spara smeknamn') + '</button></form>' +
      (done ? '<button class="plain" id="play-private">Tävla utan att dela</button>' : ''), back);
    const input = $('#alias');
    const candidate = scores.alias || player.avatar?.name;
    if (validAlias(candidate)) input.value = candidate;
    const hint = $('#alias-hint');
    const form = $('#alias-form');
    form.onsubmit = async (e) => {
      e.preventDefault();
      const alias = input.value.trim().normalize('NFC');
      if (!validAlias(alias)) {
        input.setAttribute('aria-invalid', 'true');
        hint.textContent = /^(mira|ayla|leo)$/i.test(alias)
          ? 'Välj ett annat namn än Mira, Ayla eller Leo.'
          : 'Använd bara bokstäver och högst två siffror på slutet.';
        input.focus();
        return;
      }
      const button = $('#share-score');
      button.disabled = true;
      try {
        await scores.join(alias);
      } catch (error) {
        button.disabled = false;
        hint.textContent = error.message === 'alias' ? 'Namnet är upptaget. Välj ett annat.'
          : 'Det gick inte att spara namnet. Försök igen.';
        return;
      }
      if (!form.isConnected || !modal.open) return;
      if (scores.issue === 'alias') return chooseAlias(done, back);
      closeDialog();
      if (done) done(true);
      else back();
    };
    if (done) $('#play-private').onclick = () => { closeDialog(); done(false); };
  }

  function account(back) {
    if (!scores.alias) {
      dialog('Hämta mina rekord',
        '<p>Har du redan tävlat på en annan enhet? Öppna Topplistor där och välj Mina rekord för att hitta din spelarnyckel.</p>' +
        '<form id="recover"><label for="player-key">Privat spelarnyckel</label>' +
        '<input id="player-key" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="48">' +
        '<p role="status"></p><button class="action purple">Hämta rekord</button></form>', back);
      const form = $('#recover');
      form.onsubmit = async (e) => {
        e.preventDefault();
        const button = form.querySelector('button');
        const status = form.querySelector('p');
        button.disabled = true;
        try {
          const linked = await scores.recover($('#player-key').value);
          if (!linked) status.textContent = 'Nyckeln stämmer inte. Kontrollera den och försök igen.';
          else if (form.isConnected && modal.open) back();
        } catch { status.textContent = 'Kan inte hämta rekorden just nu. Försök igen.'; }
        button.disabled = false;
      };
      return;
    }
    dialog('Mina rekord',
      '<p>Du tävlar som <strong></strong>. Dina bästa poäng syns på de öppna topplistorna.</p>' +
      '<button class="plain" id="change-alias">' + svg('pencil') + ' Byt smeknamn</button>' +
      '<details><summary>Spela på en annan enhet</summary>' +
      '<p>Håll nyckeln hemlig. Den som har den kan spela som du och ta bort dina resultat.</p>' +
      '<input aria-label="Din privata spelarnyckel" readonly id="own-key">' +
      '<p>På den andra enheten väljer du Topplistor och sedan Hämta rekord. Skapa en egen gymnast där för att tävla.</p></details>' +
      '<button id="erase">Ta bort mina delade resultat</button>' +
      '<button class="action purple" id="back-to-lists">Till topplistorna</button>', back);
    $('.ranking-settings strong').textContent = scores.alias;
    $('#own-key').value = scores.key.match(/.{4}/g).join('-');
    $('#own-key').onclick = (e) => e.target.select();
    $('#back-to-lists').onclick = dismissDialog;
    $('#change-alias').onclick = () => chooseAlias(null, back);
    $('#erase').onclick = () => {
      dialog('Ta bort resultaten?',
        '<p>Alla dina placeringar och ditt smeknamn försvinner från topplistorna. Medaljerna och rekorden på enheten finns kvar.</p>' +
        '<p role="status"></p><button class="action coral" id="confirm-erase">Ta bort från topplistorna</button>' +
        '<button class="plain" id="cancel-erase">Avbryt</button>', () => account(back));
      $('#cancel-erase').onclick = dismissDialog;
      const button = $('#confirm-erase');
      button.onclick = async () => {
        button.disabled = true;
        try {
          await scores.remove();
          if (modal.open && button.isConnected) back();
        } catch {
          button.disabled = false;
          if (button.isConnected) $('.ranking-settings [role="status"]').textContent = 'Kunde inte ta bort resultaten. Försök igen.';
        }
      };
    };
  }

  function row({ place, alias, score, mine }) {
    const item = document.createElement('li');
    if (mine) item.className = 'my-place';
    const rank = document.createElement('span');
    rank.className = 'rank-number';
    rank.textContent = String(place);
    rank.setAttribute('aria-label', 'Plats ' + place);
    if (place <= 3) rank.dataset.medal = place;
    const name = document.createElement('bdi');
    name.textContent = alias;
    const value = document.createElement('b');
    value.textContent = score.toLocaleString('sv-SE') + ' p';
    item.append(rank, name);
    if (mine) {
      const me = document.createElement('small');
      me.textContent = 'Du';
      item.append(me);
    }
    item.append(value);
    return item;
  }

  function open(level = levels.indexOf(player.competitionLevel), back = null, event = overall) {
    ding();
    const tabs = [overall, 0, 1, 2, 3].map((i) => {
      const art = i === overall ? svg('cup') : '<span aria-hidden="true" class="event-art" data-art="' + i + '"></span>';
      return chip(art + '<span>' + labels[i] + '</span>', 'data-list="' + i + '"', event === i);
    }).join('');
    dialog('Topplistor',
      '<button id="refresh-lists" aria-label="Uppdatera topplistor" title="Uppdatera">' + svg('swap') + '</button>' +
      '<div class="list-tabs" role="group" aria-label="Topplista">' + tabs + '</div>' +
      '<div class="levels" role="group" aria-label="Svårighetsgrad">' +
      levels.map((label, i) => chip(label, 'data-list-level="' + i + '"', i === level)).join('') + '</div>' +
      '<div class="list-caption"></div><div class="list-body" aria-live="polite"></div>' +
      '<div id="list-info" role="status"></div>' +
      (scores.online ? '' : '<a class="online-link" href="' + site + '" target="_blank" rel="noopener noreferrer">Öppna lagets topplistor i webbspelet ' + svg('arrow') + '</a>') +
      '<div class="primary-row">' +
      (scores.online && !back ? '<button class="plain" id="list-account">' + (scores.alias ? 'Mina rekord' : 'Hämta rekord') + '</button>' : '') +
      '<button class="action purple" id="list-play">' + (back ? 'Till resultatet' : svg('play') + 'Tävla') + '</button></div>',
      back, 'rankings');
    const body = $('.list-body');
    const info = $('#list-info');
    const refresh = $('#refresh-lists');
    const refreshView = () => open(level, back, event);
    const tabsFor = (attr) => modal.querySelectorAll('[' + attr + ']');
    const select = (attr, value) => tabsFor(attr).forEach((el) => el.setAttribute('aria-pressed', Number(el.getAttribute(attr)) === value));
    let boards, error, request = 0;
    function draw() {
      select('data-list', event);
      select('data-list-level', level);
      const max = event === overall ? '1 200' : '300';
      $('.list-caption').textContent = (scores.online
        ? event === overall ? 'En hel tävling' : 'Bästa poäng i en tävling'
        : 'Bara på den här enheten') + ' · max ' + max + ' p';
      body.replaceChildren();
      info.replaceChildren();
      if (error) {
        body.innerHTML = '<p>Topplistorna kunde inte hämtas.</p><button class="plain" id="retry-list">Försök igen</button>';
        $('#retry-list').onclick = load;
      } else if (!boards) {
        body.textContent = 'Hämtar resultat…';
        return;
      } else if (!boards[event].length) {
        body.innerHTML = '<div class="no-results">' + svg('medal') +
          '<h3>Inga resultat än</h3><p>Spela en hel tävling med en egen gymnast för att ta plats här.</p></div>';
      } else {
        const list = document.createElement('ol');
        list.setAttribute('aria-label', labels[event] + ', ' + levels[level]);
        list.tabIndex = 0;
        list.append(...boards[event].map(row));
        body.append(list);
        const me = list.querySelector('.my-place');
        if (me && me.offsetTop + me.offsetHeight > list.clientHeight) {
          const find = document.createElement('button');
          find.textContent = 'Visa min plats · ' + me.querySelector('.rank-number').textContent;
          find.onclick = () => { list.scrollTop = me.offsetTop - (list.clientHeight - me.offsetHeight) / 2; };
          info.append(find);
        }
      }
      if (scores.issue === 'alias') {
        info.innerHTML = '<button>Namnet är upptaget. Välj ett nytt smeknamn</button>';
        info.firstChild.onclick = () => chooseAlias(null, refreshView);
      } else if (scores.pending) {
        info.textContent = scores.issue === 'slow' ? 'Många försök. Uppdatera om en minut.' : 'Resultat väntar på att skickas.';
      } else if (!scores.stored) info.textContent = 'Webbläsaren kan inte spara din spelarnyckel.';
    }
    async function load() {
      const current = ++request;
      boards = null;
      error = false;
      refresh.disabled = true;
      draw();
      try {
        const result = await scores.read(level, player.avatar?.name);
        if (current !== request) return;
        boards = result;
      } catch {
        if (current !== request) return;
        error = true;
      }
      if (!modal.open || !body.isConnected) return;
      refresh.disabled = false;
      draw();
    }
    for (const tab of tabsFor('data-list')) tab.onclick = () => { event = Number(tab.dataset.list); ding(); draw(); };
    for (const tab of tabsFor('data-list-level')) tab.onclick = () => { level = Number(tab.dataset.listLevel); ding(); load(); };
    refresh.onclick = load;
    $('#list-play').onclick = back ? dismissDialog : () => { closeDialog(); compete(level); };
    if ($('#list-account')) $('#list-account').onclick = () => account(refreshView);
    load();
  }

  function start(competition, play) {
    const decide = (share) => { competition.share = share; play(); };
    if (!scores.online) return decide(false);
    if (!scores.alias || scores.issue === 'alias') return chooseAlias(decide);
    decide($('#share-results').checked);
  }

  function finish(competition, level, onReturn) {
    const button = $('#result-lists');
    const status = button.querySelector('small');
    button.onclick = () => open(level, onReturn);
    if (!competition.upload) {
      const card = { level, scores: [...competition.scores], athlete: 'custom' };
      competition.upload = scores.record(card, competition.share);
    }
    if (!competition.share) {
      status.textContent = 'Bara här';
      return;
    }
    status.textContent = 'Sparar…';
    competition.upload.then((result) => {
      if (!button.isConnected) return;
      const me = result?.boards[overall].find((r) => r.mine);
      if (scores.issue === 'alias') {
        status.textContent = 'Välj nytt namn';
        button.onclick = () => chooseAlias(null, () => open(level, onReturn));
      } else if (scores.pending) status.textContent = 'Väntar på nätet';
      else status.textContent = me ? 'Plats ' + me.place + ' totalt' : 'Se placering';
    });
  }

  return { open, start, finish, scores };
}
