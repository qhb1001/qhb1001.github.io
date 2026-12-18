"use strict";

const book = window.PARALLEL_BOOK;
const byId = (id) => document.getElementById(id);
const panel = byId("translation");
const previous = byId("prev");
const next = byId("next");
const chapterSelect = byId("chapter-select");
const chapterTitle = byId("chapter-title");
const passage = byId("passage");
const wereadComments = document.getElementById("weread-comments");
const wereadData = window.WEREAD_COMMENTS;
const extras = [...(book?.extras || [])];
if (wereadData?.all?.length) {
  extras.push({ id: "weread-discussion", title: "WeRead comments", part: "Discussion", language: "zh-Hans" });
}
const entries = [...(book?.chapters || []), ...extras];
const entriesById = new Map(entries.map(entry => [entry.id, entry]));
const commentaryByEntry = new Map();
for (const entry of entries) {
  const match = /^commentary-(.+)$/.exec(entry.id);
  if (!match) continue;
  const parentId = /^\d+$/.test(match[1]) ? "chapter-" + match[1] : match[1];
  if (entriesById.has(parentId)) commentaryByEntry.set(parentId, entry);
}
let outlineListCount = 0;
let current;
let sentences = [];
let active = -1;

const translationCredit = book?.translationCredit || "";
const hasChinese = Boolean(book?.chapters.some(chapter => chapter.chineseText?.length &&
  chapter.editionTextLanguage !== "en"));

function select(index, fromControls = false) {
  const wasActive = sentences[active]?.node;
  wasActive?.setAttribute("aria-pressed", "false");
  const entry = sentences[index];
  active = entry ? index : -1;
  panel.classList.toggle("is-open", Boolean(entry));
  byId("empty").hidden = Boolean(entry);
  byId("selected").hidden = !entry;
  byId("controls").hidden = !entry;
  byId("clear").hidden = !entry;
  
  const context = byId("context");
  context.hidden = true;
  context.open = false;
  showWeReadComments(current.id, entry?.data.id);
  if (!entry) {
    if (fromControls) wasActive?.focus({ preventScroll: true });
    return;
  }

  entry.node.setAttribute("aria-pressed", "true");
  const data = entry.data;
  byId("selected-english").textContent = data.en;
  byId("selected-english").hidden = hasChinese;
  const match = current.matches[data.match];
  const paragraph = current.contexts[match.context] || "";
  const chinese = match.zh || paragraph;
  byId("chinese").textContent = chinese;
  const note = byId("alignment-note");
  if (match.quality === "context") {
    note.textContent = chinese
      ? "Chinese paragraph context · sentence match uncertain"
      : hasChinese ? "Chinese counterpart unavailable for this selection." : "No Chinese edition is loaded.";
  } else if (match.quality === "tentative") {
    note.textContent = "Tentative automatic match" + (translationCredit ? " · " + translationCredit : "");
  } else if (match.quality === "machine") {
    note.textContent = "Automatic alignment" + (translationCredit ? " · " + translationCredit : "");
  } else if (match.quality === "reviewed") {
    note.textContent = "Checked against the Chinese edition" + (translationCredit ? " · " + translationCredit : "");
  } else {
    note.textContent = "";
  }
  note.hidden = !note.textContent;
  if (paragraph && paragraph !== chinese) {
    byId("context-text").textContent = paragraph;
    context.hidden = false;
  }
  const editionNote = data.note || match.note || "";
  byId("edition-note").textContent = editionNote;
  byId("edition-note").hidden = !editionNote;
  const lines = [];
  for (const number of data.sourceLines) {
    const last = lines.at(-1);
    if (last?.[1] === number - 1) last[1] = number;
    else lines.push([number, number]);
  }
  const lineLabel = lines.map(([first, last]) => first === last ? first : first + "–" + last).join(", ");
  byId("passage-source").textContent = "Cleaned English source · "
    + (data.sourceLines.length === 1 ? "line " : "lines ") + lineLabel;
  const highlight = wereadData?.highlights?.[current.id]?.[data.id];
  const highlightLabel = byId("weread-highlight");
  highlightLabel.hidden = !highlight;
  if (highlight) {
    highlightLabel.textContent = "WeRead highlight · " + highlight.highlighters.toLocaleString() + " readers";
  }

  const source = byId("source");
  source.hidden = !book.pdf || !data.pdfPage || !data.printed?.length;
  if (!source.hidden) {
    source.href = book.pdf + "#page=" + data.pdfPage;
    source.textContent = "Print " + (data.printed.length === 1 ? "p. " : "pp. ")
      + [data.printed[0], ...(data.printed.length > 1 ? [data.printed.at(-1)] : [])].join("–");
    source.title = "Open the English PDF near this passage";
  }
  byId("progress").textContent = (index + 1) + " / " + sentences.length;
  previous.disabled = index === 0;
  next.disabled = index === sentences.length - 1;
  panel.scrollTop = 0;
  if (fromControls) {
    const focused = document.activeElement;
    if (focused === previous && previous.disabled) next.focus({ preventScroll: true });
    if (focused === next && next.disabled) previous.focus({ preventScroll: true });
    entry.node.scrollIntoView({ block: "nearest" });
  }
}

