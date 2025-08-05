// scripts/content.js
const wait = ms => new Promise(r => setTimeout(r, ms));
const textOf = el => el ? (el.innerText || el.textContent || '').trim() : '';
const safeHref = el => {
  try { return el && el.href ? el.href.split('?')[0] : null; } catch { return null; }
};
const simpleHash = s => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
};

function findPostElements() {
  // Primary container seen in your page: .fie-impression-container
  return Array.from(document.querySelectorAll('.fie-impression-container, div.feed-shared-update-v2, div.feed-shared-update'));
}

function extractPostFromElement(postEl) {
  try {
    const post = {
      postUrl: null,
      authorName: null,
      authorUrl: null,
      authorHeadline: null,
      content: '',
      reactions: null,
      comments: null,
      scrapedAt: new Date().toISOString()
    };

    // author name
    const nameEl = postEl.querySelector('.update-components-actor__title span[dir="ltr"], .feed-shared-actor__name');
    post.authorName = textOf(nameEl) || null;

    // profile link
    const profileAnchor = postEl.querySelector('.update-components-actor__meta-link, a[href*="/in/"]');
    post.authorUrl = safeHref(profileAnchor) || null;

    // author headline/description
    const headlineEl = postEl.querySelector('.update-components-actor__description, .update-components-actor__sub-description');
    post.authorHeadline = textOf(headlineEl) || null;

    // content
    const contentSel = postEl.querySelector('.update-components-update-v2__commentary, .update-components-text .break-words, .feed-shared-text, .feed-shared-inline-show-more-text');
    post.content = textOf(contentSel) || textOf(postEl.querySelector('p')) || '';

    // reactions
    const reactionsEl = postEl.querySelector('.social-details-social-counts__reactions-count, .social-details-social-counts__reactions-count');
    post.reactions = reactionsEl ? textOf(reactionsEl).replace(/\D/g, '') : null;

    // comments
    const commentsEl = postEl.querySelector('li.social-details-social-counts__comments span, li.social-details-social-counts__comments button span');
    post.comments = commentsEl ? textOf(commentsEl).replace(/\D/g, '') : null;

    // post URL via data-urn or anchors
    const urnEl = postEl.querySelector('[data-urn]') || postEl.closest('[data-urn]');
    if (urnEl) {
      const urn = urnEl.getAttribute('data-urn');
      if (urn) post.postUrl = `https://www.linkedin.com/feed/update/${urn.replace(/^urn:li:(activity:)?/, '')}`;
    }
    if (!post.postUrl) {
      const anchor = postEl.querySelector('a[href*="/feed/update/"], a[href*="/posts/"], a[href*="/activity/"]');
      if (anchor) post.postUrl = safeHref(anchor);
    }
    if (!post.postUrl) post.postUrl = `synthetic://${simpleHash(post.content || post.authorName || '')}`;

    return post;
  } catch (e) {
    console.warn('extractPostFromElement error', e);
    return null;
  }
}

async function scrapePosts(limit = 20) {
  const posts = [];
  const seen = new Set();
  let emptyScrolls = 0;
  const MAX_EMPTY_SCROLLS = 6;

  while (posts.length < limit && emptyScrolls < MAX_EMPTY_SCROLLS) {
    const elements = findPostElements();
    let newFound = 0;

    for (const el of elements) {
      if (posts.length >= limit) break;
      const data = extractPostFromElement(el);
      if (!data) continue;
      const key = data.postUrl || simpleHash(data.content || '');
      if (seen.has(key)) continue;
      seen.add(key);
      posts.push(data);
      newFound++;
    }

    if (posts.length >= limit) break;

    if (newFound === 0) emptyScrolls++;
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    await wait(2000);
  }

  return posts.slice(0, limit);
}

chrome.runtime.onMessage.addListener((req, sender, sendResponse) => {
  if (req && req.action === 'scrape') {
    const limit = parseInt(req.limit, 10) || 20;
    scrapePosts(limit).then(posts => {
      sendResponse({ status: 'success', data: posts });
    }).catch(err => {
      console.error('scrape error', err);
      sendResponse({ status: 'error', message: err?.message || String(err) });
    });
    return true; // keep channel open for async sendResponse
  }
});
