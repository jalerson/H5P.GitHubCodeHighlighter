/* global CodeMirror */
var H5P = H5P || {};

/**
 * H5P.GitHubCodeHighlighter
 *
 * Fetches a source file directly from a public GitHub URL, renders it with
 * syntax highlighting via CodeMirror (H5P-CodeMirror), and optionally shows
 * an "Open in GitHub Codespaces" button pointing to a template repository.
 */
H5P.GitHubCodeHighlighter = (function ($, EventDispatcher) {
  'use strict';

  const BADGE_URL = 'https://github.com/codespaces/badge.svg';
  const CODESPACES_BASE_URL = 'https://codespaces.new/';
  const RAW_BASE_URL = 'https://raw.githubusercontent.com/';
  const GITHUB_BASE_URL = 'https://github.com/';
  const SEGMENT_PATTERN = /^[A-Za-z0-9_.-]+$/;
  const COPY_FEEDBACK_MS = 2000;

  const DEFAULTS = {
    codeUrl: '',
    codespacesRepoUrl: '',
    display: {
      buttonPosition: 'below',
      theme: 'default',
      maxHeight: 0,
      lineNumbers: true,
      lineWrapping: true,
      foldGutter: true,
      tabSize: 2,
      highlightLines: '',
      language: ''
    },
    l10n: {
      openCodespacesLabel: 'Open in GitHub Codespaces',
      newTabNotice: '(opens in a new tab)',
      viewOnGitHubLabel: 'View on GitHub',
      copyLabel: 'Copy',
      copiedLabel: 'Copied!',
      copyErrorLabel: 'Could not copy',
      loadingLabel: 'Loading code from GitHub...',
      loadErrorLabel: 'Could not load code from GitHub.',
      invalidUrlLabel: 'Invalid GitHub code URL.'
    }
  };

  /**
   * Decodes HTML entities that H5P's backend may apply to text fields.
   *
   * @param {string} value
   * @returns {string}
   */
  function decodeHtmlEntities(value) {
    if (typeof value !== 'string') {
      return '';
    }
    return value
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#0*39;/g, '\'')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&');
  }

  /**
   * Safely decodes a single URL path segment and rejects dot traversal segments.
   *
   * @param {string} segment
   * @returns {string|null}
   */
  function decodePathSegment(segment) {
    try {
      const decoded = decodeURIComponent(segment);
      if (!decoded || decoded === '.' || decoded === '..' || decoded.indexOf('/') !== -1 || decoded.indexOf('\\') !== -1) {
        return null;
      }
      return decoded;
    }
    catch (_error) {
      return null;
    }
  }

  /**
   * Validates owner/repo identifiers.
   *
   * @param {string} value
   * @returns {boolean}
   */
  function isValidGitHubName(value) {
    return Boolean(value) && value !== '.' && value !== '..' && SEGMENT_PATTERN.test(value);
  }

  /**
   * Parses a GitHub line anchor such as #L21, #L21-L22, or #L21C4-L25C10
   * into the range syntax expected by CodeMirror.H5P.highlightLines.
   *
   * @param {string} hash
   * @returns {string}
   */
  function parseGitHubLineAnchor(hash) {
    if (typeof hash !== 'string') {
      return '';
    }
    const match = hash.trim().match(/^#?L([1-9]\d*)(?:C\d+)?(?:-L([1-9]\d*)(?:C\d+)?)?$/i);
    if (!match) {
      return '';
    }
    const start = parseInt(match[1], 10);
    if (!match[2]) {
      return String(start);
    }
    const end = parseInt(match[2], 10);
    return start <= end ? start + '-' + end : end + '-' + start;
  }

  /**
   * Checks whether the raw URL path contains dot-segments before URL normalization.
   *
   * @param {string} rawUrl
   * @returns {boolean}
   */
  function hasRawDotSegments(rawUrl) {
    const pathPart = rawUrl.replace(/^https:\/\/[^/?#]+/i, '').split(/[?#]/)[0];
    return /(?:^|\/)\.\.?(?:\/|$)/.test(pathPart);
  }

  /**
   * Parses a public GitHub file URL (github.com/.../blob/..., github.com/.../raw/...,
   * or raw.githubusercontent.com/...) into raw fetch URL, canonical GitHub view URL,
   * file metadata, and line highlight anchor.
   *
   * @param {string} input
   * @returns {object|null}
   */
  function parseGitHubCodeUrl(input) {
    const trimmed = decodeHtmlEntities(input || '').trim();
    if (!trimmed || hasRawDotSegments(trimmed)) {
      return null;
    }

    let url;
    try {
      url = new URL(trimmed);
    }
    catch (_error) {
      return null;
    }

    if (url.protocol !== 'https:') {
      return null;
    }

    const host = url.hostname.toLowerCase();
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments.length < 4) {
      return null;
    }

    const owner = segments[0];
    const repo = segments[1];
    if (!isValidGitHubName(owner) || !isValidGitHubName(repo)) {
      return null;
    }

    let rawParts;
    let blobParts;

    if (host === 'github.com' || host === 'www.github.com') {
      const mode = segments[2];
      if ((mode !== 'blob' && mode !== 'raw') || segments.length < 5) {
        return null;
      }
      const rest = segments.slice(3);
      rawParts = rest;
      if (mode === 'raw' && rest[0] === 'refs' && (rest[1] === 'heads' || rest[1] === 'tags') && rest.length >= 4) {
        blobParts = rest.slice(2);
      }
      else {
        blobParts = rest;
      }
    }
    else if (host === 'raw.githubusercontent.com') {
      const rest = segments.slice(2);
      if (rest.length < 2) {
        return null;
      }
      rawParts = rest;
      if (rest[0] === 'refs' && (rest[1] === 'heads' || rest[1] === 'tags')) {
        if (rest.length < 4) {
          return null;
        }
        blobParts = rest.slice(2);
      }
      else {
        blobParts = rest;
      }
    }
    else {
      return null;
    }

    const decodedBlobParts = [];
    for (let i = 0; i < rawParts.length; i++) {
      if (decodePathSegment(rawParts[i]) === null) {
        return null;
      }
    }
    for (let i = 0; i < blobParts.length; i++) {
      const decoded = decodePathSegment(blobParts[i]);
      if (decoded === null) {
        return null;
      }
      decodedBlobParts.push(decoded);
    }

    const anchorHighlightLines = parseGitHubLineAnchor(url.hash);
    const canonicalHash = anchorHighlightLines ? url.hash : '';
    const rawPath = rawParts.join('/');
    const blobPath = blobParts.join('/');
    const fileName = decodedBlobParts[decodedBlobParts.length - 1];
    const filePath = decodedBlobParts.length > 1 ? decodedBlobParts.slice(1).join('/') : fileName;

    return {
      owner: owner,
      repo: repo,
      repository: owner + '/' + repo,
      fileName: fileName,
      filePath: filePath,
      rawUrl: RAW_BASE_URL + owner + '/' + repo + '/' + rawPath,
      viewUrl: GITHUB_BASE_URL + owner + '/' + repo + '/blob/' + blobPath + canonicalHash,
      anchorHighlightLines: anchorHighlightLines
    };
  }

  /**
   * Combines line highlight specifications from a GitHub URL anchor and
   * the manual highlightLines parameter.
   *
   * @param {string} anchorLines
   * @param {string} customLines
   * @returns {string}
   */
  function mergeHighlightLines(anchorLines, customLines) {
    const seen = Object.create(null);
    const result = [];
    const sources = [anchorLines || '', decodeHtmlEntities(customLines || '')];

    for (let s = 0; s < sources.length; s++) {
      const parts = sources[s].split(',');
      for (let i = 0; i < parts.length; i++) {
        const token = parts[i].trim();
        if (/^[1-9]\d*(?:-[1-9]\d*)?$/.test(token) && !seen[token]) {
          seen[token] = true;
          result.push(token);
        }
      }
    }

    return result.join(',');
  }

  /**
   * Builds a https://codespaces.new/<owner>/<repo>[/tree/<branch>]?quickstart=1 URL
   * from an optional GitHub repository URL. Returns null when empty or invalid.
   *
   * @param {string} repoUrl
   * @returns {string|null}
   */
  function buildCodespacesUrl(repoUrl) {
    const trimmed = decodeHtmlEntities(repoUrl || '').trim();
    if (!trimmed || hasRawDotSegments(trimmed)) {
      return null;
    }

    let url;
    try {
      url = new URL(trimmed);
    }
    catch (_error) {
      return null;
    }

    if (url.protocol !== 'https:') {
      return null;
    }

    const host = url.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com') {
      return null;
    }

    const segments = url.pathname.split('/').filter(Boolean);
    if (segments.length < 2) {
      return null;
    }

    const owner = segments[0];
    const repo = segments[1].replace(/\.git$/i, '');
    if (!isValidGitHubName(owner) || !isValidGitHubName(repo)) {
      return null;
    }

    let target = CODESPACES_BASE_URL + owner + '/' + repo;

    if (segments.length > 2) {
      if (segments[2] !== 'tree' || segments.length < 4) {
        return null;
      }
      const branchParts = [];
      for (let i = 3; i < segments.length; i++) {
        const decoded = decodePathSegment(segments[i]);
        if (decoded === null) {
          return null;
        }
        branchParts.push(encodeURIComponent(decoded));
      }
      target += '/tree/' + branchParts.join('/');
    }

    return target + '?quickstart=1';
  }

  /**
   * Resolves a CodeMirror mode info object from an optional manual override
   * or automatically from the file name.
   *
   * @param {string} languageOverride
   * @param {string} fileName
   * @param {object} [cm] CodeMirror global (injectable for tests)
   * @returns {object|null}
   */
  function resolveLanguageMode(languageOverride, fileName, cm) {
    const mirror = cm || (typeof CodeMirror !== 'undefined' ? CodeMirror : null);
    if (!mirror) {
      return null;
    }

    const override = decodeHtmlEntities(languageOverride || '').trim();
    if (override) {
      if (typeof mirror.findModeByName === 'function') {
        const byName = mirror.findModeByName(override);
        if (byName) {
          return byName;
        }
      }
      if (typeof mirror.findModeByMIME === 'function') {
        const byMime = mirror.findModeByMIME(override);
        if (byMime) {
          return byMime;
        }
      }
      if (typeof mirror.findModeByExtension === 'function') {
        const byExt = mirror.findModeByExtension(override.replace(/^\./, ''));
        if (byExt) {
          return byExt;
        }
      }
      if (Array.isArray(mirror.modeInfo)) {
        const lower = override.toLowerCase();
        for (let i = 0; i < mirror.modeInfo.length; i++) {
          const info = mirror.modeInfo[i];
          if (
            (info.name && info.name.toLowerCase() === lower) ||
            (info.mode && info.mode.toLowerCase() === lower) ||
            (info.mime && info.mime.toLowerCase() === lower) ||
            (Array.isArray(info.ext) && info.ext.indexOf(lower.replace(/^\./, '')) !== -1) ||
            (Array.isArray(info.alias) && info.alias.some(function (a) { return a.toLowerCase() === lower; }))
          ) {
            return info;
          }
        }
      }
      return null;
    }

    if (fileName && typeof mirror.findModeByFileName === 'function') {
      return mirror.findModeByFileName(fileName) || null;
    }

    return null;
  }

  /**
   * Strips a single trailing line ending for display so CodeMirror does not
   * render a phantom blank line at the bottom (matching GitHub's viewer).
   *
   * @param {string} source
   * @returns {string}
   */
  function stripSingleTrailingNewline(source) {
    if (typeof source !== 'string') {
      return '';
    }
    return source.replace(/\r?\n$/, '');
  }

  /**
   * Copies text to the clipboard, falling back to a temporary textarea when
   * navigator.clipboard is unavailable or blocked inside an H5P iframe.
   *
   * @param {string} text
   * @returns {Promise<boolean>}
   */
  function copyTextToClipboard(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return fallbackCopy(text); }
      );
    }
    return Promise.resolve(fallbackCopy(text));
  }

  /**
   * @param {string} text
   * @returns {boolean}
   */
  function fallbackCopy(text) {
    if (typeof document === 'undefined' || !document.body) {
      return false;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();

    let copied = false;
    try {
      copied = document.execCommand('copy');
    }
    catch (_error) {
      copied = false;
    }

    document.body.removeChild(textarea);
    return copied;
  }

  /**
   * Clamps tab size to CodeMirror's supported integer range (1..8).
   *
   * @param {number} value
   * @returns {number}
   */
  function normalizeTabSize(value) {
    const parsed = parseInt(value, 10);
    if (isNaN(parsed)) {
      return DEFAULTS.display.tabSize;
    }
    return Math.min(8, Math.max(1, parsed));
  }

  /**
   * @class
   * @param {object} params Content parameters (see semantics.json).
   * @param {number} contentId
   * @param {object} [extras]
   */
  function GitHubCodeHighlighter(params, contentId, extras) {
    EventDispatcher.call(this);

    this.params = $.extend(true, {}, DEFAULTS, params);
    this.contentId = contentId;
    this.extras = extras || {};
    this._renderToken = 0;
    this._sourceCache = Object.create(null);
    this._copyTimer = null;
    this.editor = null;
  }

  GitHubCodeHighlighter.prototype = Object.create(EventDispatcher.prototype);
  GitHubCodeHighlighter.prototype.constructor = GitHubCodeHighlighter;

  /**
   * @returns {object|null} Parsed GitHub code URL metadata.
   */
  GitHubCodeHighlighter.prototype.getParsedCodeUrl = function () {
    return parseGitHubCodeUrl(this.params.codeUrl);
  };

  /**
   * @returns {string|null} The codespaces.new URL, or null when omitted/invalid.
   */
  GitHubCodeHighlighter.prototype.getCodespacesUrl = function () {
    return buildCodespacesUrl(this.params.codespacesRepoUrl);
  };

  /**
   * Builds the optional Codespaces button bar. Returns null when no template
   * repository URL is configured.
   *
   * @returns {jQuery|null}
   */
  GitHubCodeHighlighter.prototype.buildRunBar = function () {
    const self = this;
    const url = this.getCodespacesUrl();
    if (!url) {
      return null;
    }

    const l10n = this.params.l10n;
    const openLabel = decodeHtmlEntities(l10n.openCodespacesLabel);
    const newTabNotice = decodeHtmlEntities(l10n.newTabNotice);
    const $bar = $('<div>', { 'class': 'h5p-gch-run' });

    // target=_blank is required: Codespaces cannot be loaded inside the H5P iframe.
    const $link = $('<a>', {
      'class': 'h5p-gch-button',
      href: url,
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': openLabel + ' ' + newTabNotice
    }).appendTo($bar);

    $('<img>', {
      src: BADGE_URL,
      alt: openLabel,
      height: 32
    }).on('load', function () {
      self.trigger('resize');
    }).on('error', function () {
      // Badge blocked/offline: fall back to a plain text button.
      $link.addClass('h5p-gch-button-text').empty().text(openLabel);
      self.trigger('resize');
    }).appendTo($link);

    return $bar;
  };

  /**
   * Builds the discreet header bar with filename, Copy button, and View on GitHub link.
   *
   * @param {object} parsed Result of parseGitHubCodeUrl.
   * @returns {{ $header: jQuery, enableCopy: Function, setLanguageBadge: Function }}
   */
  GitHubCodeHighlighter.prototype.buildHeader = function (parsed) {
    const self = this;
    const l10n = this.params.l10n;
    const copyLabel = decodeHtmlEntities(l10n.copyLabel);
    const copiedLabel = decodeHtmlEntities(l10n.copiedLabel);
    const copyErrorLabel = decodeHtmlEntities(l10n.copyErrorLabel);
    const viewLabel = decodeHtmlEntities(l10n.viewOnGitHubLabel);
    const newTabNotice = decodeHtmlEntities(l10n.newTabNotice);

    const $header = $('<div>', { 'class': 'h5p-gch-header' });
    const $fileInfo = $('<div>', { 'class': 'h5p-gch-file' }).appendTo($header);

    $('<span>', {
      'class': 'h5p-gch-filename',
      text: parsed.fileName,
      title: parsed.repository + ' — ' + parsed.filePath
    }).appendTo($fileInfo);

    const $langBadge = $('<span>', {
      'class': 'h5p-gch-lang',
      hidden: true
    }).appendTo($fileInfo);

    const $actions = $('<div>', { 'class': 'h5p-gch-actions' }).appendTo($header);

    const $copyBtn = $('<button>', {
      type: 'button',
      'class': 'h5p-gch-action h5p-gch-copy',
      text: copyLabel,
      disabled: true
    }).appendTo($actions);

    const $liveRegion = $('<span>', {
      'class': 'h5p-gch-sr-only',
      'aria-live': 'polite'
    }).appendTo($actions);

    $('<a>', {
      'class': 'h5p-gch-action h5p-gch-github-link',
      href: parsed.viewUrl,
      target: '_blank',
      rel: 'noopener noreferrer',
      text: viewLabel,
      'aria-label': viewLabel + ' ' + newTabNotice
    }).appendTo($actions);

    let rawCode = '';

    $copyBtn.on('click', function () {
      if ($copyBtn.prop('disabled')) {
        return;
      }
      copyTextToClipboard(rawCode).then(function (ok) {
        clearTimeout(self._copyTimer);
        const feedback = ok ? copiedLabel : copyErrorLabel;
        $copyBtn
          .toggleClass('h5p-gch-copy-done', ok)
          .text(feedback);
        $liveRegion.text(feedback);

        self._copyTimer = setTimeout(function () {
          $copyBtn
            .removeClass('h5p-gch-copy-done')
            .text(copyLabel);
          $liveRegion.text('');
        }, COPY_FEEDBACK_MS);
      });
    });

    return {
      $header: $header,
      enableCopy: function (source) {
        rawCode = source;
        $copyBtn.prop('disabled', false);
      },
      setLanguageBadge: function (modeName) {
        if (modeName) {
          $langBadge.text(modeName).prop('hidden', false);
        }
      }
    };
  };

  /**
   * Renders the fetched source code using CodeMirror.
   *
   * @param {jQuery} $body
   * @param {string} source
   * @param {object} parsed
   * @param {object} headerControls
   */
  GitHubCodeHighlighter.prototype.renderCode = function ($body, source, parsed, headerControls) {
    const self = this;
    const display = this.params.display;
    const theme = display.theme === 'nord' ? 'nord' : 'default';
    const lineNumbers = display.lineNumbers !== false;
    const lineWrapping = display.lineWrapping !== false;
    const foldGutter = display.foldGutter !== false;
    const tabSize = normalizeTabSize(display.tabSize);
    const maxHeight = Math.max(0, parseInt(display.maxHeight, 10) || 0);

    $body.empty();

    if (typeof CodeMirror === 'undefined') {
      $('<pre>', { 'class': 'h5p-gch-fallback' })
        .append($('<code>', { text: source }))
        .appendTo($body);
      headerControls.enableCopy(source);
      this.trigger('resize');
      return;
    }

    if (theme === 'nord' && CodeMirror.H5P && typeof CodeMirror.H5P.loadTheme === 'function') {
      CodeMirror.H5P.loadTheme('nord');
    }

    const gutters = [];
    if (lineNumbers) {
      gutters.push('CodeMirror-linenumbers');
    }
    if (foldGutter) {
      gutters.push('CodeMirror-foldgutter');
    }

    this.editor = CodeMirror($body[0], {
      value: stripSingleTrailingNewline(source),
      theme: theme,
      inputStyle: 'textarea',
      readOnly: true,
      lineNumbers: lineNumbers,
      lineWrapping: lineWrapping,
      foldGutter: foldGutter,
      gutters: gutters,
      tabSize: tabSize,
      matchBrackets: true,
      styleActiveLine: false,
      extraKeys: {
        F11: function (cm) {
          cm.setOption('fullScreen', !cm.getOption('fullScreen'));
        },
        Esc: function (cm) {
          if (cm.getOption('fullScreen')) {
            cm.setOption('fullScreen', false);
          }
        }
      }
    });

    const triggerResize = function () {
      self.trigger('resize');
    };
    this.editor.on('changes', triggerResize);
    this.editor.on('fold', triggerResize);
    this.editor.on('unfold', triggerResize);

    if (maxHeight > 0) {
      $body.find('.CodeMirror, .CodeMirror-scroll').css('max-height', maxHeight + 'px');
    }

    const highlightSpec = mergeHighlightLines(parsed.anchorHighlightLines, display.highlightLines);
    if (highlightSpec && CodeMirror.H5P && typeof CodeMirror.H5P.highlightLines === 'function') {
      CodeMirror.H5P.highlightLines(this.editor, highlightSpec);
    }

    const modeInfo = resolveLanguageMode(display.language, parsed.fileName, CodeMirror);
    if (modeInfo && CodeMirror.H5P && typeof CodeMirror.H5P.setLanguage === 'function') {
      CodeMirror.H5P.setLanguage(this.editor, modeInfo.name);
      headerControls.setLanguageBadge(modeInfo.name);
    }

    this.editor.refresh();
    headerControls.enableCopy(source);
    this.trigger('resize');

    // Refresh once more after styles/fonts settle to prevent overlapping gutters or clipped iframes.
    setTimeout(function () {
      if (self.editor) {
        self.editor.refresh();
        self.trigger('resize');
      }
    }, 50);
  };

  /**
   * Renders an error state inside the code container.
   *
   * @param {jQuery} $body
   * @param {string} message
   * @param {string} [githubUrl]
   */
  GitHubCodeHighlighter.prototype.renderError = function ($body, message, githubUrl) {
    const l10n = this.params.l10n;
    const $box = $('<div>', {
      'class': 'h5p-gch-status h5p-gch-error',
      role: 'alert'
    });

    $('<p>', { text: message }).appendTo($box);

    if (githubUrl) {
      $('<a>', {
        'class': 'h5p-gch-error-link',
        href: githubUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        text: decodeHtmlEntities(l10n.viewOnGitHubLabel)
      }).appendTo($box);
    }

    $body.empty().append($box);
    this.trigger('resize');
  };

  /**
   * Called by the H5P framework to insert the content into the page.
   *
   * @param {jQuery} $container
   */
  GitHubCodeHighlighter.prototype.attach = function ($container) {
    const self = this;
    const token = ++this._renderToken;
    const display = this.params.display;
    const l10n = this.params.l10n;
    const isNord = display.theme === 'nord';

    $container
      .addClass('h5p-github-code-highlighter')
      .toggleClass('h5p-gch-theme-nord', isNord)
      .empty();

    const $runBar = this.buildRunBar();
    const $card = $('<div>', { 'class': 'h5p-gch-card' });

    if ($runBar && display.buttonPosition === 'above') {
      $container.append($runBar, $card);
    }
    else if ($runBar) {
      $container.append($card, $runBar);
    }
    else {
      $container.append($card);
    }

    const parsed = this.getParsedCodeUrl();
    if (!parsed) {
      const $body = $('<div>', { 'class': 'h5p-gch-body' }).appendTo($card);
      this.renderError($body, decodeHtmlEntities(l10n.invalidUrlLabel));
      return;
    }

    const headerControls = this.buildHeader(parsed);
    const $body = $('<div>', { 'class': 'h5p-gch-body' });
    $card.append(headerControls.$header, $body);

    if (Object.prototype.hasOwnProperty.call(this._sourceCache, parsed.rawUrl)) {
      this.renderCode($body, this._sourceCache[parsed.rawUrl], parsed, headerControls);
      return;
    }

    $('<div>', {
      'class': 'h5p-gch-status h5p-gch-loading',
      role: 'status',
      text: decodeHtmlEntities(l10n.loadingLabel)
    }).appendTo($body);
    this.trigger('resize');

    fetch(parsed.rawUrl)
      .then(function (response) {
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        return response.text();
      })
      .then(function (source) {
        if (token !== self._renderToken) {
          return;
        }
        self._sourceCache[parsed.rawUrl] = source;
        self.renderCode($body, source, parsed, headerControls);
      })
      .catch(function () {
        if (token !== self._renderToken) {
          return;
        }
        self.renderError($body, decodeHtmlEntities(l10n.loadErrorLabel), parsed.viewUrl);
      });
  };

  /**
   * @returns {string} Content title (used by H5P reports/containers).
   */
  GitHubCodeHighlighter.prototype.getTitle = function () {
    const metadata = this.extras.metadata || {};
    if (metadata.title) {
      return H5P.createTitle ? H5P.createTitle(metadata.title) : metadata.title;
    }
    const parsed = this.getParsedCodeUrl();
    return parsed ? parsed.fileName : 'GitHub Code Highlighter';
  };

  // Exposed for unit testing.
  GitHubCodeHighlighter.parseGitHubLineAnchor = parseGitHubLineAnchor;
  GitHubCodeHighlighter.parseGitHubCodeUrl = parseGitHubCodeUrl;
  GitHubCodeHighlighter.mergeHighlightLines = mergeHighlightLines;
  GitHubCodeHighlighter.buildCodespacesUrl = buildCodespacesUrl;
  GitHubCodeHighlighter.resolveLanguageMode = resolveLanguageMode;
  GitHubCodeHighlighter.stripSingleTrailingNewline = stripSingleTrailingNewline;

  return GitHubCodeHighlighter;
})(H5P.jQuery, H5P.EventDispatcher);