function showWeReadComments(chapter, id) {
  if (!wereadComments) return;
  const comments = wereadData?.byChapter?.[chapter]?.[id] || [];
  wereadComments.hidden = !comments.length;
  wereadComments.open = Boolean(comments.length);
  const list = byId("weread-comment-list");
  list.replaceChildren();
  byId("weread-comment-count").textContent = comments.length.toLocaleString();
  if (!comments.length) return;
  const limit = 5;
  if (comments.length > limit) {
    const note = document.createElement("p");
    note.className = "weread-caption weread-preview-note";
    note.textContent = "Showing " + limit + " of " + commentCount(comments.length);
    list.append(note);
  }
  const preview = wereadList();
  preview.append(...comments.slice(0, limit).map(item => renderWeReadComment(item, true)));
  list.append(preview);
}

function commentCount(count) {
  return count.toLocaleString() + (count === 1 ? " comment" : " comments");
}

function wereadQuote(text) {
  const quote = document.createElement("blockquote");
  quote.className = "weread-quote";
  quote.lang = "zh-Hans";
  quote.textContent = text;
  return quote;
}

function externalLink(url, label) {
  const source = document.createElement("a");
  source.href = url;
  source.target = "_blank";
  source.rel = "noopener noreferrer";
  source.textContent = label;
  return source;
}

function renderWeReadComment(item, inline) {
  const comment = document.createElement("li");
  comment.className = "weread-comment";
  const credit = document.createElement("div");
  credit.className = "weread-credit";
  if (item.author) {
    const author = document.createElement("span");
    author.className = "weread-author";
    author.lang = "zh-Hans";
    author.textContent = item.author;
    credit.append(author);
  }
  if (Number.isInteger(item.likes)) {
    const likes = document.createElement("span");
    likes.className = "weread-likes";
    likes.textContent = item.likes.toLocaleString() + (item.likes === 1 ? " like" : " likes");
    credit.append(likes);
  }
  if (credit.childNodes.length) comment.append(credit);
  const text = document.createElement("p");
  text.className = "weread-text";
  text.lang = "zh-Hans";
  text.textContent = item.text;
  comment.append(text);
  if (!inline) {
    const chapter = document.createElement(item.quote ? "summary" : "p");
    chapter.lang = item.chapter ? "zh-Hans" : "en";
    chapter.textContent = item.chapter || "Quoted passage";
    if (item.quote) {
      const context = document.createElement("details");
      context.className = "weread-comment-source";
      context.append(chapter, wereadQuote(item.quote));
      comment.append(context);
    } else if (item.chapter) {
      chapter.className = "weread-caption";
      comment.append(chapter);
    }
  } else if (item.match === "cross-edition") {
    const note = document.createElement("p");
    note.className = "weread-caption";
    note.textContent = "Approximate passage match";
    comment.append(note);
  }
  if (item.url) comment.append(externalLink(item.url, "View comment in WeRead"));
  return comment;
}

function wereadList() {
  const list = document.createElement("ul");
  list.className = "weread-list";
  list.setAttribute("role", "list");
  return list;
}

