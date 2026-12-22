// Root folder of the site, worked out from where this script lives.
// Lets the same code build correct links from any page (also subfolders).
const SITE_ROOT = new URL("..", document.currentScript.src).href;
// Root of the pages in the current language (LANG and t() come from main.js)
const PAGE_ROOT = LANG === "sv" ? SITE_ROOT + "sv/" : SITE_ROOT;
const GITHUB_USER = "Difiv33"; // main profile, used for links
// Every account whose public repos should be shown on the site
const GITHUB_USERS = [GITHUB_USER, "alexanderoberg-dev"];
// Repos that should never show up on the site (lower case)
const HIDDEN_REPOS = ["assignment1", "assignment2webbteknik1", "assignment3webbteknik1"];
const isHidden = (name) => HIDDEN_REPOS.includes(name.toLowerCase());
// The Swedish version is for the firm, so it uses the firm's address
const EMAIL = t("Alexander@kopmanholmen.se", "kontakt@alexanderoberg.se");

// Set to true when cv/Alexander-Oberg-CV.pdf exists, to show the CV buttons
const HAS_CV = false;

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const canHover = window.matchMedia("(hover: hover)").matches;

document.addEventListener("DOMContentLoaded", () => {
  initGithubFeed();
  initLatestProjects();
  initMoreProjects();
  initCommandPalette();
  initKonami();
  initConsoleMessage();
  initCvLinks();
  initScramble();
  initMagneticButtons();
  initContactForm();
});

// GitHub (used on activity.html)
async function initGithubFeed() {
  initGithubEvents(); // these two run in parallel with the repos below
  initGithubPushes();

  const grid = document.querySelector("#github-feed");
  const statsBox = document.querySelector("#gh-stats");
  if (!grid && !statsBox) return;
  const status = document.querySelector(".gh-status");

  try {
    const repos = await getRepos();
    if (!repos.length) throw new Error("No repositories");

    // Repository cards
    if (grid) {
      const limit = Number(grid.dataset.limit) || 6;
      grid.innerHTML = repos.slice(0, limit).map(repoCard).join("");
    }
    if (status) {
      status.textContent = t(
        `Sorted by latest push · ${repos.length} public ${repos.length === 1 ? "repository" : "repositories"}`,
        `Sorterat efter senaste push · ${repos.length} publika ${repos.length === 1 ? "repo" : "repon"}`
      );
    }

    // Stats + language bar
    if (statsBox) {
      const languages = countLanguages(repos);
      setStat("repos", repos.length);
      setStat("languages", Object.keys(languages).length);
      setStat("last-push", shortTimeAgo(repos[0].pushed_at));
      renderLanguageBar(languages);
      showTotalCommits(repos);
    }
  } catch (err) {
    if (grid) grid.innerHTML = "";
    if (status) {
      status.innerHTML = `${t("Couldn't load GitHub right now.", "Det gick inte att hämta från GitHub just nu.")} <a class="read-more" href="https://github.com/${GITHUB_USER}" target="_blank" rel="noopener">${t("Visit my profile ↗", "Besök min profil ↗")}</a>`;
    }
  }
}

// All public, non-forked, non-hidden repos from every account, newest push first.
// The promise is shared, so the cards and the timeline only ask GitHub once.
// If one account can't be loaded, the repos from the others are still shown.
let reposPromise = null;
function getRepos() {
  reposPromise ??= Promise.allSettled(
    GITHUB_USERS.map((user) =>
      getJSON(`https://api.github.com/users/${user}/repos?sort=pushed&per_page=100`, `gh-repos-${user.toLowerCase()}`)
    )
  ).then((results) => {
    const loaded = results.filter((r) => r.status === "fulfilled");
    if (!loaded.length) throw results[0].reason;
    return loaded
      .flatMap((r) => r.value)
      .filter((r) => !r.fork && !isHidden(r.name))
      .sort((a, b) => new Date(b.pushed_at) - new Date(a.pushed_at));
  });
  return reposPromise;
}

