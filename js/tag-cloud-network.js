// Tag cloud network visualization - shows co-occurrence relationships
(function() {
  'use strict';

  const THRESHOLD = 0.05; // Very low threshold to ensure organic connections appear
  let tags = [];
  let cooccurrences = [];
  let tagCooccurrenceData = null; // Will store actual co-occurrence counts from content

  function initTagNetwork() {
    const tagCloud = document.querySelector('#tags .tag-cloud');
    if (!tagCloud) {
      console.warn('TAG CLOUD NETWORK: No .tag-cloud element found');
      return;
    }

    const tagCloudRect = tagCloud.getBoundingClientRect();

    // Parse tag data from links - only include tags that are actually positioned within/near the cloud
    tags = Array.from(tagCloud.querySelectorAll('a'))
      .map(link => {
        const rect = link.getBoundingClientRect();
        return {
          element: link,
          rect: rect,
          name: link.getAttribute('data-tag'),
          count: parseInt(link.getAttribute('data-count')),
          url: link.href,
          category: categorizeTag(link.getAttribute('data-tag'))
        };
      })
      .filter(tag => {
        // A hidden tag (such as "s", which only selects the posts listed on the
        // blog) has an empty box at the viewport's origin. The distance test below
        // excluded it only while the page was scrolled far from the cloud.
        if (tag.rect.width === 0 && tag.rect.height === 0) return false;
        // Filter out tags that are positioned far from the tag cloud container
        // This prevents errant connections to hidden or mispositioned elements
        const verticalDistance = Math.abs(tag.rect.top - tagCloudRect.top);
        const horizontalDistance = Math.abs(tag.rect.left - tagCloudRect.left);
        const isNearCloud = verticalDistance < tagCloudRect.height + 200 && 
                           horizontalDistance < tagCloudRect.width + 200;
        if (!isNearCloud) {
          console.warn(`Excluding tag "${tag.name}" - positioned too far from cloud (v: ${verticalDistance}px, h: ${horizontalDistance}px)`);
        }
        return isNearCloud;
      });

    // Calculate centrality metrics
    calculateCentrality(tags);

    // Fetch actual tag co-occurrence data from search index, then calculate connections
    fetchTagCooccurrences(tags).then(cooccurrenceData => {
      tagCooccurrenceData = cooccurrenceData;
      // Debug: Check for Dutch in co-occurrence data
      const dutchPairs = Array.from(cooccurrenceData.entries()).filter(([key]) => key.includes('dutch'));
      if (dutchPairs.length > 0) {
      }
      // Expose to global scope for footer tag cloud highlighter
      window.tagCooccurrenceData = cooccurrenceData;
      // Calculate co-occurrences with real data
      cooccurrences = calculateCooccurrences(tags);
      // The connections show as the highlighting of a hovered tag's neighbours;
      // no lines are drawn between tags. Hover effects first, as they save each
      // tag's state without the colours.
      setupTagHoverEffects(tags, cooccurrences);
      applyThematicColors(tags);
    }).catch(error => {
      console.warn('Could not fetch tag co-occurrence data, using heuristics only:', error);
      // Fall back to heuristics-only mode
      cooccurrences = calculateCooccurrences(tags);
      setupTagHoverEffects(tags, cooccurrences);
      applyThematicColors(tags);
    });
  }

  function categorizeTag(tagName) {
    const categories = {
      syntax: /syntax|grammar|morphology|parsing|tree|clause|sentence structure|word order/i,
      semantics: /semantic|meaning|pragmatic|lexicon|lexical|conceptual|metaphor|word recognition/i,
      methods: /statistic|analysis|method|experiment|study|data|research|model|regression|mixed.effect|eeg|erps|event.related|electroencephalography|impedance|electrode|stimuli|trial|norming|norms|modality|preprocessing|research methods/i,
      cognition: /cognit|perception|memory|brain|neuroscience|psychological|mental|attention|processing(?!.*audio)/i,
      programming: /\bR\b|python|programming|code|software|package|function|script|github|javascript|css|html|dashboard|shiny|ggplot|lme4|brms|markdown/i,
      language: /language|linguistic|speech|text|corpus|translation|bilingual|multilingual|second language|dutch|norwegian|english|spanish|creole|psycholinguistics|reading|comprehension|word(?!.*recognition)|lexical decision/i
    };

    const lowerTag = tagName.toLowerCase();
    for (const [category, pattern] of Object.entries(categories)) {
      if (pattern.test(tagName)) {
        return category;
      }
    }
    return 'other';
  }

  function getCategoryColor(category) {
    const colors = {
      syntax: '#0a5bdf',      // Blue
      semantics: '#7239f4',   // Purple
      methods: '#0a7451',     // Green
      cognition: '#a34c00',   // Orange
      programming: '#c71111', // Red
      language: '#046f81',    // Cyan
      other: '#606673'        // Grey
    };
    // The colours above are for the light theme's near-white tag-cloud background
    // (#f7f7f7), on which each reaches about 5.4:1, and 4.8:1 on the tint a hovered
    // tag takes. Those below are for the dark theme's background (~rgb(35,37,47)),
    // lighter shades of each category's colour at about 7:1.
    const darkColors = {
      syntax: '#89b4fa',
      semantics: '#bfa4fa',
      methods: '#12cc8e',
      cognition: '#f59e0b',
      programming: '#f69999',
      language: '#06c3e3',
      other: '#acb0ba'
    };
    const palette = document.body.classList.contains('dark') ? darkColors : colors;
    return palette[category] || palette.other;
  }

  function applyThematicColors(tags) {
    tags.forEach(tag => {
      const color = getCategoryColor(tag.category);
      tag.element.style.setProperty('color', color, 'important');
      tag.element.style.transition = 'color 6s cubic-bezier(0.85, 0, 0.15, 1) 1s';
    });
  }

  function calculateCentrality(tags) {
    // Calculate degree centrality (will be updated with actual connections)
    tags.forEach(tag => {
      tag.centrality = 0;
    });
  }

  /**
   * Fetch actual tag co-occurrence data from the search index
   * Returns a Map where key is "tag1|tag2" and value is co-occurrence count
   */
  async function fetchTagCooccurrences(tags) {
    try {
      // Requested once per page through getSearchIndex() (see
      // layouts/partials/custom_head.html). A page cached from before that
      // function existed fetches the index directly instead.
      const searchIndex = await (typeof window.getSearchIndex === 'function'
        ? window.getSearchIndex()
        : fetch('/index.json').then(response => response.json()));
      // Debug: Show sample of tag data from index
      if (searchIndex.length > 0) {
        const samplePage = searchIndex[0];
      }
      // Collect all unique tags from index to see what's available
      const allIndexTags = new Set();
      searchIndex.forEach(page => {
        if (page.tags && Array.isArray(page.tags)) {
          page.tags.forEach(tag => allIndexTags.add(tag.toLowerCase()));
        }
      });
      if (allIndexTags.has('dutch')) {
      }
      // Show all tags containing 'eeg' or 'event' or 'electro'
      const eegRelated = Array.from(allIndexTags).filter(t => 
        t.includes('eeg') || t.includes('event') || t.includes('electro') || t.includes('erp'));
      if (eegRelated.length > 0) {
      }
      const cooccurrenceMap = new Map();
      // Count how many pages each pair of tags appears on together
      searchIndex.forEach(page => {
        if (!page.tags || !Array.isArray(page.tags) || page.tags.length < 2) return;
        // Normalize tag names for matching
        const pageTags = page.tags.map(t => t.toLowerCase().trim());
        // Check all pairs of tags on this page
        for (let i = 0; i < pageTags.length; i++) {
          for (let j = i + 1; j < pageTags.length; j++) {
            const tag1 = pageTags[i];
            const tag2 = pageTags[j];
            // Create consistent key (alphabetically sorted)
            const key = tag1 < tag2 ? `${tag1}|${tag2}` : `${tag2}|${tag1}`;
            // Increment co-occurrence count
            cooccurrenceMap.set(key, (cooccurrenceMap.get(key) || 0) + 1);
          }
        }
      });
      // Debug: Check for Dutch in co-occurrence data
      const dutchPairs = Array.from(cooccurrenceMap.entries()).filter(([key]) => key.includes('dutch'));
      if (dutchPairs.length > 0) {
      }
      // Log some examples for debugging
      if (cooccurrenceMap.size > 0) {
        const examples = Array.from(cooccurrenceMap.entries()).slice(0, 10);
      }
      return cooccurrenceMap;
    } catch (error) {
      console.error('Error fetching tag co-occurrences:', error);
      throw error;
    }
  }

  /**
   * Get actual co-occurrence count for two tags from the fetched data
   */
  function getActualCooccurrence(tag1Name, tag2Name) {
    if (!tagCooccurrenceData) return 0;
    const name1 = tag1Name.toLowerCase().trim();
    const name2 = tag2Name.toLowerCase().trim();
    const key = name1 < name2 ? `${name1}|${name2}` : `${name2}|${name1}`;
    const count = tagCooccurrenceData.get(key) || 0;
    // Debug logging for specific tags
    if (name1 === 'dutch' || name2 === 'dutch') {
    }
    if (name1.includes('eeg') || name2.includes('eeg') || 
        name1.includes('event') || name2.includes('event') ||
        name1.includes('electro') || name2.includes('electro')) {
    }
    return count;
  }

  function calculateCooccurrences(tags) {
    const cooccurrences = [];

    // Define explicit connection rules ONLY for tags that don't appear in content
    // Rely on organic co-occurrence for everything else
    const explicitRules = [
      // CSS doesn't appear in index.json, so add essential web dev connections
      { tag1: 'css', tag2: 'html', strength: 0.90 },
      { tag1: 'css', tag2: 'programming', strength: 0.75 },
      { tag1: 'css', tag2: 'software', strength: 0.70 }
    ];

    // Define blocked connections (pairs that should never connect)
    const blockedConnections = [
      { pattern1: 'word recognition', pattern2: 'cognit' }, // Block word recognition ↔ anything with 'cognit'
      { pattern1: 'eeg', pattern2: 'audio processing' },
      { pattern1: 'eeg', pattern2: 'audio' }
    ];

    // Helper function to check if a connection is blocked
    function isBlocked(name1, name2) {
      const n1 = name1.toLowerCase();
      const n2 = name2.toLowerCase();
      return blockedConnections.some(block => {
        const matches1 = (n1.includes(block.pattern1.toLowerCase()) && n2.includes(block.pattern2.toLowerCase()));
        const matches2 = (n2.includes(block.pattern1.toLowerCase()) && n1.includes(block.pattern2.toLowerCase()));
        return matches1 || matches2;
      });
    }

    for (let i = 0; i < tags.length; i++) {
      for (let j = i + 1; j < tags.length; j++) {
        const tag1 = tags[i];
        const tag2 = tags[j];
        // Check if this connection is blocked
        if (isBlocked(tag1.name, tag2.name)) {
          continue; // Skip this pair entirely
        }
        // Check for explicit rules first
        const explicitRule = explicitRules.find(rule => {
          const n1 = tag1.name.toLowerCase();
          const n2 = tag2.name.toLowerCase();
          return (n1 === rule.tag1 && n2 === rule.tag2) || (n1 === rule.tag2 && n2 === rule.tag1);
        });
        if (explicitRule) {
          // Use explicit rule strength directly
          cooccurrences.push({
            source: tag1,
            target: tag2,
            strength: explicitRule.strength,
            actualCooccurrence: 0,
            explicit: true,
            factors: {
              cooccurrence: 0,
              frequency: 0,
              popularity: 0,
              category: 0,
              semantic: 0,
              explicit: explicitRule.strength
            }
          });
          continue; // Skip normal calculation for explicit rules
        }
        // Multiple factors contribute to relationship strength:
        // 0. ACTUAL CO-OCCURRENCE (most important - real data from content)
        const actualCooccurrence = getActualCooccurrence(tag1.name, tag2.name);
        // Improved normalization: more generous to show organic connections
        // 1 page = 0.6, 2 pages = 0.75, 3 pages = 0.85, 4+ pages = 0.95-1.0
        const cooccurrenceFactor = actualCooccurrence > 0 
          ? Math.min(0.6 + (actualCooccurrence - 1) * 0.15, 1.0)
          : 0;
        // 1. Frequency similarity (tags with similar counts likely appear together)
        const maxCount = Math.max(tag1.count, tag2.count);
        const minCount = Math.min(tag1.count, tag2.count);
        const frequencyRatio = minCount / maxCount;
        // 2. Absolute frequency (popular tags are more likely to co-occur)
        const popularityFactor = Math.min((minCount / 10), 1); // Cap at 10 posts
        // 3. Category affinity (same category = likely related)
        const sameCategoryBonus = tag1.category === tag2.category ? 0.25 : 0;
        const relatedCategoryBonus = areRelatedCategories(tag1.category, tag2.category) ? 0.12 : 0;
        // 4. Semantic similarity from enhanced heuristics (linguistic patterns)
        const semanticSimilarity = getConceptNetSimilarity(tag1.name, tag2.name);
        // Combined strength with weighted factors
        // ACTUAL CO-OCCURRENCE is PRIMARY signal (90% weight when present)
        // Semantic similarity and other factors are minimal when co-occurrence exists
        const strength = actualCooccurrence > 0
          ? ( // When tags actually co-occur on pages (high confidence - USE REAL DATA)
              cooccurrenceFactor * 0.90 +      // Actual co-occurrence (DOMINANT - organic data)
              semanticSimilarity * 0.05 +       // Semantic similarity (minimal boost)
              frequencyRatio * 0.02 +           // Frequency similarity
              popularityFactor * 0.01 +         // Absolute popularity
              sameCategoryBonus * 0.01 +        // Same category
              relatedCategoryBonus * 0.01       // Related category
            )
          : ( // When no co-occurrence (rely on heuristics as fallback - BOOST for isolated tags)
              frequencyRatio * 0.10 +           // Frequency similarity (increased)
              popularityFactor * 0.10 +         // Absolute popularity (increased)
              sameCategoryBonus * 0.30 +        // Same category (increased)
              relatedCategoryBonus * 0.15 +     // Related category (increased)
              semanticSimilarity * 0.85         // Semantic similarity (DOMINANT for non-cooccurring)
            );

        // Only include if above threshold
        if (strength >= THRESHOLD) {
          cooccurrences.push({
            source: tag1,
            target: tag2,
            strength: Math.min(strength, 1.0), // Cap at 1.0
            actualCooccurrence: actualCooccurrence,
            factors: {
              cooccurrence: cooccurrenceFactor,
              frequency: frequencyRatio,
              popularity: popularityFactor,
              category: sameCategoryBonus + relatedCategoryBonus,
              semantic: semanticSimilarity
            }
          });
          // Debug Dutch connections
          if (tag1.name.toLowerCase() === 'dutch' || tag2.name.toLowerCase() === 'dutch') {
          }
        } else if (tag1.name.toLowerCase() === 'dutch' || tag2.name.toLowerCase() === 'dutch') {
          // Log when Dutch pairs don't meet threshold
        }
      }
    }

    // Update centrality based on actual connections
    tags.forEach(tag => tag.centrality = 0);
    cooccurrences.forEach(conn => {
      conn.source.centrality++;
      conn.target.centrality++;
    });

    // Log statistics about connection types
    const explicitConnections = cooccurrences.filter(c => c.explicit);
    const cooccurrenceBasedConnections = cooccurrences.filter(c => c.actualCooccurrence > 0 && !c.explicit);
    const heuristicConnections = cooccurrences.filter(c => c.actualCooccurrence === 0 && !c.explicit);
    // Log strength distribution
    if (cooccurrences.length > 0) {
      const strengths = cooccurrences.map(c => c.strength).sort((a, b) => b - a);
    } else {
      console.warn('No connections found! Check threshold and data.');
    }
    // Log specific examples requested by user
    const exampleTags = [
      { tag: 'Dutch', expectedConnections: ['conceptual modality switch', 'modality exclusivity norms', 'language', 'stimuli'] },
      { tag: 'CSS', expectedConnections: ['HTML', 'programming', 'software', 'data dashboard'] }
    ];
    exampleTags.forEach(({ tag, expectedConnections }) => {
      const tagObj = tags.find(t => t.name.toLowerCase() === tag.toLowerCase());
      if (tagObj) {
        const connections = cooccurrences.filter(c => 
          c.source.name.toLowerCase() === tag.toLowerCase() || 
          c.target.name.toLowerCase() === tag.toLowerCase()
        );
        connections.forEach(conn => {
          const otherTag = conn.source.name.toLowerCase() === tag.toLowerCase() ? conn.target.name : conn.source.name;
          const isExpected = expectedConnections.some(e => e.toLowerCase() === otherTag.toLowerCase());
          const sourceType = conn.explicit ? 'EXPLICIT RULE' : (conn.actualCooccurrence > 0 ? `co-occurrence: ${conn.actualCooccurrence} pages` : 'heuristics');
        });
      } else {
      }
    });
    // Normalize centrality
    const maxCentrality = Math.max(...tags.map(t => t.centrality), 1);
    tags.forEach(tag => {
      tag.centralityNorm = tag.centrality / maxCentrality;
      // Remove any hub tag styling
      tag.element.style.textDecoration = '';
      tag.element.removeAttribute('title');
    });

    // Sort by strength and limit to prevent clutter (increased limits)
    const maxConnections = Math.max(50, tags.length * 3);
    return cooccurrences
      .sort((a, b) => b.strength - a.strength)
      .slice(0, maxConnections);
  }

  function areRelatedCategories(cat1, cat2) {
    const related = {
      'syntax': ['semantics', 'language'],
      'semantics': ['syntax', 'language', 'cognition'],
      'methods': ['programming'],
      'cognition': ['semantics', 'language'],
      'programming': ['methods'],
      'language': ['syntax', 'semantics', 'cognition']
    };
    return related[cat1]?.includes(cat2) || related[cat2]?.includes(cat1);
  }

  /**
   * Enhanced semantic similarity using multiple linguistic heuristics
   * Combines string matching, morphological patterns, and domain knowledge
   */
  function getConceptNetSimilarity(name1, name2) {
    const words1 = name1.toLowerCase().split(/[-\s]+/);
    const words2 = name2.toLowerCase().split(/[-\s]+/);
    let maxSimilarity = 0;
    // 1. Exact word matches (strongest signal)
    // Allow single-letter matches for important tags like "R"
    const sharedWords = words1.filter(w => words2.includes(w) && (w.length > 2 || w === 'r' || w === 's'));
    if (sharedWords.length > 0) {
      maxSimilarity = Math.max(maxSimilarity, 0.4 + (sharedWords.length * 0.15));
    }
    // 2. Morphological relatedness (linguistic stems)
    const stems = {
      'linguistic': ['language', 'linguistics', 'linguist'],
      'semantic': ['semantics', 'meaning', 'lexical', 'lexicon'],
      'syntax': ['syntactic', 'grammar', 'grammatical'],
      'cognit': ['cognitive', 'cognition', 'mental'],
      'experiment': ['experimental', 'study', 'trial'],
      'statistic': ['statistical', 'stats', 'analysis'],
      'psycho': ['psychology', 'psychological', 'psycholinguistics'],
      'neuro': ['neuroscience', 'neurological', 'brain'],
      'process': ['processing', 'processor'],
      'learn': ['learning', 'learner', 'acquisition'],
      'visual': ['vision', 'sight', 'perception'],
      'modality': ['modal', 'mode', 'sensory'],
      'concept': ['conceptual', 'notion'],
      'research': ['study', 'investigation', 'analysis'],
      'method': ['methodology', 'technique', 'approach'],
      'model': ['modeling', 'simulation'],
      'language': ['linguistic', 'bilingual', 'multilingual'],
      'word': ['lexical', 'vocabulary', 'lexicon'],
      'recogni': ['recognition', 'recognize'],
      'read': ['reading', 'reader'],
      'comprehens': ['understanding', 'processing', 'comprehension'],
      'product': ['production', 'generating'],
      'cross': ['inter', 'multi', 'trans'],
      'data': ['dataset', 'corpus', 'corpora'],
      'visual': ['visualisation', 'visualization', 'plotting'],
      'norw': ['norwegian', 'norway'],
      'dutch': ['netherlands', 'holland']
    };
    for (const [stem, related] of Object.entries(stems)) {
      const has1 = words1.some(w => w.includes(stem) || related.some(r => w.includes(r)));
      const has2 = words2.some(w => w.includes(stem) || related.some(r => w.includes(r)));
      if (has1 && has2) {
        maxSimilarity = Math.max(maxSimilarity, 0.35);
      }
    }
    // 3. Substring containment (compound words)
    for (const w1 of words1) {
      for (const w2 of words2) {
        if (w1.length >= 4 && w2.length >= 4) {
          if (w1.includes(w2) || w2.includes(w1)) {
            maxSimilarity = Math.max(maxSimilarity, 0.30);
          }
          // Shared prefix (at least 5 chars for specificity)
          if (w1.length >= 5 && w2.length >= 5) {
            let sharedPrefix = 0;
            for (let i = 0; i < Math.min(w1.length, w2.length); i++) {
              if (w1[i] === w2[i]) sharedPrefix++;
              else break;
            }
            if (sharedPrefix >= 5) {
              maxSimilarity = Math.max(maxSimilarity, 0.25);
            }
          }
        }
      }
    }
    // 4. Domain-specific co-occurrence patterns
    const domainPairs = [
      // R ecosystem
      ['r', 'lme4'], ['r', 'lmertest'], ['r', 'brms'],
      ['r', 'statistics'], ['r', 'statistical'], ['r', 'regression'],
      ['r', 'data'], ['r', 'analysis'], ['r', 'modeling'], ['r', 'model'],
      ['r', 'mixed'], ['r', 'linear'], ['r', 'plotting'], ['r', 'visualization'],
      ['r', 'sjplot'], ['r', 'simr'], ['r', 'papaja'], ['r', 'programming'],
      // Python ecosystem
      ['python', 'programming'], ['python', 'data'], ['python', 'analysis'],
      // JavaScript
      ['javascript', 'jsPsych'], ['javascript', 'programming'],
      // EEG/neuroscience
      ['eeg', 'erps'], ['eeg', 'electrodes'], ['eeg', 'impedance'],
      ['eeg', 'brain'], ['eeg', 'neuroscience'], ['eeg', 'cognition'],
      ['eeg', 'cognitive'], ['eeg', 'experiment'], ['eeg', 'methods'],
      ['eeg', 'research methods'], ['eeg', 'language'], ['eeg', 'processing'],
      ['erps', 'brain'], ['erps', 'cognition'], ['erps', 'experiment'],
      // Linguistics
      ['semantic', 'lexical'], ['semantic', 'meaning'], ['semantic', 'conceptual'],
      ['semantic', 'language'], ['semantic', 'linguistic'],
      ['syntax', 'grammar'], ['syntax', 'parsing'], ['syntax', 'language'],
      ['syntax', 'linguistic'], ['syntax', 'psycholinguistics'],
      ['syntax', 'processing'], ['syntax', 'sentence'],
      ['psycholinguistics', 'language'], ['psycholinguistics', 'linguistic'],
      ['psycholinguistics', 'cognition'], ['psycholinguistics', 'psychology'],
      ['psycholinguistics', 'word'], ['psycholinguistics', 'semantic'],
      // Word/reading processes
      ['word', 'lexical'], ['word', 'reading'], ['word', 'language'],
      ['word recognition', 'reading'], ['word recognition', 'lexical'],
      ['word recognition', 'language'], ['word recognition', 'psycholinguistics'],
      ['word recognition', 'lexical decision'], ['word recognition', 'cognition'],
      ['word recognition', 'cognitive'], ['word recognition', 'experiment'],
      ['word recognition', 'processing'], ['reading', 'language'],
      ['reading', 'comprehension'], ['reading', 'cognition'],
      ['lexical', 'semantic'], ['lexical', 'word'],
      ['lexical decision', 'semantic decision'], ['lexical decision', 'word'],
      ['lexical decision', 'experiment'], ['lexical decision', 'cognition'],
      // Language names & linguistics
      ['norwegian', 'language'], ['norwegian', 'linguistic'], ['norwegian', 'bilingual'],
      ['norwegian', 'multilingual'], ['norwegian', 'second language'],
      ['dutch', 'language'], ['dutch', 'linguistic'], ['dutch', 'bilingual'],
      ['dutch', 'psycholinguistics'], ['dutch', 'word'], ['dutch', 'reading'],
      ['english', 'language'], ['english', 'linguistic'], ['english', 'bilingual'],
      ['spanish', 'language'], ['spanish', 'linguistic'], ['spanish', 'bilingual'],
      ['creole', 'language'], ['creole', 'linguistic'],
      // Bilingualism
      ['bilingual', 'multilingual'], ['bilingual', 'second language'],
      ['bilingual', 'language'], ['multilingual', 'language'],
      ['language learning', 'language'], ['language', 'speech'],
      // Experimental methods
      ['experiment', 'stimuli'], ['experiment', 'trial'], ['experiment', 'study'],
      ['lme4', 'linear mixed-effects models'],
      ['lme4', 'mixed'], ['lmertest', 'lme4'],
      // Statistics
      ['statistical', 'regression'], ['statistical', 'analysis'],
      ['statistics', 'analysis'], ['statistics', 'data'],
      // Open science
      ['open science', 'open data'], ['open science', 'reproducibility'],
      ['open science', 'replication'],
      // Data visualization and dashboards
      ['visualisation', 'visualization'], ['visualisation', 'plotting'],
      ['visualisation', 'data'], ['visualisation', 'dashboard'],
      ['visualisation', 'research methods'], ['visualisation', 'data presentation'],
      ['visualization', 'plotting'], ['visualization', 'data'],
      ['visualization', 'dashboard'], ['visualization', 'research methods'],
      ['data dashboard', 'dashboard'], ['data dashboard', 'visualization'],
      ['data dashboard', 'visualisation'], ['data dashboard', 'data'],
      ['data dashboard', 'data presentation'], ['dashboard', 'data'],
      ['plotting', 'data'], ['plotting', 'graph'],
      // Data processing
      ['preprocessing', 'data'], 
      ['data', 'analysis'], ['data', 'statistics'],
      ['data presentation', 'data'], ['data presentation', 'research'],
      // Corpora
      ['corpus', 'corpora'], ['language', 'linguistic']
    ];
    for (const [term1, term2] of domainPairs) {
      const n1 = name1.toLowerCase();
      const n2 = name2.toLowerCase();
      if ((n1.includes(term1) && n2.includes(term2)) || 
          (n1.includes(term2) && n2.includes(term1))) {
        maxSimilarity = Math.max(maxSimilarity, 0.40);
      }
    }
    return Math.min(maxSimilarity, 1.0);
  }

  // Add tag hover highlighting
  function setupTagHoverEffects(tags, cooccurrences) {
    // Store original styles to restore on mouseleave
    tags.forEach(tag => {
      // Save original inline cssText to restore later
      tag.originalCssText = tag.element.style.cssText;
    });
    // PRE-CACHE: Build connection lookup for each tag (huge performance boost)
    const tagConnectionsMap = new Map();
    tags.forEach(tag => {
      const connectedTags = new Map(); // tag name -> connection strength
      cooccurrences.forEach(conn => {
        if (conn.source.name === tag.name) {
          connectedTags.set(conn.target.name, conn.strength);
        } else if (conn.target.name === tag.name) {
          connectedTags.set(conn.source.name, conn.strength);
        }
      });
      tagConnectionsMap.set(tag.name, {
        connectedTags: connectedTags,
        categoryColor: getCategoryColor(tag.category)
      });
    });
    // Pre-cache category colors for all tags
    tags.forEach(tag => {
      tag.cachedColor = getCategoryColor(tag.category);
    });
    tags.forEach(tag => {
      // Verify element is hoverable
      if (!tag.element) {
        console.error(`Tag ${tag.name} has no element!`);
        return;
      }
      tag.element.addEventListener('mouseenter', () => {
        // Get connection data for this tag
        const hoveredTagData = tagConnectionsMap.get(tag.name);
        if (!hoveredTagData) {
          console.error(`No hover data found for tag: ${tag.name}`);
          return;
        }
        // Apply styles to hovered tag using individual properties to preserve existing styles
        tag.element.style.setProperty('color', tag.cachedColor, 'important');
        tag.element.style.setProperty('outline', `2px solid ${tag.cachedColor}`, 'important');
        tag.element.style.setProperty('outline-offset', '2px', 'important');
        tag.element.style.setProperty('border-radius', '0.3em', 'important');
        tag.element.style.setProperty('background-color', `${tag.cachedColor}15`, 'important');
        tag.element.style.setProperty('text-shadow', `0 0 12px ${tag.cachedColor}60`, 'important');
        tag.element.style.setProperty('opacity', '1', 'important');
        tag.element.style.setProperty('transform', 'scale(1.2)', 'important');
        // Then update other tags
        let highlightedCount = 0;
        tags.forEach(t => {
          if (t.name === tag.name) {
            // Already applied above
          } else if (hoveredTagData.connectedTags.has(t.name)) {
            // Connected tags - apply visible highlighting with dashed outline, no background
            highlightedCount++;
            t.element.style.setProperty('color', t.cachedColor, 'important');
            t.element.style.setProperty('outline', `1.5px dashed ${t.cachedColor}`, 'important');
            t.element.style.setProperty('outline-offset', '2px', 'important');
            t.element.style.setProperty('border-radius', '0.3em', 'important');
            t.element.style.setProperty('background-color', 'transparent', 'important');
            t.element.style.setProperty('text-shadow', `0 0 8px ${t.cachedColor}40`, 'important');
            t.element.style.setProperty('opacity', '1', 'important');
          } else {
            // Unconnected tags - dim significantly. In dark theme, blending even the
            // lightened dark-theme colours (see getCategoryColor) down to low opacity
            // against the dark page background still crushes contrast - e.g. 0.6 only
            // reached ~3:1, which fails WCAG AA (4.5:1) for the small-font-size tags in
            // this cloud, since 3:1 is only sufficient for large text. 0.8 keeps every
            // category >=4.5:1 (verified with the WCAG relative-luminance formula) while
            // still visibly de-emphasising unconnected tags. Light theme's background
            // makes 0.2 acceptable there, so it's left unchanged.
            t.element.style.opacity = document.body.classList.contains('dark') ? '0.8' : '0.2';
          }
        });
      });
      tag.element.addEventListener('mouseleave', () => {
        // Reset all tags by removing only hover-specific properties
        tags.forEach(t => {
          // Remove hover effects but keep thematic color
          t.element.style.removeProperty('outline');
          t.element.style.removeProperty('outline-offset');
          t.element.style.removeProperty('border-radius');
          t.element.style.removeProperty('background-color');
          t.element.style.removeProperty('text-shadow');
          t.element.style.removeProperty('transform');
          t.element.style.opacity = '';
          // Ensure thematic color persists with important flag
          const color = getCategoryColor(t.category);
          t.element.style.setProperty('color', color, 'important');
        });
      });
    });
  }

  // The site's theme switcher (academic.js renderThemeVariation) toggles body.dark
  // live, without a page reload. getCategoryColor() reads that class, so without this
  // observer, tags coloured at initial load would keep the light-theme palette (or vice
  // versa) after switching theme - reintroducing the exact low-contrast issue this file
  // fixes for the initial-load case.
  let lastIsDarkTheme = document.body.classList.contains('dark');
  const themeObserver = new MutationObserver(() => {
    const isDarkTheme = document.body.classList.contains('dark');
    if (isDarkTheme === lastIsDarkTheme) return;
    // Recorded even before the network is drawn, which now waits until the
    // visitor nears the tag cloud, so that a later switch is not mistaken for
    // no change.
    lastIsDarkTheme = isDarkTheme;
    if (tags.length === 0) return;
    tags.forEach(tag => { tag.cachedColor = getCategoryColor(tag.category); });
    applyThematicColors(tags);
  });
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // The network reads /index.json and the tag cloud sits at the foot of the
  // home page, so it is drawn only once a visitor comes within
  // about a screen of it, and not at all on a visit that never gets that far.
  // Waiting for "load" as well keeps the layout stable when the tags are measured.
  function initWhenNear() {
    const section = document.getElementById('tags');
    if (!section || !('IntersectionObserver' in window)) {
      initTagNetwork();
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        initTagNetwork();
      }
    }, { rootMargin: '1000px 0px' });
    observer.observe(section);
  }

  if (document.readyState === 'complete') {
    initWhenNear();
  } else {
    window.addEventListener('load', initWhenNear);
  }
})();