function renderWeReadList(comments) {
  const pageSize = 30;
  const page = document.createElement("div");
  const list = wereadList();
  const more = document.createElement("button");
  more.className = "explain-button secondary-button weread-more";
  more.type = "button";
  let offset = 0;
  function appendPage(focusNew) {
    const rows = comments.slice(offset, offset + pageSize).map(item => renderWeReadComment(item, false));
    list.append(...rows);
    offset += rows.length;
    const remaining = comments.length - offset;
    more.hidden = !remaining;
    const nextCount = Math.min(pageSize, remaining);
    more.textContent = nextCount === 1 ? "Show 1 more comment" : "Show " + nextCount + " more comments";
    if (focusNew && rows.length) {
      rows[0].tabIndex = -1;
      rows[0].focus();
    }
  }
  more.addEventListener("click", () => appendPage(true));
  appendPage(false);
  page.append(list, more);
  return page;
}

function renderWeReadArchive() {
  const comments = wereadData.all;
  const toolbar = document.createElement("div");
  toolbar.className = "weread-toolbar";
  const filter = document.createElement("select");
  filter.setAttribute("aria-label", "Filter by chapter");
  const chapters = new Set(comments.map(item => item.chapter).filter(Boolean));
  const orderedChapters = new Set([...book.chapters.map(chapter => chapter.chineseTitle), ...chapters]);
  for (const title of ["", ...Array.from(orderedChapters).filter(chapter => chapters.has(chapter))]) {
    const option = document.createElement("option");
    option.value = title;
    option.textContent = title || "All chapters";
    option.lang = title ? "zh-Hans" : "en";
    filter.append(option);
  }
  toolbar.append(filter);
  if (wereadData.editionUrl) {
    toolbar.append(externalLink(wereadData.editionUrl, "Open edition in WeRead"));
  }
  const description = document.createElement("p");
  description.className = "weread-archive-count";
  description.setAttribute("role", "status");
  const results = document.createElement("div");
  function showResults() {
    const shown = filter.value ? comments.filter(item => item.chapter === filter.value) : comments;
    const hasLikes = shown.some(item => Number.isInteger(item.likes));
    description.textContent = commentCount(shown.length) + (hasLikes ? " · Ranked by likes" : "");
    results.replaceChildren(renderWeReadList(shown));
  }
  filter.addEventListener("change", showResults);
  showResults();
  passage.append(toolbar, description, results);
}

function createSentence(data) {
  const index = sentences.length;
  const node = document.createElement("span");
  node.className = "sentence";
  node.id = data.id;
  if (wereadData?.byChapter?.[current.id]?.[data.id]?.length) {
    node.classList.add("has-weread-comments");
    node.setAttribute("aria-description", "WeRead comments available");
  }
  if (wereadData?.highlights?.[current.id]?.[data.id]) {
    node.classList.add("has-weread-highlight");
    node.setAttribute("aria-description", "WeRead highlight available");
  }
  node.tabIndex = 0;
  node.setAttribute("role", "button");
  node.setAttribute("aria-pressed", "false");
  node.setAttribute("aria-controls", "translation");
  node.textContent = data.en.replaceAll("\u0001", "␁");
  node.addEventListener("click", () => select(index));
  node.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      select(index);
    }
  });
  sentences.push({ node, data });
  return node;
}

