const DEFAULT_STORAGE_KEY = 'stcg_ragnarok_onboarding_done';

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function translate(t, key, ...args) {
  if (typeof t !== 'function') return undefined;
  const val = t(key, ...args);
  return typeof val === 'function' ? val(...args) : val;
}

function isReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

function getViewportSize() {
  const w =
    (typeof window !== 'undefined' && Number.isFinite(window.innerWidth) && window.innerWidth > 0
      ? window.innerWidth
      : typeof document !== 'undefined' && document.documentElement?.clientWidth) || 1024;
  const h =
    (typeof window !== 'undefined' && Number.isFinite(window.innerHeight) && window.innerHeight > 0
      ? window.innerHeight
      : typeof document !== 'undefined' && document.documentElement?.clientHeight) || 768;
  return { width: w, height: h };
}

function getComputedStyleSafe(el) {
  if (!el || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return null;
  }
  try {
    return window.getComputedStyle(el);
  } catch {
    return null;
  }
}

function isElementVisible(el) {
  if (!el || typeof el !== 'object') return false;
  if (el.isConnected === false) return false;
  if (el.hidden === true) return false;
  if (el.style?.display === 'none' || el.style?.visibility === 'hidden') return false;

  const cs = getComputedStyleSafe(el);
  if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse')) {
    return false;
  }

  if (typeof el.getBoundingClientRect !== 'function') return false;
  const rect = el.getBoundingClientRect();
  return Boolean(rect && rect.width > 0 && rect.height > 0);
}

function isControlInteractable(el) {
  if (!el || el.disabled || el.hidden === true) return false;
  if (el.getAttribute?.('aria-hidden') === 'true') return false;
  if (el.style?.display === 'none' || el.style?.visibility === 'hidden') return false;
  const cs = getComputedStyleSafe(el);
  if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse')) {
    return false;
  }
  return true;
}

function getFocusableControls(container) {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  const selector = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
  return [...container.querySelectorAll(selector)].filter(isControlInteractable);
}

function dismissOpenMenusAndOverlays() {
  if (typeof document === 'undefined') return;

  document.body?.classList?.remove('is-mobile-menu-open', 'is-mobile-deck-open');
  document.getElementById('btn-mobile-menu')?.setAttribute('aria-expanded', 'false');
  document.getElementById('btn-mobile-deck')?.setAttribute('aria-expanded', 'false');

  const toolbarEl = document.getElementById('toolbar') || document.querySelector?.('.toolbar');
  if (toolbarEl?.style) {
    toolbarEl.style.paddingTop = '';
  }

  const headerMenuPanel = document.getElementById('header-menu-panel');
  if (headerMenuPanel) {
    headerMenuPanel.classList?.remove('is-open');
  }
  document.getElementById('btn-header-menu')?.setAttribute('aria-expanded', 'false');

  const deckSelectorMenu = document.getElementById('deck-selector-menu');
  if (deckSelectorMenu) {
    deckSelectorMenu.hidden = true;
  }
  document.getElementById('deck-selector')?.setAttribute('aria-expanded', 'false');

  const bo3SlotMenu = document.getElementById('bo3-slot-menu');
  if (bo3SlotMenu) {
    bo3SlotMenu.hidden = true;
  }
  document.querySelectorAll?.('.bo3-tab')?.forEach((tab) => {
    tab.setAttribute('aria-expanded', 'false');
  });
}

function resolveStepTarget(step) {
  if (!step) return null;
  let candidate = null;
  if (typeof step.resolveTarget === 'function') {
    candidate = step.resolveTarget();
  } else if (typeof step.target === 'function') {
    candidate = step.target();
  } else if (typeof step.target === 'string' && typeof document !== 'undefined') {
    candidate = document.querySelector?.(step.target) || null;
  } else if (step.target && typeof step.target === 'object') {
    candidate = step.target;
  }
  return isElementVisible(candidate) ? candidate : null;
}

function resolveStepCopy(step, index, t) {
  const dictSteps = translate(t, 'onboardingSteps');
  let matched = null;
  if (Array.isArray(dictSteps)) {
    matched = (step?.key ? dictSteps.find((item) => item && item.key === step.key) : null) || dictSteps[index] || null;
  }

  const title =
    typeof step?.title === 'string'
      ? step.title
      : (step?.titleKey ? translate(t, step.titleKey) : null) ?? matched?.title ?? '';

  const desc =
    typeof step?.desc === 'string'
      ? step.desc
      : (step?.descKey ? translate(t, step.descKey) : null) ?? matched?.desc ?? '';

  return { title, desc };
}

