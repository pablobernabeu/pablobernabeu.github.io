/**
 * Add related tags to article pages, from the tags that pages in the search index
 * share with the page's own
 */

(function() {
  'use strict';
  // Only run on article pages, not home page
  if (document.querySelector('#tags.home-section') || !document.querySelector('.article-tags')) {
    return;
  }
  // The hover/heading greys below (#555, #666) were tuned for the light theme's
  // near-white background (contrast ~9-12:1 there). Against the dark theme's page
  // background (~#0f172a), #555 only reaches 2.39:1 and #666 reaches 3.11:1 - both
  // fail WCAG AA (4.5:1), which is why hovered tags like "web video text tracks
  // format" and "machine learning" look like unreadable dark smudges in dark theme.
  // #a3a3a3 reaches ~7:1 against that background. Read live (not cached) so it tracks
  // the theme switcher, which toggles body.dark without a page reload.
  function neutralGrey() {
    return document.body.classList.contains('dark') ? '#a3a3a3' : '#555';
  }
  // Don't run if already processed
  if (document.querySelector('.article-tags-ancillary')) {
    return;
  }
  // Get existing tags from current article
  const articleTagsContainer = document.querySelector('.article-tags');
  const existingBadges = Array.from(articleTagsContainer.querySelectorAll('.badge'));
  const existingTags = existingBadges
    .map(badge => badge.textContent.trim())
    .filter(tag => tag !== 's'); // Hide 's' tag
  const existingTagsLower = existingTags.map(t => t.toLowerCase());
  // Hide 's' tag badges from display
  articleTagsContainer.querySelectorAll('.badge').forEach(badge => {
    const tagName = badge.textContent.trim();
    if (tagName === 's') {
      badge.style.display = 'none';
    }
  });
  if (existingTags.length === 0) {
    return;
  }
  // Resolves once the tags below are wanted. They are built from the search index
  // (see getSearchIndex() in layouts/partials/custom_head.html), and rebuilding the
  // container adds a heading and further tags, which pushes down whatever follows
  // it. Nobody sees that happen while the container is well below the viewport, so
  // the download and the work wait until the page has loaded and the browser is
  // idle. A container that is on screen or less than a screen below it, as on a
  // short page, or that comes that close before then, is built straight away.
  function tagsWanted() {
    return new Promise(resolve => {
      let observer = null;
      function start() {
        if (observer) observer.disconnect();
        resolve();
      }
      if ('IntersectionObserver' in window) {
        observer = new IntersectionObserver(entries => {
          if (entries.some(entry => entry.isIntersecting)) start();
        }, { rootMargin: '0px 0px 100% 0px' });
        observer.observe(articleTagsContainer);
      }
      function whenIdle() {
        if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2000 });
        else setTimeout(start, 0);
      }
      if (document.readyState === 'complete') whenIdle();
      else window.addEventListener('load', whenIdle, { once: true });
    });
  }
  // Fetch tag co-occurrence data
  // A related-references block occupies the main thread for seconds around load,
  // so on such a page the index is requested now, to arrive before that work
  // starts; only the rebuild below waits until the tags are wanted.
  if (document.querySelector('.related-references') && typeof window.getSearchIndex === 'function') {
    window.getSearchIndex().catch(() => {});
  }
  // A page cached from before getSearchIndex() existed can still receive this
  // script, as GitHub Pages ignores the query string that versions it, so the
  // index is fetched directly when the page does not offer the shared request.
  tagsWanted()
    .then(() => (typeof window.getSearchIndex === 'function'
      ? window.getSearchIndex()
      : fetch('/index.json').then(response => response.json())))
    .then(data => {
      // Use accurate tag counts from the __tag-counts__ entry (based on Hugo's full taxonomy,
      // which includes ALL pages, not just those indexed for search).
      const tagCountsEntry = data.find(entry => entry.objectID === '__tag-counts__');
      const tagPageCounts = new Map();
      const allTagsSet = new Set();

      // Helper: convert a tag display name to its URL slug (matching Hugo's urlize).
      // Hugo lowercases, drops combining accents ("estadística" → "estadistica") and
      // keeps standalone Unicode letters that have no decomposition ("Tromsø" →
      // "tromsø"). Restricting the class to [a-z0-9.] instead would cut those words
      // short and the count lookup below would miss, printing a bogus "0".
      // Note: Hugo preserves dots in tag slugs (e.g. "Chart.js" → "chart.js")
      function tagToSlug(tag) {
        return tag.toLowerCase().trim()
          .normalize('NFD').replace(/[\u0300-\u036F]/g, '')
          .replace(/[^\p{L}\p{Nd}.]+/gu, '-')
          .replace(/^-+|-+$/g, '');
      }

      if (tagCountsEntry && tagCountsEntry.tagCounts) {
        // Accurate counts keyed by URL slug, derived from Hugo's complete taxonomy at build time.
        // Hugo percent-encodes non-ASCII slugs in RelPermalink ("troms%C3%B8"), so decode
        // each key back to the form tagToSlug produces.
        for (const [slug, count] of Object.entries(tagCountsEntry.tagCounts)) {
          let key = slug;
          try { key = decodeURIComponent(slug); } catch (e) { /* malformed escape: keep raw slug */ }
          tagPageCounts.set(key, count);
        }
      }

      // Populate allTagsSet with lowercase keys for co-occurrence analysis,
      // and keep a display-name map preserving original case (e.g. "R", "Chart.js")
      const tagDisplayName = new Map(); // lowercase → preferred display name
      data.forEach(page => {
        (page.tags || []).forEach(tag => {
          const lower = tag.toLowerCase();
          allTagsSet.add(lower);
          // Keep the shortest or most-cased version as display name
          if (!tagDisplayName.has(lower) || tag !== lower) {
            tagDisplayName.set(lower, tag);
          }
          // Fallback count if __tag-counts__ wasn't available
          if (!tagCountsEntry) {
            const slug = tagToSlug(tag);
            tagPageCounts.set(slug, (tagPageCounts.get(slug) || 0) + 1);
          }
        });
      });
      const allTags = Array.from(allTagsSet);
      // Build co-occurrence map with normalized tag names
      const tagCooccurrence = new Map();
      data.forEach(page => {
        const pageTags = (page.tags || []).map(t => t.toLowerCase());
        for (let i = 0; i < pageTags.length; i++) {
          for (let j = i + 1; j < pageTags.length; j++) {
            const pair = [pageTags[i], pageTags[j]].sort().join('|||');
            tagCooccurrence.set(pair, (tagCooccurrence.get(pair) || 0) + 1);
          }
        }
      });
      // Related tags are those that share pages with the page's own tags. Each pairing
      // is scored by the Jaccard index, the pages two tags share over the pages that
      // carry either, and a tag's scores with the page's tags are summed, so that one
      // going with several of them ranks first. A raw count of shared pages put the
      // commonest tags (Bayesian statistics, brms) beside almost every page, whatever
      // its subject; the index weighs a pairing against how common the two tags are.
      // A pairing needs at least two shared pages, as one is a coincidence, and the
      // strongest eight tags are kept, to stay within about two lines.
      const MIN_SHARED = 2;
      const MAX_RELATED = 8;
      const tagFrequency = new Map();
      data.forEach(page => {
        new Set((page.tags || []).map(t => t.toLowerCase())).forEach(tag => {
          tagFrequency.set(tag, (tagFrequency.get(tag) || 0) + 1);
        });
      });
      const allRelatedTagsWithStrength = new Map();
      existingTagsLower.forEach(existingTag => {
        allTags.forEach(candidateTag => {
          if (existingTagsLower.includes(candidateTag) || candidateTag === 's') return;
          const pair = [existingTag, candidateTag].sort().join('|||');
          const shared = tagCooccurrence.get(pair) || 0;
          if (shared < MIN_SHARED) return;
          const either = (tagFrequency.get(existingTag) || 0) + (tagFrequency.get(candidateTag) || 0) - shared;
          const strength = either > 0 ? shared / either : 0;
          allRelatedTagsWithStrength.set(candidateTag, (allRelatedTagsWithStrength.get(candidateTag) || 0) + strength);
        });
      });
      const sortedRelatedTags = Array.from(allRelatedTagsWithStrength.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, MAX_RELATED)
        .map(entry => entry[0]);
      const allRelatedTags = new Set(sortedRelatedTags);
      // Enhance existing tags with data attributes, page counts, and colored hover
      const existingBadges = articleTagsContainer.querySelectorAll('.badge');
      existingBadges.forEach(badge => {
        // Use text content to get the actual tag name as displayed
        const tag = badge.textContent.trim();
        const pageCount = tagPageCounts.get(tagToSlug(tag)) || 0;
        badge.setAttribute('data-tag-type', 'primary');
        badge.setAttribute('data-tag-name', tag);
        badge.setAttribute('data-count', pageCount);
        // Display tag name only (count shown via CSS ::after)
        badge.textContent = tag;
        // Uniform neutral hover – no category colour inheritance from home-page cloud
        badge.addEventListener('mouseenter', function() {
          const grey = neutralGrey();
          this.style.setProperty('color', grey, 'important');
          this.style.setProperty('outline', `2px solid ${grey}`, 'important');
          this.style.setProperty('outline-offset', '2px', 'important');
          this.style.setProperty('border-radius', '0.3em', 'important');
          this.style.setProperty('background', 'transparent', 'important');
        });
        badge.addEventListener('mouseleave', function() {
          this.style.removeProperty('color');
          this.style.removeProperty('outline');
          this.style.removeProperty('outline-offset');
          this.style.removeProperty('border-radius');
          this.style.removeProperty('background');
        });
      });
      // Collect primary tags
      const primaryBadges = Array.from(articleTagsContainer.querySelectorAll('.badge'));
      // Collect ancillary tags
      const ancillaryTagElements = [];
      if (allRelatedTags.size > 0) {
        Array.from(allRelatedTags).forEach(tag => {
          const displayTag = tagDisplayName.get(tag.toLowerCase()) || tag;
          const pageCount = tagPageCounts.get(tagToSlug(tag)) || 0;
          const badge = document.createElement('a');
          badge.className = 'badge badge-light ancillary-tag';
          // Encode so a non-ASCII slug reaches the same URL Hugo emits (/tags/troms%C3%B8/).
          badge.href = `/tags/${encodeURIComponent(tagToSlug(tag))}/`;
          badge.textContent = displayTag;
          badge.setAttribute('data-count', pageCount);
          badge.setAttribute('data-tag-type', 'ancillary');
          badge.setAttribute('data-tag-name', tag);
          // No category colour – uniform styling on individual pages
          // Add hover handlers with dark grey color
          badge.addEventListener('mouseenter', function() {
            const grey = neutralGrey();
            this.style.setProperty('color', grey, 'important');
            this.style.setProperty('opacity', '0.85', 'important');
            this.style.setProperty('outline', `1px dashed ${grey}`, 'important');
            this.style.setProperty('outline-offset', '2px', 'important');
            this.style.setProperty('border-radius', '0.3em', 'important');
            this.style.setProperty('background', 'transparent', 'important');
          });
          badge.addEventListener('mouseleave', function() {
            this.style.removeProperty('color');
            this.style.removeProperty('opacity');
            this.style.removeProperty('outline');
            this.style.removeProperty('outline-offset');
            this.style.removeProperty('border-radius');
            this.style.removeProperty('background');
          });
          ancillaryTagElements.push(badge);
        });
      }
      // The page's own tags come first, in their order, and the related tags after a
      // label, strongest first, so that a reader can tell which topics are the page's.
      const allTagElements = [...primaryBadges];
      if (ancillaryTagElements.length) {
        const label = document.createElement('span');
        label.className = 'ancillary-label';
        label.textContent = 'Related:';
        label.style.fontSize = '0.8rem';
        label.style.margin = '0 0.3rem 0 0.6rem';
        label.style.whiteSpace = 'nowrap';
        allTagElements.push(label);
        allTagElements.push(...ancillaryTagElements);
      }
      // Clear container and rebuild
      articleTagsContainer.innerHTML = '';
      // Add separator bar above heading
      const separator = document.createElement('div');
      separator.style.borderTop = '1px solid rgba(0,0,0,0.12)';
      separator.style.marginBottom = '0.75rem';
      separator.style.paddingTop = '0';
      articleTagsContainer.appendChild(separator);
      // Add heading for main tags
      const mainHeading = document.createElement('h4');
      mainHeading.textContent = 'Topics';
      // An h4 for its look, and a section of the page for screen readers, like the h2s before it.
      mainHeading.setAttribute('aria-level', '2');
      mainHeading.style.textAlign = 'center';
      mainHeading.style.marginBottom = '0.25rem';
      mainHeading.style.color = document.body.classList.contains('dark') ? '#a3a3a3' : '#666';
      mainHeading.style.fontSize = '0.85rem';
      mainHeading.style.fontWeight = '400';
      mainHeading.style.textTransform = 'uppercase';
      mainHeading.style.letterSpacing = '0.05em';
      articleTagsContainer.appendChild(mainHeading);
      // Unlike the hover greys above (read live on each mouseenter), this heading's colour
      // is set once here. Keep it in sync with the theme switcher, which toggles body.dark
      // without a page reload.
      let lastIsDarkTheme = document.body.classList.contains('dark');
      new MutationObserver(() => {
        const isDarkTheme = document.body.classList.contains('dark');
        if (isDarkTheme === lastIsDarkTheme) return;
        lastIsDarkTheme = isDarkTheme;
        mainHeading.style.color = isDarkTheme ? '#a3a3a3' : '#666';
        articleTagsContainer.querySelectorAll('.ancillary-label').forEach(label => {
          label.style.color = mainHeading.style.color;
        });
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      // Append all sorted tags
      allTagElements.forEach(badge => articleTagsContainer.appendChild(badge));
      articleTagsContainer.querySelectorAll('.ancillary-label').forEach(label => {
        label.style.color = mainHeading.style.color;
      });
    })
    .catch(error => {
      console.error('Error loading tag co-occurrence data:', error);
    });
})();