function renderChapter(chapter) {
  const notes = byId("chapter-notes");
  notes.open = false;
  notes.hidden = !chapter.notes.length;
  byId("note-count").textContent = "(" + chapter.notes.length + ")";
  const noteList = byId("note-list");
  noteList.replaceChildren();
  for (const text of chapter.notes) {
    const note = document.createElement("p");
    note.textContent = text;
    noteList.append(note);
  }

  let list = null;
  let verse = null;
  for (const paragraph of chapter.paragraphs) {
    if (paragraph.kind !== "bullet") list = null;
    if (paragraph.kind !== "verse") verse = null;
    if (paragraph.raw) {
      const extract = document.createElement("details");
      extract.className = "source-extract";
      extract.open = Boolean(paragraph.open);
      const label = document.createElement("summary");
      label.textContent = paragraph.label;
      const text = document.createElement("pre");
      text.textContent = paragraph.raw.replaceAll("\u0001", "␁");
      extract.append(label, text);
      passage.append(extract);
      continue;
    }
    if (paragraph.heading) {
      const heading = document.createElement(paragraph.level === 3 ? "h3" : "h2");
      heading.className = paragraph.level === 3 ? "subsection-heading" : "section-heading";
      heading.textContent = paragraph.heading;
      heading.id = paragraph.anchor;
      heading.tabIndex = -1;
      passage.append(heading);
    }
    if (!paragraph.sentences.length) continue;
    if (paragraph.kind === "bullet" && !list) {
      list = document.createElement("ul");
      list.className = "prose-list";
      passage.append(list);
    }
    if (paragraph.kind === "verse" && !verse) {
      verse = document.createElement("blockquote");
      verse.className = "verse-quotation";
      passage.append(verse);
    }
    const tag = list ? "li" : paragraph.kind === "quotation" ? "blockquote" : "p";
    const p = document.createElement(tag);
    p.className = "paragraph" + (paragraph.kind ? " " + paragraph.kind : "");
    for (const [index, data] of paragraph.sentences.entries()) {
      if (index) p.append(" ");
      p.append(createSentence({ ...data, sourceLines: paragraph.sourceLines }));
    }
    (list || verse || passage).append(p);
  }
}

function renderDiscussion(groups, container) {
  for (const group of groups) {
    const heading = document.createElement("h2");
    heading.className = "section-heading";
    heading.append(externalLink(group.url, group.title));
    const note = document.createElement("p");
    note.className = "weread-caption discussion-note";
    note.textContent = group.note;
    const list = wereadList();
    for (const item of group.items) {
      const card = document.createElement("li");
      card.className = "weread-comment";
      card.lang = group.language || "en";
      const title = document.createElement("h3");
      title.className = "discussion-title";
      title.append(externalLink(item.url, item.title));
      const summary = document.createElement("p");
      summary.className = "weread-text";
      summary.textContent = item.summary;
      const credit = document.createElement("p");
      credit.className = "weread-caption";
      credit.lang = "en";
      credit.textContent = Number.isInteger(item.score)
        ? item.author + " · " + item.score.toLocaleString() + " " + group.countLabel
        : item.author;
      card.append(title, summary, credit);
      list.append(card);
    }
    container.append(heading, note, list);
  }
}

function renderDiscussionTopics(supplement) {
  const sources = new Map(supplement.discussion.flatMap(group => group.items.map(item => [item.url, item.title])));
  for (const topic of supplement.topics) {
    const section = document.createElement("section");
    section.className = "discussion-topic";
    const heading = document.createElement("h2");
    heading.className = "section-heading";
    heading.textContent = topic.title;
    const synthesis = document.createElement("p");
    synthesis.className = "weread-text";
    synthesis.textContent = topic.summary;
    const prompt = document.createElement("p");
    prompt.className = "discussion-prompt";
    prompt.textContent = topic.question;
    const reading = topic.chapters.map(chapter => {
      const link = document.createElement("a");
      link.href = "#" + chapter.id;
      link.textContent = chapter.label;
      return link;
    });
    const comments = topic.sources.map(url => externalLink(url, sources.get(url)));
    const references = document.createElement("dl");
    references.className = "discussion-references";
    for (const [label, links] of [["In the book", reading], ["Reader comments", comments]]) {
      const term = document.createElement("dt");
      const entries = document.createElement("dd");
      term.textContent = label;
      entries.append(...links);
      references.append(term, entries);
    }
    section.append(heading, synthesis, prompt, references);
    passage.append(section);
  }

  const details = document.createElement("details");
  details.className = "chapter-notes";
  const summary = document.createElement("summary");
  summary.textContent = "Source comments and reviews";
  const note = document.createElement("p");
  note.textContent = supplement.sourceNote;
  details.append(summary, note);
  renderDiscussion(supplement.discussion, details);
  passage.append(details);
}