export function createOnboardingController({
  overlayEl,
  getSteps,
  t,
  getLang,
  onLangChange,
  storageGet,
  storageSet,
  storageKey = DEFAULT_STORAGE_KEY,
  onStepChange,
  onClose,
  getRestoreFocusEl,
} = {}) {
  let open = false;
  let destroyed = false;
  let currentIndex = 0;
  let restoreTriggerEl = null;
  let listenersBound = false;
  let domRefs = null;

  function readDoneFlag() {
    if (typeof storageGet === 'function') {
      return storageGet(storageKey);
    }
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(storageKey) : null;
    } catch {
      return null;
    }
  }

  function writeDoneFlag(value) {
    if (typeof storageSet === 'function') {
      storageSet(storageKey, value);
      return;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(storageKey, value);
      }
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }

  function resolveSteps() {
    if (typeof getSteps === 'function') {
      const list = getSteps();
      return Array.isArray(list) ? list : [];
    }
    const dictSteps = translate(t, 'onboardingSteps');
    return Array.isArray(dictSteps) ? dictSteps : [];
  }

  function ensureDom() {
    if (!overlayEl || typeof document === 'undefined') return null;
    if (domRefs) return domRefs;

    overlayEl.classList?.add('onboarding-overlay');
    if (!overlayEl.getAttribute('role')) overlayEl.setAttribute('role', 'dialog');
    if (!overlayEl.getAttribute('aria-modal')) overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-labelledby', 'onboarding-title');
    overlayEl.setAttribute('aria-describedby', 'onboarding-desc');

    let spotlightEl = overlayEl.querySelector?.('#onboarding-spotlight') || null;
    if (!spotlightEl) {
      spotlightEl = document.createElement('div');
      spotlightEl.id = 'onboarding-spotlight';
      spotlightEl.className = 'onboarding-spotlight';
      spotlightEl.setAttribute('aria-hidden', 'true');
      overlayEl.appendChild(spotlightEl);
    }

    let cardEl = overlayEl.querySelector?.('#onboarding-card') || null;
    if (!cardEl) {
      cardEl = document.createElement('div');
      cardEl.id = 'onboarding-card';
      cardEl.className = 'onboarding-card';
      cardEl.setAttribute('tabindex', '-1');
      overlayEl.appendChild(cardEl);
    } else if (!cardEl.hasAttribute('tabindex')) {
      cardEl.setAttribute('tabindex', '-1');
    }

    let headerRow = cardEl.querySelector?.('.onboarding-card-header') || null;
    let badgeEl = cardEl.querySelector?.('#onboarding-step-badge') || null;
    let langSwitchEl = cardEl.querySelector?.('.onboarding-lang-switch') || null;
    let btnLangEn = cardEl.querySelector?.('#btn-onboarding-lang-en') || null;
    let btnLangFr = cardEl.querySelector?.('#btn-onboarding-lang-fr') || null;
    let btnClose = cardEl.querySelector?.('#btn-onboarding-close') || null;

    if (!badgeEl || !langSwitchEl || !btnLangEn || !btnLangFr || !btnClose) {
      if (!headerRow) {
        headerRow = document.createElement('div');
        headerRow.className = 'onboarding-card-header';
        cardEl.appendChild(headerRow);
      }
      if (!badgeEl) {
        badgeEl = document.createElement('span');
        badgeEl.id = 'onboarding-step-badge';
        badgeEl.className = 'onboarding-step-badge';
        headerRow.appendChild(badgeEl);
      }
      if (!langSwitchEl) {
        langSwitchEl = document.createElement('div');
        langSwitchEl.className = 'lang-switch onboarding-lang-switch';
        langSwitchEl.setAttribute('role', 'group');
        headerRow.appendChild(langSwitchEl);
      }
      if (!btnLangEn) {
        btnLangEn = document.createElement('button');
        btnLangEn.type = 'button';
        btnLangEn.id = 'btn-onboarding-lang-en';
        btnLangEn.className = 'lang-btn onboarding-lang-btn';
        btnLangEn.dataset.lang = 'en';
        btnLangEn.textContent = 'EN';
        langSwitchEl.appendChild(btnLangEn);
      }
      if (!btnLangFr) {
        btnLangFr = document.createElement('button');
        btnLangFr.type = 'button';
        btnLangFr.id = 'btn-onboarding-lang-fr';
        btnLangFr.className = 'lang-btn onboarding-lang-btn';
        btnLangFr.dataset.lang = 'fr';
        btnLangFr.textContent = 'FR';
        langSwitchEl.appendChild(btnLangFr);
      }
      if (!btnClose) {
        btnClose = document.createElement('button');
        btnClose.type = 'button';
        btnClose.id = 'btn-onboarding-close';
        btnClose.className = 'dialog-close onboarding-close-btn';
        headerRow.appendChild(btnClose);
      }
    }

    if (!btnClose.querySelector?.('.material-symbols-outlined')) {
      const closeIcon = document.createElement('span');
      closeIcon.className = 'material-symbols-outlined';
      closeIcon.setAttribute('aria-hidden', 'true');
      closeIcon.textContent = 'close';
      btnClose.replaceChildren(closeIcon);
    }

    let titleEl = cardEl.querySelector?.('#onboarding-title') || null;
    if (!titleEl) {
      titleEl = document.createElement('h2');
      titleEl.id = 'onboarding-title';
      titleEl.className = 'onboarding-title';
      cardEl.appendChild(titleEl);
    }

    let descEl = cardEl.querySelector?.('#onboarding-desc') || null;
    if (!descEl) {
      descEl = document.createElement('p');
      descEl.id = 'onboarding-desc';
      descEl.className = 'onboarding-desc';
      cardEl.appendChild(descEl);
    }

    let actionsRow = cardEl.querySelector?.('.onboarding-card-actions') || null;
    let btnSkip = cardEl.querySelector?.('#btn-onboarding-skip') || null;
    let btnPrev = cardEl.querySelector?.('#btn-onboarding-prev') || null;
    let btnNext = cardEl.querySelector?.('#btn-onboarding-next') || null;

    if (!btnSkip || !btnPrev || !btnNext) {
      if (!actionsRow) {
        actionsRow = document.createElement('div');
        actionsRow.className = 'onboarding-card-actions';
        cardEl.appendChild(actionsRow);
      }
      if (!btnSkip) {
        btnSkip = document.createElement('button');
        btnSkip.type = 'button';
        btnSkip.id = 'btn-onboarding-skip';
        btnSkip.className = 'btn-ghost onboarding-skip-btn';
        actionsRow.appendChild(btnSkip);
      }
      let navGroup = actionsRow.querySelector?.('.onboarding-nav-btns') || null;
      if (!navGroup && (!btnPrev || !btnNext)) {
        navGroup = document.createElement('div');
        navGroup.className = 'onboarding-nav-btns';
        actionsRow.appendChild(navGroup);
      }
      if (!btnPrev) {
        btnPrev = document.createElement('button');
        btnPrev.type = 'button';
        btnPrev.id = 'btn-onboarding-prev';
        btnPrev.className = 'btn-secondary';
        (navGroup || actionsRow).appendChild(btnPrev);
      }
      if (!btnNext) {
        btnNext = document.createElement('button');
        btnNext.type = 'button';
        btnNext.id = 'btn-onboarding-next';
        btnNext.className = 'btn-primary';
        (navGroup || actionsRow).appendChild(btnNext);
      }
    }

    btnLangEn.addEventListener('click', onLangEnClick);
    btnLangFr.addEventListener('click', onLangFrClick);
    btnClose.addEventListener('click', onCloseClick);
    btnSkip.addEventListener('click', onSkipClick);
    btnPrev.addEventListener('click', onPrevClick);
    btnNext.addEventListener('click', onNextClick);

    domRefs = {
      spotlightEl,
      cardEl,
      badgeEl,
      langSwitchEl,
      btnLangEn,
      btnLangFr,
      btnClose,
      titleEl,
      descEl,
      btnSkip,
      btnPrev,
      btnNext,
    };
    return domRefs;
  }

  function onLangEnClick() {
    if (typeof onLangChange === 'function') onLangChange('en');
  }

  function onLangFrClick() {
    if (typeof onLangChange === 'function') onLangChange('fr');
  }

  function onCloseClick() {
    close(true);
  }

  function onSkipClick() {
    close(true);
  }

  function onPrevClick() {
    prev();
  }

  function onNextClick() {
    next();
  }

  function positionSpotlightAndCard(targetEl) {
    const refs = ensureDom();
    if (!refs) return;
    const { spotlightEl, cardEl } = refs;
    const { width: vw, height: vh } = getViewportSize();
    const margin = vw <= 480 ? 12 : 16;
    const maxCardWidth = Math.max(200, vw - margin * 2);

    cardEl.style.position = 'fixed';
    cardEl.style.maxWidth = `${maxCardWidth}px`;
    cardEl.style.transform = 'none';

    const measuredCard =
      typeof cardEl.getBoundingClientRect === 'function' ? cardEl.getBoundingClientRect() : null;
    const cardWidth = Math.min(
      maxCardWidth,
      measuredCard && measuredCard.width > 0 ? measuredCard.width : Math.min(380, maxCardWidth)
    );
    const cardHeight =
      measuredCard && measuredCard.height > 0 ? measuredCard.height : Math.min(240, Math.max(120, vh - margin * 2));

    let targetRect = null;
    if (targetEl && isElementVisible(targetEl)) {
      targetRect = targetEl.getBoundingClientRect();
    }

    const pad = 6;
    const spotLeft = targetRect ? Math.max(2, targetRect.left - pad) : 0;
    const spotTop = targetRect ? Math.max(2, targetRect.top - pad) : 0;
    const spotRight = targetRect ? Math.min(vw - 2, targetRect.right + pad) : 0;
    const spotBottom = targetRect ? Math.min(vh - 2, targetRect.bottom + pad) : 0;
    const spotWidth = Math.max(0, spotRight - spotLeft);
    const spotHeight = Math.max(0, spotBottom - spotTop);

    if (!targetRect || spotWidth <= 0 || spotHeight <= 0) {
      spotlightEl.hidden = true;
      spotlightEl.style.display = 'none';
      overlayEl.classList?.add('is-centered');

      const centeredLeft = Math.round(clamp((vw - cardWidth) / 2, margin, vw - cardWidth - margin));
      const centeredTop = Math.round(clamp((vh - cardHeight) / 2, margin, vh - cardHeight - margin));
      cardEl.style.left = `${centeredLeft}px`;
      cardEl.style.top = `${centeredTop}px`;
      return;
    }

    spotlightEl.hidden = false;
    spotlightEl.style.display = '';
    spotlightEl.style.position = 'fixed';
    spotlightEl.style.left = `${Math.round(spotLeft)}px`;
    spotlightEl.style.top = `${Math.round(spotTop)}px`;
    spotlightEl.style.width = `${Math.round(spotWidth)}px`;
    spotlightEl.style.height = `${Math.round(spotHeight)}px`;
    overlayEl.classList?.remove('is-centered');

    const gap = 12;
    const fitsBelow = spotBottom + gap + cardHeight <= vh - margin;
    const fitsAbove = spotTop - gap - cardHeight >= margin;
    const fitsRight = spotRight + gap + cardWidth <= vw - margin;
    const fitsLeft = spotLeft - gap - cardWidth >= margin;

    let idealLeft = spotLeft + (spotWidth - cardWidth) / 2;
    let idealTop;

    if (fitsBelow) {
      idealTop = spotBottom + gap;
    } else if (fitsAbove) {
      idealTop = spotTop - gap - cardHeight;
    } else if (fitsRight) {
      idealLeft = spotRight + gap;
      idealTop = spotTop + (spotHeight - cardHeight) / 2;
    } else if (fitsLeft) {
      idealLeft = spotLeft - gap - cardWidth;
      idealTop = spotTop + (spotHeight - cardHeight) / 2;
    } else {
      const spaceBelow = vh - spotBottom;
      const spaceAbove = spotTop;
      idealTop = spaceBelow >= spaceAbove ? vh - margin - cardHeight : margin;
    }

    const clampedLeft = Math.round(clamp(idealLeft, margin, vw - cardWidth - margin));
    const clampedTop = Math.round(clamp(idealTop, margin, vh - cardHeight - margin));

    cardEl.style.left = `${clampedLeft}px`;
    cardEl.style.top = `${clampedTop}px`;
  }

  function renderStepContent(step, index, steps) {
    const refs = ensureDom();
    if (!refs) return;
    const total = steps.length;
    const current = index + 1;
    const { title, desc } = resolveStepCopy(step, index, t);

    refs.badgeEl.textContent = translate(t, 'onboardingStepCounter', current, total) || `${current} / ${total}`;
    refs.titleEl.textContent = title;
    refs.descEl.textContent = desc;

    const currentLang = (typeof getLang === 'function' ? getLang() : 'en') || 'en';
    refs.langSwitchEl.setAttribute('aria-label', translate(t, 'langGroupAria') || 'Language');
    refs.btnLangEn.classList.toggle('is-active', currentLang === 'en');
    refs.btnLangEn.setAttribute('aria-pressed', String(currentLang === 'en'));
    refs.btnLangFr.classList.toggle('is-active', currentLang === 'fr');
    refs.btnLangFr.setAttribute('aria-pressed', String(currentLang === 'fr'));

    const closeLabel = translate(t, 'onboardingCloseAria') || 'Close';
    refs.btnClose.setAttribute('aria-label', closeLabel);
    refs.btnClose.title = closeLabel;

    refs.btnSkip.textContent = translate(t, 'onboardingSkip') || 'Skip';
    refs.btnPrev.textContent = translate(t, 'onboardingPrev') || 'Back';
    refs.btnPrev.disabled = index <= 0;

    const isLast = index >= total - 1;
    refs.btnNext.textContent = isLast
      ? translate(t, 'onboardingFinish') || 'Finish'
      : translate(t, 'onboardingNext') || 'Next';
  }

  function onKeyDown(e) {
    if (!open || destroyed) return;
    if (typeof document !== 'undefined' && document.querySelector?.('dialog[open]')) {
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault?.();
      e.stopPropagation?.();
      close(true);
      return;
    }

    if (e.key === 'Tab') {
      const refs = ensureDom();
      if (!refs) return;
      const focusables = getFocusableControls(refs.cardEl);
      e.preventDefault?.();
      if (!focusables.length) {
        refs.cardEl.focus?.({ preventScroll: true });
        return;
      }
      const active = typeof document !== 'undefined' ? document.activeElement : null;
      const idx = focusables.indexOf(active);
      const nextIdx = e.shiftKey
        ? (idx <= 0 ? focusables.length - 1 : idx - 1)
        : (idx === -1 || idx >= focusables.length - 1 ? 0 : idx + 1);
      focusables[nextIdx].focus?.({ preventScroll: true });
    }
  }

  function onViewportChange() {
    if (!open || destroyed) return;
    const steps = resolveSteps();
    if (!steps.length) return;
    const clampedIdx = clamp(currentIndex, 0, steps.length - 1);
    const targetEl = resolveStepTarget(steps[clampedIdx]);
    positionSpotlightAndCard(targetEl);
  }

  function attachGlobalListeners() {
    if (listenersBound) return;
    listenersBound = true;
    if (typeof document !== 'undefined') {
      document.addEventListener?.('keydown', onKeyDown, true);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener?.('resize', onViewportChange, { passive: true });
      window.addEventListener?.('scroll', onViewportChange, { passive: true, capture: true });
    }
  }

  function detachGlobalListeners() {
    if (!listenersBound) return;
    listenersBound = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener?.('keydown', onKeyDown, true);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener?.('resize', onViewportChange);
      window.removeEventListener?.('scroll', onViewportChange, { capture: true });
    }
  }

  function restoreFocus() {
    if (typeof document === 'undefined') return;
    const candidates = [
      restoreTriggerEl &&
      restoreTriggerEl !== document.body &&
      restoreTriggerEl !== document.documentElement
        ? restoreTriggerEl
        : null,
      typeof getRestoreFocusEl === 'function' ? getRestoreFocusEl() : null,
      document.getElementById?.('btn-header-menu') || null,
      document.getElementById?.('btn-mobile-menu') || null,
    ];

    for (const candidate of candidates) {
      if (candidate && typeof candidate.focus === 'function' && !candidate.disabled && isElementVisible(candidate)) {
        candidate.focus({ preventScroll: true });
        return;
      }
    }
  }

  function shouldAutoStart() {
    if (destroyed || !overlayEl) return false;
    if (readDoneFlag() === 'true') return false;
    if (typeof document !== 'undefined' && document.querySelector?.('dialog[open]')) {
      return false;
    }
    return true;
  }

  function goTo(index) {
    if (!open || destroyed || !overlayEl) return;
    const steps = resolveSteps();
    if (!steps.length) {
      close(false);
      return;
    }

    currentIndex = clamp(Math.trunc(Number(index) || 0), 0, steps.length - 1);
    const step = steps[currentIndex];

    if (typeof onStepChange === 'function') {
      onStepChange(step, currentIndex, steps);
    }

    renderStepContent(step, currentIndex, steps);

    const targetEl = resolveStepTarget(step);
    if (targetEl && typeof targetEl.scrollIntoView === 'function') {
      const reduced = isReducedMotion();
      try {
        targetEl.scrollIntoView({
          behavior: reduced ? 'auto' : 'smooth',
          block: 'nearest',
          inline: 'nearest',
        });
      } catch {
        targetEl.scrollIntoView();
      }
    }

    positionSpotlightAndCard(targetEl);
  }

  function start({ force = false, triggerEl = null } = {}) {
    if (destroyed || !overlayEl) return false;
    if (!force && !shouldAutoStart()) return false;

    const steps = resolveSteps();
    if (!steps.length) return false;

    const refs = ensureDom();
    if (!refs) return false;

    restoreTriggerEl =
      triggerEl || (typeof document !== 'undefined' ? document.activeElement || null : null);

    dismissOpenMenusAndOverlays();

    open = true;
    overlayEl.hidden = false;
    attachGlobalListeners();
    goTo(0);

    const focusables = getFocusableControls(refs.cardEl);
    const initialFocus =
      (focusables.includes(refs.btnNext) ? refs.btnNext : focusables[0]) || refs.cardEl;
    initialFocus?.focus?.({ preventScroll: true });
    return true;
  }

  function close(markDone = true) {
    if (!open) return;
    open = false;

    detachGlobalListeners();

    if (domRefs) {
      domRefs.spotlightEl.hidden = true;
      domRefs.spotlightEl.style.display = 'none';
    }
    if (overlayEl) {
      overlayEl.hidden = true;
      overlayEl.classList?.remove('is-centered');
    }

    if (markDone) {
      writeDoneFlag('true');
    }

    if (typeof onClose === 'function') {
      onClose({ markDone, stepIndex: currentIndex });
    }

    restoreFocus();
    restoreTriggerEl = null;
  }

  function next() {
    if (!open || destroyed) return;
    const steps = resolveSteps();
    if (currentIndex >= steps.length - 1) {
      close(true);
    } else {
      goTo(currentIndex + 1);
    }
  }

  function prev() {
    if (!open || destroyed) return;
    if (currentIndex > 0) {
      goTo(currentIndex - 1);
    }
  }

  function isOpen() {
    return open && !destroyed;
  }

  function refresh() {
    if (!open || destroyed) return;
    const steps = resolveSteps();
    if (!steps.length) {
      close(false);
      return;
    }
    currentIndex = clamp(currentIndex, 0, steps.length - 1);
    const step = steps[currentIndex];
    renderStepContent(step, currentIndex, steps);
    positionSpotlightAndCard(resolveStepTarget(step));
  }

  function destroy() {
    if (destroyed) return;
    if (open) {
      close(false);
    } else {
      detachGlobalListeners();
    }
    if (domRefs) {
      domRefs.btnLangEn.removeEventListener('click', onLangEnClick);
      domRefs.btnLangFr.removeEventListener('click', onLangFrClick);
      domRefs.btnClose.removeEventListener('click', onCloseClick);
      domRefs.btnSkip.removeEventListener('click', onSkipClick);
      domRefs.btnPrev.removeEventListener('click', onPrevClick);
      domRefs.btnNext.removeEventListener('click', onNextClick);
      domRefs = null;
    }
    restoreTriggerEl = null;
    destroyed = true;
  }

  return {
    shouldAutoStart,
    start,
    close,
    next,
    prev,
    goTo,
    isOpen,
    refresh,
    destroy,
  };
}