// Fetch JSON, cached for 10 minutes so we don't hit GitHub's rate limit (60 calls/hour)
async function getJSON(url, key) {
  try {
    const cached = JSON.parse(sessionStorage.getItem(key));
    if (cached && Date.now() - cached.time < 10 * 60 * 1000) return cached.data;
  } catch (e) {}

  const res = await fetch(url);
  if (!res.ok) throw new Error("GitHub responded " + res.status);
  const data = await res.json();

  try {
    sessionStorage.setItem(key, JSON.stringify({ time: Date.now(), data }));
  } catch (e) {}
  return data;
}

// Start page: show the three most recently created repos.
// The card text and colour come from projects.html, so a project only has to be
// described in one place. Repos without a card there get a card built from GitHub data.
async function initLatestProjects() {
  const grid = document.querySelector("#latest-projects");
  if (!grid) return;

  try {
    const [repos, cards] = await Promise.all([getRepos(), getProjectCards()]);
    const latest = [...repos]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 3);
    if (!latest.length) return; // keep the fallback cards

    grid.innerHTML = latest
      .map((repo, i) => {
        const card = cards.get(repo.name.toLowerCase());
        const html = card ? card.outerHTML : generatedCard(repo, i);
        return html.replace('class="project-card', `class="project-card visible`);
      })
      .join("");

    // Show when each project was started
    grid.querySelectorAll(".project-thumb").forEach((thumb, i) => {
      thumb.querySelector(".badge")?.remove();
      thumb.insertAdjacentHTML("afterbegin", `<span class="badge">${t("Created", "Skapat")} ${timeAgo(latest[i].created_at)}</span>`);
    });

    if (typeof initTiltCards === "function") initTiltCards();
  } catch (err) {
    // GitHub or projects.html couldn't be loaded – the fallback cards stay
  }
}

// Projects page: add a card for every repo that doesn't have a handwritten one,
// newest first. If GitHub can't be reached the handwritten cards are still there.
async function initMoreProjects() {
  const grid = document.querySelector("#all-projects");
  if (!grid) return;

  try {
    const repos = await getRepos();
    const handwritten = mapCardsByRepo(grid);
    const missing = repos
      .filter((repo) => !handwritten.has(repo.name.toLowerCase()))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    // Respect the filter if a button was clicked while the repos were loading
    const filter = document.querySelector(".filter-btn.active")?.dataset.filter || "all";

    const added = missing.map((repo, i) => {
      const template = document.createElement("template");
      template.innerHTML = generatedCard(repo, i).trim();
      const card = template.content.firstElementChild;
      const category = repoCategory(repo);
      card.dataset.category = category;
      card.classList.add("visible");
      card.classList.toggle("hidden", filter !== "all" && category !== filter);
      grid.append(card);
      return card;
    });
    initTiltCards(added);
  } catch (err) {
    // GitHub couldn't be loaded – the handwritten cards stay
  }
}

// Filter category from the repo's main language. Other languages only show under "All".
function repoCategory(repo) {
  if (["HTML", "CSS", "SCSS", "Nunjucks"].includes(repo.language)) return "html-css";
  if (["JavaScript", "TypeScript"].includes(repo.language)) return "javascript";
  return "other";
}

// Reads the project cards on projects.html (in the page's language)
async function getProjectCards() {
  const res = await fetch(PAGE_ROOT + "projects.html");
  if (!res.ok) throw new Error("projects.html responded " + res.status);
  return mapCardsByRepo(new DOMParser().parseFromString(await res.text(), "text/html"));
}