function renderSupplement(supplement) {
  byId("chapter-notes").hidden = true;
  if (supplement.id === "weread-discussion") {
    renderWeReadArchive();
    return;
  }
  for (const text of supplement.paragraphs || []) {
    const p = document.createElement("p");
    p.className = "paragraph";
    p.lang = supplement.language;
    p.textContent = text;
    passage.append(p);
  }
  if (supplement.topics) renderDiscussionTopics(supplement);
  else if (supplement.discussion) renderDiscussion(supplement.discussion, passage);
  for (const [index, item] of (supplement.plates || []).entries()) {
    const figure = document.createElement("figure");
    figure.className = "plate";
    const image = document.createElement("img");
    image.loading = "lazy";
    image.src = item.image;
    image.alt = "Plate " + (index + 1);
    const caption = document.createElement("figcaption");
    caption.textContent = (index + 1) + ". " + item.caption;
    figure.append(image, caption);
    passage.append(figure);
  }
}

function entryOutline(entry) {
  const children = [];
  let section = null;
  for (const block of entry.paragraphs || []) {
    if (!block.heading || !block.anchor) continue;
    const node = { title: block.heading, href: "#" + entry.id + "/" + block.anchor, children: [] };
    if (block.level === 3 && section) section.children.push(node);
    else {
      children.push(node);
      section = node;
    }
  }
  const commentary = commentaryByEntry.get(entry.id);
  if (commentary) children.push(entryOutline(commentary));
  return { title: entry.title, language: entry.language, href: "#" + entry.id, children };
}

function contentsOutline() {
  const outline = [];
  const groups = new Map();
  const nested = new Set(commentaryByEntry.values());
  for (const entry of entries) {
    if (nested.has(entry)) continue;
    const node = entryOutline(entry);
    if (/^chapter-\d+$/.test(entry.id) || entry.id === "postscript") {
      outline.push(node);
      continue;
    }
    const part = entry.part || "Edition material";
    if (!groups.has(part)) {
      const group = { title: part, children: [] };
      groups.set(part, group);
      outline.push(group);
    }
    groups.get(part).children.push(node);
  }
  return outline;
}

function setOutlineExpanded(button, expanded) {
  button.setAttribute("aria-expanded", String(expanded));
  byId(button.getAttribute("aria-controls")).hidden = !expanded;
}

function renderOutline(nodes) {
  const list = document.createElement("ul");
  list.className = "outline-list";
  for (const node of nodes) {
    const item = document.createElement("li");
    const row = document.createElement("div");
    row.className = "outline-row";
    item.append(row);
    if (node.href) {
      const link = document.createElement("a");
      link.href = node.href;
      link.textContent = node.title;
      if (node.language) link.lang = node.language;
      row.append(link);
    }
    if (node.children.length) {
      const children = renderOutline(node.children);
      children.id = "outline-list-" + ++outlineListCount;
      children.hidden = true;
      const button = document.createElement("button");
      button.type = "button";
      button.className = node.href ? "outline-toggle" : "outline-toggle outline-group";
      button.setAttribute("aria-controls", children.id);
      button.setAttribute("aria-expanded", "false");
      if (node.href) button.setAttribute("aria-label", "Sections for " + node.title);
      else button.textContent = node.title;
      button.addEventListener("click", () => {
        delete button.dataset.autoExpanded;
        setOutlineExpanded(button, children.hidden);
      });
      row.append(button);
      item.append(children);
    }
    list.append(item);
  }
  return list;
}

function markOutlineLocation(outline, chapter, anchor) {
  const chapterHash = "#" + chapter;
  const targetHash = anchor ? chapterHash + "/" + anchor : chapterHash;
  const links = [...outline.querySelectorAll("a")];
  const selected = links.find(link => link.hash === targetHash)
    || links.find(link => link.hash === chapterHash);
  outline.querySelector("[aria-current]")?.removeAttribute("aria-current");
  if (selected) selected.setAttribute("aria-current", selected.hash.includes("/") ? "location" : "page");

  const path = new Set();
  for (let item = selected?.closest("li"); item && outline.contains(item); item = item.parentElement.closest("li")) {
    path.add(item);
  }
  for (const item of outline.querySelectorAll(".outline-current-path")) {
    if (path.has(item)) continue;
    item.classList.remove("outline-current-path");
    const button = item.querySelector(":scope > .outline-row > .outline-toggle");
    if (button?.dataset.autoExpanded) {
      delete button.dataset.autoExpanded;
      setOutlineExpanded(button, false);
    }
  }
  for (const item of path) {
    item.classList.add("outline-current-path");
    const button = item.querySelector(":scope > .outline-row > .outline-toggle");
    if (button?.getAttribute("aria-expanded") === "false") {
      button.dataset.autoExpanded = "true";
      setOutlineExpanded(button, true);
    }
  }
}

function renderContents() {
  const contents = byId("contents-links");
  contents.replaceChildren(renderOutline(contentsOutline()));
  for (const entry of entries) {
    const option = document.createElement("option");
    option.value = entry.id;
    option.textContent = entry.id.startsWith("commentary-") ? "↳ " + entry.title : entry.title;
    chapterSelect.append(option);
  }

  const toggle = byId("contents-toggle");
  toggle.addEventListener("click", () => {
    toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") === "false"));
  });
  function followOutlineLink(event) {
    const link = event.target.closest("a");
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    toggle.setAttribute("aria-expanded", "false");
    if (link.hash === location.hash) {
      event.preventDefault();
      showChapter(true);
    }
  }
  contents.addEventListener("click", followOutlineLink);
  byId("chapter-outline-links").addEventListener("click", followOutlineLink);
  chapterSelect.addEventListener("change", () => {
    toggle.setAttribute("aria-expanded", "false");
    location.hash = chapterSelect.value;
  });
  const onlineEdition = byId("online-edition");
  onlineEdition.hidden = !book.online;
  if (/^https?:\/\//i.test(book.online || "")) onlineEdition.href = book.online;
  byId("pdf-divider").hidden = !book.pdf || !book.online;
  byId("reading-footer").hidden = false;
}

function setChapterLink(id, chapter, arrow) {
  const link = byId(id);
  link.hidden = !chapter;
  if (chapter) {
    link.href = "#" + chapter.id;
    link.textContent = arrow === "‹" ? arrow + " " + chapter.title : chapter.title + " " + arrow;
  }
}

function setUpTextWidth() {
  const controls = byId("reader-width");
  if (!controls) return;
  const slider = byId("reader-text-width");
  const reset = byId("reset-reader-text-width");
  const layout = byId("top");
  const text = byId("reading-text");
  const storageKey = "book-reader.text-width." + book.shortTitle;
  let preference = null;
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) {
      const value = Number(saved);
      if (Number.isFinite(value) && value >= 275) preference = Math.round(value);
    }
  } catch {
    // The slider works in browsers that block local storage.
  }

  function updateWidth() {
    const style = getComputedStyle(layout);
    const readingMin = parseFloat(style.getPropertyValue("--reading-text-min"));
    if (!Number.isFinite(readingMin)) return;
    const contentsWidth = parseFloat(style.getPropertyValue("--reading-contents-min"));
    const panelMin = parseFloat(style.getPropertyValue("--reading-panel-min"));
    const totalGap = parseFloat(style.columnGap) * (contentsWidth ? 2 : 1);
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const readingMax = Math.floor(layout.clientWidth - padding - contentsWidth - totalGap - panelMin);
    slider.min = readingMin;
    slider.max = readingMax;

    if (preference === null) layout.style.removeProperty("--reading-text-width");
    else layout.style.setProperty("--reading-text-width", preference + "px");
    const width = Math.round(text.getBoundingClientRect().width);
    slider.value = width;
    slider.setAttribute("aria-valuetext", width + " pixels");
    reset.disabled = preference === null;
  }

  function saveWidth() {
    try {
      if (preference === null) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, String(preference));
    } catch {
      // The active setting still applies to the open tab.
    }
  }

  controls.hidden = false;
  slider.addEventListener("input", () => {
    preference = slider.valueAsNumber;
    updateWidth();
  });
  slider.addEventListener("change", saveWidth);
  reset.addEventListener("click", () => {
    preference = null;
    updateWidth();
    saveWidth();
    slider.focus({ preventScroll: true });
  });
  updateWidth();
  window.addEventListener("resize", updateWidth);
}