// Maps project cards by repo name (any GitHub account, so a moved repo still finds its card)
function mapCardsByRepo(root) {
  const cards = new Map();
  root.querySelectorAll(".project-card").forEach((card) => {
    const link = [...card.querySelectorAll('a[href*="github.com/"]')]
      .map((a) => a.getAttribute("href").match(/github\.com\/[^/]+\/([^/?#]+)/))
      .find(Boolean);
    if (link) cards.set(link[1].toLowerCase(), card);
  });
  return cards;
}

function generatedCard(repo, index) {
  const title = capitalize(repo.name.replace(/[-_]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2"));
  const live = repo.homepage
    ? `<a href="${repo.homepage}" target="_blank" rel="noopener">${t("Live site ↗", "Besök sidan ↗")}</a>`
    : "";
  return `
    <article class="project-card reveal">
      <div class="project-thumb thumb-${(index % 7) + 1}">${escapeHtml(title)}</div>
      <div class="project-body">
        <h3>${escapeHtml(title)}</h3>
        <p>${repo.description ? escapeHtml(repo.description) : t("No description yet.", "Ingen beskrivning än.")}</p>
        <ul class="tags">${repo.language ? `<li>${escapeHtml(repo.language)}</li>` : ""}</ul>
        <div class="project-links">
          ${live}
          <a href="${repo.html_url}" target="_blank" rel="noopener">${t("View code on GitHub ↗", "Se koden på GitHub ↗")}</a>
        </div>
      </div>
    </article>`;
}

// Adds up the commits in every repo and counts the number up on screen
async function showTotalCommits(repos) {
  const el = document.querySelector('[data-stat="commits"]');
  if (!el) return;
  try {
    const counts = await Promise.all(repos.map(countCommits));
    countUp(el, counts.reduce((sum, n) => sum + n, 0));
  } catch (err) {
    el.textContent = "–";
  }
}

// GitHub has no "total" field, so ask for one commit per page and read
// the number of the last page from the Link header. That number is the count.
async function countCommits(repo) {
  const key = `gh-count-${repo.full_name.toLowerCase()}`;
  try {
    const cached = JSON.parse(sessionStorage.getItem(key));
    if (cached && Date.now() - cached.time < 10 * 60 * 1000) return cached.count;
  } catch (e) {}

  const res = await fetch(`https://api.github.com/repos/${repo.full_name}/commits?per_page=1`);
  if (res.status === 409) return 0; // empty repository
  if (!res.ok) throw new Error("GitHub responded " + res.status);

  const last = (res.headers.get("Link") || "").match(/[?&]page=(\d+)>; rel="last"/);
  const count = last ? Number(last[1]) : (await res.json()).length;

  try {
    sessionStorage.setItem(key, JSON.stringify({ time: Date.now(), count }));
  } catch (e) {}
  return count;
}

function countUp(el, end, duration = 1400) {
  if (reducedMotion) {
    el.textContent = end;
    return;
  }
  const start = performance.now();
  function frame(now) {
    const progress = Math.min((now - start) / duration, 1);
    el.textContent = Math.round(end * (1 - Math.pow(1 - progress, 3)));
    if (progress < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function setStat(name, value) {
  const el = document.querySelector(`[data-stat="${name}"]`);
  if (el) el.textContent = value;
}

function countLanguages(repos) {
  const counts = {};
  repos.forEach((r) => {
    if (r.language) counts[r.language] = (counts[r.language] || 0) + 1;
  });
  return counts;
}

function renderLanguageBar(languages) {
  const wrap = document.querySelector("#gh-languages");
  if (!wrap) return;
  const total = Object.values(languages).reduce((a, b) => a + b, 0);
  if (!total) return;

  const sorted = Object.entries(languages).sort((a, b) => b[1] - a[1]);
  wrap.querySelector(".lang-bar").innerHTML = sorted
    .map(([lang, n]) => `<span style="width:${(n / total) * 100}%;background:${LANG_COLORS[lang] || "var(--accent)"}" title="${escapeHtml(lang)}"></span>`)
    .join("");
  wrap.querySelector(".lang-legend").innerHTML = sorted
    .map(([lang, n]) => `<li><span class="lang-dot" style="--c:${LANG_COLORS[lang] || "var(--accent)"}">${escapeHtml(lang)}</span> ${Math.round((n / total) * 100)}%</li>`)
    .join("");
  wrap.hidden = false;
}

// Timeline of the latest commits, read straight from the most recently
// updated repos. (GitHub's events feed can lag up to 6 hours, lacks commit
// messages and forgets everything older than 30 days – this doesn't.)
async function initGithubEvents() {
  const list = document.querySelector("#gh-events");
  if (!list) return;

  try {
    const repos = (await getRepos()).slice(0, 4);

    // Ask for the commits of all four repos at the same time
    const perRepo = await Promise.all(
      repos.map((repo) =>
        getJSON(
          `https://api.github.com/repos/${repo.full_name}/commits?per_page=6`,
          `gh-commits-${repo.full_name.toLowerCase()}`
        )
          .then((commits) => commits.map((c) => ({ ...c, repoName: repo.name, repoUrl: repo.html_url })))
          .catch(() => []) // an empty repo answers with an error – just skip it
      )
    );

    const commits = perRepo
      .flat()
      .sort((a, b) => new Date(b.commit.author.date) - new Date(a.commit.author.date))
      .slice(0, 10);
    if (!commits.length) throw new Error("No commits");

    list.innerHTML = commits.map(commitItem).join("");
  } catch (err) {
    list.innerHTML = `<li class="gh-event-empty">${t("Couldn't load recent commits right now.", "Det gick inte att hämta de senaste commitsen just nu.")} <a class="read-more" href="https://github.com/${GITHUB_USER}" target="_blank" rel="noopener">${t("See them on GitHub ↗", "Se dem på GitHub ↗")}</a></li>`;
  }
}

function commitItem(c) {
  const [title, ...rest] = c.commit.message.split("\n");
  // Ignore "Key: value" trailer lines at the end of a commit message
  const hasMore = rest.some((line) => line.trim() && !/^[\w-]+: /.test(line.trim()));
  const date = c.commit.author.date;

  return `
    <li class="gh-event">
      <div class="gh-event-top">
        <a class="commit-title" href="${c.html_url}" target="_blank" rel="noopener">${escapeHtml(title)}${hasMore ? " …" : ""}</a>
        <time datetime="${date}">${timeAgo(date)}</time>
      </div>
      <div class="commit-meta">
        <code>${c.sha.slice(0, 7)}</code>
        <span>${t("in", "i")}</span>
        <a href="${c.repoUrl}" target="_blank" rel="noopener">${escapeHtml(c.repoName)}</a>
      </div>
    </li>`;
}

// Recent pushes from GitHub's public activity feeds: my own account and the
// alexanderoberg-dev organization (orgs have their own events endpoint).
// The same push can show up in both feeds, so duplicates are removed by id.
const GITHUB_EVENT_FEEDS = [
  `https://api.github.com/users/${GITHUB_USER}/events/public?per_page=100`,
  "https://api.github.com/orgs/alexanderoberg-dev/events?per_page=100",
];

async function initGithubPushes() {
  const list = document.querySelector("#gh-pushes");
  if (!list) return;

  try {
    const results = await Promise.allSettled(
      GITHUB_EVENT_FEEDS.map((url, i) => getJSON(url, `gh-events-${i}`))
    );
    const seen = new Set();
    const pushes = results
      .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
      .filter((e) => e.type === "PushEvent" && !isHidden(e.repo.name.split("/")[1]) && !seen.has(e.id) && seen.add(e.id))
      .sort((x, y) => new Date(y.created_at) - new Date(x.created_at))
      .slice(0, 8);
    if (!pushes.length) throw new Error("No pushes");

    list.innerHTML = pushes.map(pushItem).join("");
  } catch (err) {
    list.innerHTML = `<li class="gh-event-empty">${t("No public pushes in the last 30 days.", "Inga publika pushar de senaste 30 dagarna.")}</li>`;
  }
}

function pushItem(event) {
  const repo = event.repo.name.split("/")[1];
  const branch = (event.payload.ref || "").replace("refs/heads/", "");
  const count = event.payload.size || (event.payload.commits || []).length;
  const { before, head } = event.payload;
  const repoUrl = `https://github.com/${event.repo.name}`;

  const what = count
    ? `${count} ${count === 1 ? "commit" : "commits"} ${t("to", "till")}`
    : t("to", "till");
  const compare =
    before && head && !/^0+$/.test(before)
      ? `<a href="${repoUrl}/compare/${before.slice(0, 7)}...${head.slice(0, 7)}" target="_blank" rel="noopener">${t("View changes ↗", "Se ändringarna ↗")}</a>`
      : "";

  return `
    <li class="gh-event">
      <div class="gh-event-top">
        <span>${t("Pushed", "Pushade")} ${what} <a href="${repoUrl}" target="_blank" rel="noopener">${escapeHtml(repo)}</a>${branch ? ` <span class="branch">${escapeHtml(branch)}</span>` : ""}</span>
        <time datetime="${event.created_at}">${timeAgo(event.created_at)}</time>
      </div>
      ${compare || head ? `<div class="commit-meta">${head ? `<code>${head.slice(0, 7)}</code>` : ""}${compare}</div>` : ""}
    </li>`;
}

function shortTimeAgo(dateString) {
  const minutes = Math.round((Date.now() - new Date(dateString)) / 60000);
  if (minutes < 60) return t(`${Math.max(minutes, 1)}m ago`, `${Math.max(minutes, 1)} min sedan`);
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t(`${hours}h ago`, `${hours} tim sedan`);
  const days = Math.round(hours / 24);
  if (days < 30) return t(`${days}d ago`, `${days} d sedan`);
  return t(`${Math.round(days / 30)}mo ago`, `${Math.round(days / 30)} mån sedan`);
}

const LANG_COLORS = {
  JavaScript: "#f1e05a",
  HTML: "#e34c26",
  CSS: "#663399",
  TypeScript: "#3178c6",
  Python: "#3572A5",
  "C#": "#178600",
  Java: "#b07219",
  PHP: "#4F5D95",
};

function repoCard(repo) {
  const lang = repo.language
    ? `<span class="lang-dot" style="--c:${LANG_COLORS[repo.language] || "var(--accent)"}">${escapeHtml(repo.language)}</span>`
    : "";
  const stars = repo.stargazers_count ? `<span>★ ${repo.stargazers_count}</span>` : "";
  return `
    <a class="gh-card reveal visible" href="${repo.html_url}" target="_blank" rel="noopener">
      <div class="gh-top"><span>${t("Repository", "Repo")}</span><span>${t("Updated", "Uppdaterat")} ${timeAgo(repo.pushed_at)}</span></div>
      <h3>${escapeHtml(repo.name)}</h3>
      <p>${repo.description ? escapeHtml(repo.description) : t("No description yet.", "Ingen beskrivning än.")}</p>
      <div class="gh-meta">${lang}${stars}</div>
    </a>`;
}

function timeAgo(dateString) {
  const seconds = (new Date(dateString) - Date.now()) / 1000;
  const units = [
    ["year", 31536000], ["month", 2592000], ["week", 604800],
    ["day", 86400], ["hour", 3600], ["minute", 60],
  ];
  const rtf = new Intl.RelativeTimeFormat(LANG, { numeric: "auto" });
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return t("just now", "nyss");
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// Command palette (Ctrl/Cmd + K)
function initCommandPalette() {
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

  const gNav = t("Navigate", "Gå till");
  const gActions = t("Actions", "Åtgärder");
  const gLinks = t("Links", "Länkar");
  const langLink = document.querySelector(".lang-switch");

  const commands = [
    { group: gNav, label: t("Home", "Hem"), run: () => go("index.html") },
    { group: gNav, label: t("Projects", "Projekt"), run: () => go("projects.html") },
    { group: gNav, label: t("Activity", "Aktivitet"), run: () => go("activity.html") },
    { group: gNav, label: t("About me", "Om mig"), run: () => go("about.html") },
    { group: gNav, label: t("Contact", "Kontakt"), run: () => go("contact.html") },
    { group: gNav, label: t("Freelance: websites for businesses and associations", "Hemsidor för företag och föreningar"), run: () => window.location.href = SITE_ROOT + "sv/tjanster.html" },
    { group: gActions, label: t("Toggle light / dark mode", "Växla ljust / mörkt läge"), run: () => document.querySelector(".theme-toggle")?.click() },
    { group: gActions, label: t("Show this page in Swedish", "Visa sidan på engelska"), run: () => langLink?.click(), needsLangLink: true },
    { group: gActions, label: t("Copy e-mail address", "Kopiera e-postadressen"), run: copyEmail },
    { group: gActions, label: t("Download CV", "Ladda ner CV"), run: () => window.location.href = SITE_ROOT + "cv/Alexander-Oberg-CV.pdf", needsCv: true },
    { group: gActions, label: t("Back to top", "Till toppen"), run: () => window.scrollTo({ top: 0, behavior: "smooth" }) },
    { group: gLinks, label: t("GitHub profile", "GitHub-profil"), run: () => window.open(`https://github.com/${GITHUB_USER}`, "_blank") },
    { group: gLinks, label: "LinkedIn", run: () => window.open("https://www.linkedin.com/in/alexander-%C3%B6berg-678250199/", "_blank") },
    { group: t("Fun", "Kul"), label: t("Party mode", "Festläge"), run: () => startParty() },
  ].filter((c) => !c.needsLangLink || langLink);

  // Build the palette markup once
  const palette = document.createElement("div");
  palette.className = "cmdk";
  palette.hidden = true;
  palette.setAttribute("role", "dialog");
  palette.setAttribute("aria-modal", "true");
  palette.setAttribute("aria-label", t("Command palette", "Kommandomeny"));
  palette.innerHTML = `
    <div class="cmdk-backdrop"></div>
    <div class="cmdk-panel">
      <input class="cmdk-input" type="text" placeholder="${t("Type a command or search…", "Skriv ett kommando eller sök…")}" aria-label="${t("Search commands", "Sök kommandon")}" autocomplete="off">
      <ul class="cmdk-list" role="listbox"></ul>
      <div class="cmdk-footer"><span><kbd>↑</kbd> <kbd>↓</kbd> ${t("navigate", "bläddra")}</span><span><kbd>↵</kbd> ${t("select", "välj")}</span><span><kbd>esc</kbd> ${t("close", "stäng")}</span></div>
    </div>`;
  document.body.appendChild(palette);

  const input = palette.querySelector(".cmdk-input");
  const list = palette.querySelector(".cmdk-list");
  let visible = [];
  let selected = 0;
  let lastFocus = null;

  // Small trigger button in the menu bar
  const actions = document.querySelector(".nav-actions");
  if (actions) {
    const trigger = document.createElement("button");
    trigger.className = "cmdk-trigger";
    trigger.setAttribute("aria-label", t("Open command palette", "Öppna kommandomenyn"));
    trigger.innerHTML = `<kbd>${isMac ? "⌘" : "Ctrl"}</kbd><kbd>K</kbd>`;
    trigger.addEventListener("click", open);
    actions.prepend(trigger);
  }

  function render() {
    const query = input.value.trim().toLowerCase();
    const cvAvailable = document.documentElement.dataset.cv === "yes";
    visible = commands.filter(
      (c) => (!c.needsCv || cvAvailable) && c.label.toLowerCase().includes(query)
    );
    selected = Math.min(selected, Math.max(visible.length - 1, 0));

    if (!visible.length) {
      list.innerHTML = `<li class="cmdk-empty">${t("No results for", "Inga träffar för")} "${escapeHtml(input.value)}"</li>`;
      return;
    }

    let html = "";
    let group = "";
    visible.forEach((c, i) => {
      if (c.group !== group) {
        group = c.group;
        html += `<li class="cmdk-group" role="presentation">${group}</li>`;
      }
      html += `<li class="cmdk-item${i === selected ? " selected" : ""}" role="option" data-index="${i}" aria-selected="${i === selected}">${c.label}</li>`;
    });
    list.innerHTML = html;
    list.querySelector(".selected")?.scrollIntoView({ block: "nearest" });
  }

  function open() {
    lastFocus = document.activeElement;
    palette.hidden = false;
    input.value = "";
    selected = 0;
    render();
    input.focus();
  }

  function close() {
    palette.hidden = true;
    lastFocus?.focus?.();
  }

  function runSelected(index = selected) {
    const command = visible[index];
    if (!command) return;
    close();
    command.run();
  }

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      palette.hidden ? open() : close();
    }
  });

  input.addEventListener("input", () => {
    selected = 0;
    render();
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      selected = (selected + 1) % visible.length;
      render();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      selected = (selected - 1 + visible.length) % visible.length;
      render();
    } else if (e.key === "Enter") {
      e.preventDefault();
      runSelected();
    } else if (e.key === "Escape") {
      close();
    }
  });

  list.addEventListener("click", (e) => {
    const item = e.target.closest(".cmdk-item");
    if (item) runSelected(Number(item.dataset.index));
  });

  list.addEventListener("mousemove", (e) => {
    const item = e.target.closest(".cmdk-item");
    if (item && Number(item.dataset.index) !== selected) {
      selected = Number(item.dataset.index);
      render();
    }
  });

  palette.querySelector(".cmdk-backdrop").addEventListener("click", close);
}

// Opens a page in the current language
function go(path) {
  window.location.href = PAGE_ROOT + path;
}

async function copyEmail() {
  try {
    await navigator.clipboard.writeText(EMAIL);
    showToast(t("E-mail address copied", "E-postadressen är kopierad"));
  } catch (e) {
    window.location.href = "mailto:" + EMAIL;
  }
}

// Konami code + console greeting
function initKonami() {
  const code = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let position = 0;

  document.addEventListener("keydown", (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    position = key === code[position] ? position + 1 : key === code[0] ? 1 : 0;
    if (position === code.length) {
      position = 0;
      startParty();
      showToast(t("Konami code unlocked", "Konamikoden upplåst"));
    }
  });
}

function startParty() {
  document.body.classList.add("party");
  clearTimeout(startParty.timer);
  startParty.timer = setTimeout(() => document.body.classList.remove("party"), 8000);
  if (!reducedMotion) confetti();
}

function confetti() {
  const canvas = document.createElement("canvas");
  canvas.className = "confetti-canvas";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ["#7c9cff", "#5ce1c6", "#ffc371", "#ff5f6d", "#c77dff"];
  const pieces = Array.from({ length: 160 }, () => ({
    x: canvas.width / 2 + (Math.random() - 0.5) * 200,
    y: canvas.height * 0.35,
    vx: (Math.random() - 0.5) * 16,
    vy: Math.random() * -14 - 4,
    size: Math.random() * 7 + 4,
    rotation: Math.random() * 360,
    spin: (Math.random() - 0.5) * 12,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  const start = performance.now();
  function frame(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach((p) => {
      p.vy += 0.35; // gravity
      p.vx *= 0.99; // air resistance
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.spin;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    });
    if (now - start < 4000) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}

function initConsoleMessage() {
  console.log(
    "%cHi there, fellow developer.",
    "font-size:20px;font-weight:bold;color:#7c9cff"
  );
  console.log(
    `%cThe code for this site is on GitHub: https://github.com/${GITHUB_USER}\nLooking for an intern? E-mail me at ${EMAIL}\n\nTip: press Ctrl + K, or try the Konami code (↑↑↓↓←→←→BA).`,
    "font-size:13px;color:#9aa3b5;line-height:1.6"
  );
}

// Show CV buttons only when HAS_CV is true
// The buttons are hidden in CSS until HAS_CV (top of this file) is true
function initCvLinks() {
  if (HAS_CV) document.documentElement.dataset.cv = "yes";
}

// Headings "decode" when they scroll into view
function initScramble() {
  if (reducedMotion) return;
  const headings = document.querySelectorAll(".section-heading h2, .page-header h1, .cta h2, .error-code");
  if (!headings.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        scramble(entry.target);
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.6 }
  );
  headings.forEach((h) => observer.observe(h));
}

function scramble(element, duration = 900) {
  const chars = "!<>-_\\/[]{}—=+*^?#01";
  // Work on text nodes only, so <span class="gradient-text"> etc. stay intact
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push({ node: walker.currentNode, text: walker.currentNode.textContent });

  const start = performance.now();
  function frame(now) {
    const progress = Math.min((now - start) / duration, 1);
    nodes.forEach(({ node, text }) => {
      const revealed = Math.floor(text.length * progress);
      node.textContent = [...text]
        .map((ch, i) => (i < revealed || ch === " " ? ch : chars[Math.floor(Math.random() * chars.length)]))
        .join("");
    });
    if (progress < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Buttons are pulled slightly towards the cursor
function initMagneticButtons() {
  if (reducedMotion || !canHover) return;

  document.querySelectorAll(".btn").forEach((btn) => {
    btn.classList.add("magnetic");
    btn.addEventListener("mousemove", (e) => {
      const rect = btn.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;
      btn.style.transform = `translate(${x * 0.25}px, ${y * 0.35}px)`;
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.transform = "";
    });
  });
}

// Contact form (Formspree, sent with fetch)
function initContactForm() {
  const form = document.querySelector(".contact-form");
  if (!form) return;
  const status = form.querySelector(".form-status");
  const button = form.querySelector("button[type=submit]");
  const fields = form.querySelectorAll("input[name]:not([type=hidden]):not([type=radio]):not(.hp), textarea[name]");
  const subject = form.querySelector('input[name="_subject"]');

  // "What is it about?" – each choice has its own Formspree form (data-action)
  // and subject line, so job messages and website enquiries end up in different inboxes
  function syncTopic() {
    const topic = form.querySelector('input[name="topic"]:checked');
    if (!topic) return;
    form.action = topic.dataset.action;
    if (subject && topic.dataset.subject) subject.value = topic.dataset.subject;
  }
  form.querySelectorAll('input[name="topic"]').forEach((radio) => radio.addEventListener("change", syncTopic));
  syncTopic();

  // Clear a field's error as soon as the visitor fixes it
  fields.forEach((field) =>
    field.addEventListener("input", () => field.removeAttribute("aria-invalid"))
  );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    // 1. Check the fields in the browser first
    const invalid = [...fields].filter((field) => !field.checkValidity());
    fields.forEach((field) => field.toggleAttribute("aria-invalid", invalid.includes(field)));
    if (invalid.length) {
      setStatus("error", invalid.length === 1 && invalid[0].type === "email" && invalid[0].value
        ? t("Please enter a valid e-mail address.", "Skriv en giltig e-postadress.")
        : t("Please fill in all fields.", "Fyll i alla fält."));
      invalid[0].focus();
      return;
    }

    // 2. Send to Formspree
    button.disabled = true;
    button.dataset.label ??= button.textContent;
    button.textContent = t("Sending…", "Skickar…");
    setStatus("", "");

    // Formspree uses the visitor's address as Reply-To, so pressing Reply in the
    // inbox answers them directly. The name goes into the subject line.
    const data = new FormData(form);
    const email = data.get("email");
    const name = (data.get("name") || "").trim();
    if (email) data.set("_replyto", email);
    if (name) data.set("_subject", `${data.get("_subject")} (${name})`);

    try {
      const res = await fetch(form.action, {
        method: "POST",
        body: data,
        headers: { Accept: "application/json" },
      });

      if (res.ok) {
        // Clear the fields but keep the chosen topic
        const topic = form.querySelector('input[name="topic"]:checked');
        form.reset();
        if (topic) topic.checked = true;
        syncTopic();
        setStatus("success", t(
          "Thanks, your message has been sent. I'll get back to you as soon as I can.",
          "Tack, ditt meddelande är skickat. Jag hör av mig så snart jag kan."
        ));
        if (!reducedMotion) confetti();
        return;
      }

      // Formspree explains what went wrong, e.g. { errors: [{ field: "email", message: "..." }] }
      const result = await res.json().catch(() => ({}));
      const errors = result.errors || [];
      errors.forEach((err) => form.querySelector(`[name="${err.field}"]`)?.setAttribute("aria-invalid", ""));
      const message = errors.map((err) => (err.field ? `${capitalize(err.field)} ${err.message}` : err.message)).join(" ");
      setStatus("error", message || t(
        `Something went wrong. Please e-mail me directly at ${EMAIL}.`,
        `Något gick fel. Mejla mig gärna direkt på ${EMAIL}.`
      ));
    } catch (err) {
      // Network problem (offline, blocked etc.)
      setStatus("error", t(
        `Couldn't send the message. Please e-mail me directly at ${EMAIL}.`,
        `Meddelandet gick inte att skicka. Mejla mig gärna direkt på ${EMAIL}.`
      ));
    } finally {
      button.disabled = false;
      button.textContent = button.dataset.label;
    }
  });

  function setStatus(type, text) {
    status.className = "form-status" + (type ? " " + type : "");
    status.textContent = text;
  }
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