function jumpToPassage(anchor, scroll) {
  const target = anchor && document.getElementById(current.passageRemap?.[anchor] || anchor);
  if (target && passage.contains(target)) {
    target.scrollIntoView({ block: "start" });
    target.focus({ preventScroll: true });
  } else if (scroll) {
    window.scrollTo(0, 0);
    chapterTitle.focus({ preventScroll: true });
  }
}

function showChapter(scroll) {
  const [key, anchor] = location.hash.slice(1).split("/", 2);
  const entry = entriesById.get(key) || entriesById.get(book.start) || book.chapters[0];
  const contents = byId("contents-links");
  const chapterLinks = byId("chapter-outline-links");
  markOutlineLocation(contents, entry.id, anchor);
  if (current === entry) {
    markOutlineLocation(chapterLinks, entry.id, anchor);
    jumpToPassage(anchor, scroll);
    return;
  }
  current = entry;
  select(-1);
  sentences = [];
  const index = book.chapters.indexOf(current);
  const chapterOutline = byId("chapter-outline");
  const outline = entryOutline(current).children;
  chapterLinks.replaceChildren(...(outline.length ? [renderOutline(outline)] : []));
  chapterOutline.hidden = !outline.length;
  chapterOutline.open = false;
  markOutlineLocation(chapterLinks, current.id, anchor);
  chapterSelect.value = current.id;

  chapterTitle.textContent = current.title;
  chapterTitle.lang = current.language || "en";
  byId("chapter-byline").textContent = current.byline || [book.author, book.edition].filter(Boolean).join(" · ");
  const chapterNumber = /^(?:chapter|commentary)-(\d+)$/.exec(current.id)?.[1];
  byId("chapter-part").textContent = chapterNumber ? "Chapter " + chapterNumber :
    current.part ? (book.partPrefix ?? "Part ") + current.part : "Edition material";
  byId("chapter-zh").textContent = current.chineseTitle || "";
  byId("chapter-zh").hidden = !current.chineseTitle;
  byId("reader-tip").hidden = index === -1;
  const chineseChapter = byId("chapter-chinese");
  chineseChapter.open = false;
  chineseChapter.hidden = !current.chineseText?.length;
  const capturedText = byId("chapter-chinese-text");
  capturedText.lang = current.editionTextLanguage || "zh-Hans";
  capturedText.textContent = (current.chineseText || []).join("\n\n");
  chineseChapter.querySelector("summary").textContent = capturedText.lang === "en"
    ? "Captured edition text" : "Captured Chinese chapter";
  panel.hidden = index === -1;
  const pdfEdition = byId("pdf-edition");
  pdfEdition.hidden = !book.pdf;
  if (book.pdf) pdfEdition.href = book.pdf + (current.pdfPage ? "#page=" + current.pdfPage : "");
  passage.replaceChildren();
  if (index === -1) renderSupplement(current);
  else renderChapter(current);
  setChapterLink("previous-chapter", index > 0 ? book.chapters[index - 1] : null, "‹");
  setChapterLink("next-chapter", index >= 0 ? book.chapters[index + 1] : null, "›");

  jumpToPassage(anchor, scroll);
}

if (!book?.chapters?.length) {
  passage.textContent = "The book data could not be loaded.";
} else {
  byId("reader-languages").hidden = !hasChinese;
  byId("translation-title").textContent = hasChinese ? "Chinese translation" : "Selected passage";
  byId("empty").textContent = hasChinese ? "Select a sentence to view its Chinese counterpart." : "Select a sentence to inspect it.";
  byId("reader-tip").textContent = hasChinese ? "Select a sentence for its Chinese counterpart and passage notes." : "Select a sentence to inspect it.";
  renderContents();
  showChapter(false);
  setUpTextWidth();
  previous.addEventListener("click", () => select(active - 1, true));
  next.addEventListener("click", () => select(active + 1, true));
  byId("clear").addEventListener("click", () => select(-1, true));
  window.addEventListener("hashchange", () => showChapter(true));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && active >= 0) select(-1, true);
  });
}
