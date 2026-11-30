(() => {
  "use strict";

  const STORAGE_KEY = "tabtidy_v1";

  const INITIAL_STATE = {
    collections: [],
    links: [],
    sessions: [],
  };

  let state = loadState();
  let uiState = {
    activeFilter: "all", // "all" | "uncategorized" | collection.id
    searchQuery: "",
    renamingCollectionId: null,
  };

  // DOM references
  const els = {
    totalLinksCount: document.getElementById("total-links-count"),
    totalCollectionsCount: document.getElementById("total-collections-count"),
    totalSessionsCount: document.getElementById("total-sessions-count"),

    statusBanner: document.getElementById("status-banner"),
    statusBannerMessage: document.getElementById("status-banner-message"),
    statusBannerClose: document.getElementById("status-banner-close"),
    popupFallbackBox: document.getElementById("popup-fallback-box"),
    popupFallbackList: document.getElementById("popup-fallback-list"),

    collectionForm: document.getElementById("collection-form"),
    collectionNameInput: document.getElementById("collection-name-input"),
    collectionSubmitBtn: document.getElementById("collection-submit-btn"),
    collectionFormError: document.getElementById("collection-form-error"),
    collectionList: document.getElementById("collection-list"),
    collectionsEmptyHint: document.getElementById("collections-empty-hint"),

    sessionForm: document.getElementById("session-form"),
    sessionCollectionSelect: document.getElementById("session-collection-select"),
    sessionNameInput: document.getElementById("session-name-input"),
    sessionSubmitBtn: document.getElementById("session-submit-btn"),
    sessionFormError: document.getElementById("session-form-error"),
    sessionList: document.getElementById("session-list"),
    sessionsEmpty: document.getElementById("sessions-empty"),

    linkForm: document.getElementById("link-form"),
    linkTitleInput: document.getElementById("link-title"),
    linkTitleError: document.getElementById("link-title-error"),
    linkUrlInput: document.getElementById("link-url"),
    linkUrlError: document.getElementById("link-url-error"),
    linkCollectionSelect: document.getElementById("link-collection"),
    linkSubmitBtn: document.getElementById("link-submit-btn"),
    validationResultBox: document.getElementById("validation-result-box"),
    validationJsonOutput: document.getElementById("validation-json-output"),

    searchInput: document.getElementById("search-input"),
    clearFiltersBtn: document.getElementById("clear-filters-btn"),
    emptyResetFiltersBtn: document.getElementById("empty-reset-filters-btn"),
    activeFilterSummary: document.getElementById("active-filter-summary"),
    linksList: document.getElementById("links-list"),
    linksEmptyNone: document.getElementById("links-empty-none"),
    linksEmptyFiltered: document.getElementById("links-empty-filtered"),

    confirmDialog: document.getElementById("confirm-dialog"),
    confirmTitle: document.getElementById("confirm-title"),
    confirmMessage: document.getElementById("confirm-message"),
    confirmCancelBtn: document.getElementById("confirm-cancel-btn"),
    confirmOkBtn: document.getElementById("confirm-ok-btn"),
  };

  function generateId(prefix) {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return `${prefix}_${window.crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function isSafeHttpUrl(url) {
    if (typeof url !== "string") return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return structuredCloneSafe(INITIAL_STATE);
      }
      const parsed = JSON.parse(raw);
      const collections = Array.isArray(parsed.collections)
        ? parsed.collections.filter((c) => c && typeof c.id === "string" && typeof c.name === "string")
        : [];
      const validCollectionIds = new Set(collections.map((c) => c.id));

      const links = Array.isArray(parsed.links)
        ? parsed.links
            .filter(
              (l) =>
                l &&
                typeof l.id === "string" &&
                typeof l.title === "string" &&
                isSafeHttpUrl(l.url)
            )
            .map((l) => ({
              ...l,
              collectionId: validCollectionIds.has(l.collectionId) ? l.collectionId : null,
            }))
        : [];

      const sessions = Array.isArray(parsed.sessions)
        ? parsed.sessions.filter(
            (s) =>
              s &&
              typeof s.id === "string" &&
              typeof s.name === "string" &&
              Array.isArray(s.links)
          )
        : [];

      return { collections, links, sessions };
    } catch {
      return structuredCloneSafe(INITIAL_STATE);
    }
  }

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch {
      showStatus(
        "error",
        "Could not save changes to browser LocalStorage. Check browser storage permissions or available space."
      );
      return false;
    }
  }

  async function postJson(endpoint, payload) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    let data;
    try {
      data = await response.json();
    } catch {
      data = {
        valid: false,
        message: "Unexpected response from validation server.",
        errors: {},
      };
    }

    return { ok: response.ok, status: response.status, data };
  }

  function showStatus(variant, message, fallbackLinks = []) {
    els.statusBanner.className = `status-banner is-${variant}`;
    els.statusBannerMessage.textContent = message;

    if (fallbackLinks.length > 0) {
      els.popupFallbackList.innerHTML = "";
      for (const item of fallbackLinks) {
        if (!isSafeHttpUrl(item.url)) continue;
        const li = document.createElement("li");
        const anchor = document.createElement("a");
        anchor.href = item.url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = `${item.title} (${item.url})`;
        li.appendChild(anchor);
        els.popupFallbackList.appendChild(li);
      }
      els.popupFallbackBox.hidden = false;
    } else {
      els.popupFallbackBox.hidden = true;
      els.popupFallbackList.innerHTML = "";
    }

    els.statusBanner.hidden = false;
  }

  function hideStatus() {
    els.statusBanner.hidden = true;
    els.popupFallbackBox.hidden = true;
    els.popupFallbackList.innerHTML = "";
  }

  function setFieldError(inputEl, errorEl, message) {
    if (message) {
      inputEl.setAttribute("aria-invalid", "true");
      inputEl.setAttribute("aria-describedby", errorEl.id);
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      inputEl.removeAttribute("aria-invalid");
      inputEl.removeAttribute("aria-describedby");
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
  }

  function showValidationJson(data) {
    els.validationJsonOutput.textContent = JSON.stringify(data, null, 2);
    els.validationResultBox.hidden = false;
  }

  function confirmAction({ title, message, confirmLabel = "Delete" }) {
    if (typeof els.confirmDialog.showModal !== "function") {
      return Promise.resolve(window.confirm(message));
    }

    const previouslyFocused = document.activeElement;
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;
    els.confirmOkBtn.textContent = confirmLabel;

    return new Promise((resolve) => {
      let settled = false;

      function cleanup(result) {
        if (settled) return;
        settled = true;
        els.confirmOkBtn.removeEventListener("click", onOk);
        els.confirmCancelBtn.removeEventListener("click", onCancel);
        els.confirmDialog.removeEventListener("cancel", onDialogCancel);
        if (els.confirmDialog.open) {
          els.confirmDialog.close();
        }
        if (previouslyFocused && typeof previouslyFocused.focus === "function") {
          previouslyFocused.focus();
        }
        resolve(result);
      }

      function onOk() {
        cleanup(true);
      }

      function onCancel() {
        cleanup(false);
      }

      function onDialogCancel(event) {
        event.preventDefault();
        cleanup(false);
      }

      els.confirmOkBtn.addEventListener("click", onOk);
      els.confirmCancelBtn.addEventListener("click", onCancel);
      els.confirmDialog.addEventListener("cancel", onDialogCancel);
      els.confirmDialog.showModal();
      els.confirmCancelBtn.focus();
    });
  }

  function getCollectionById(collectionId) {
    return state.collections.find((c) => c.id === collectionId) || null;
  }

  function isDuplicateCollectionName(name, excludeId = null) {
    const target = name.trim().toLowerCase();
    return state.collections.some(
      (c) => c.id !== excludeId && c.name.trim().toLowerCase() === target
    );
  }

  function getCollectionLinkCount(collectionId) {
    if (collectionId === "all") return state.links.length;
    if (collectionId === "uncategorized") {
      return state.links.filter((l) => l.collectionId === null).length;
    }
    return state.links.filter((l) => l.collectionId === collectionId).length;
  }

  function getFilteredLinks() {
    const query = uiState.searchQuery.trim().toLowerCase();
    return state.links.filter((link) => {
      if (uiState.activeFilter === "uncategorized" && link.collectionId !== null) {
        return false;
      }
      if (
        uiState.activeFilter !== "all" &&
        uiState.activeFilter !== "uncategorized" &&
        link.collectionId !== uiState.activeFilter
      ) {
        return false;
      }
      if (!query) return true;
      return (
        link.title.toLowerCase().includes(query) ||
        link.url.toLowerCase().includes(query)
      );
    });
  }

  function formatTimestamp(isoString) {
    try {
      return new Date(isoString).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  }

  function renderStats() {
    els.totalLinksCount.textContent = String(state.links.length);
    els.totalCollectionsCount.textContent = String(state.collections.length);
    els.totalSessionsCount.textContent = String(state.sessions.length);
  }

  function renderCollectionSelects() {
    // Add-link collection select
    const prevLinkCollection = els.linkCollectionSelect.value;
    els.linkCollectionSelect.innerHTML = "";

    const uncategorizedOpt = document.createElement("option");
    uncategorizedOpt.value = "";
    uncategorizedOpt.textContent = "Uncategorized";
    els.linkCollectionSelect.appendChild(uncategorizedOpt);

    for (const collection of state.collections) {
      const opt = document.createElement("option");
      opt.value = collection.id;
      opt.textContent = collection.name;
      els.linkCollectionSelect.appendChild(opt);
    }

    if (
      uiState.activeFilter !== "all" &&
      uiState.activeFilter !== "uncategorized" &&
      getCollectionById(uiState.activeFilter)
    ) {
      els.linkCollectionSelect.value = uiState.activeFilter;
    } else if (getCollectionById(prevLinkCollection)) {
      els.linkCollectionSelect.value = prevLinkCollection;
    } else {
      els.linkCollectionSelect.value = "";
    }

    // Save-session collection select
    const prevSessionCollection = els.sessionCollectionSelect.value;
    els.sessionCollectionSelect.innerHTML = "";

    if (state.collections.length === 0) {
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Create a collection first";
      els.sessionCollectionSelect.appendChild(placeholder);
      els.sessionCollectionSelect.disabled = true;
      els.sessionSubmitBtn.disabled = true;
    } else {
      els.sessionCollectionSelect.disabled = false;
      els.sessionSubmitBtn.disabled = false;
      for (const collection of state.collections) {
        const count = getCollectionLinkCount(collection.id);
        const opt = document.createElement("option");
        opt.value = collection.id;
        opt.textContent = `${collection.name} (${count} ${count === 1 ? "link" : "links"})`;
        els.sessionCollectionSelect.appendChild(opt);
      }
      if (getCollectionById(prevSessionCollection)) {
        els.sessionCollectionSelect.value = prevSessionCollection;
      } else if (
        uiState.activeFilter !== "all" &&
        uiState.activeFilter !== "uncategorized" &&
        getCollectionById(uiState.activeFilter)
      ) {
        els.sessionCollectionSelect.value = uiState.activeFilter;
      }
    }
  }

  function createFilterRow(id, label, count) {
    const li = document.createElement("li");
    li.className = `collection-item${uiState.activeFilter === id ? " is-active" : ""}`;

    const row = document.createElement("div");
    row.className = "collection-row";

    const filterBtn = document.createElement("button");
    filterBtn.type = "button";
    filterBtn.className = "collection-filter-btn";
    filterBtn.setAttribute("aria-pressed", String(uiState.activeFilter === id));

    const nameSpan = document.createElement("span");
    nameSpan.className = "collection-name-text";
    nameSpan.textContent = label;

    const countSpan = document.createElement("span");
    countSpan.className = "count-badge";
    countSpan.textContent = String(count);

    filterBtn.append(nameSpan, countSpan);
    filterBtn.addEventListener("click", () => {
      uiState.activeFilter = id;
      uiState.renamingCollectionId = null;
      renderAll();
    });

    row.appendChild(filterBtn);
    li.appendChild(row);
    return li;
  }

  function renderCollections() {
    els.collectionList.innerHTML = "";

    // Built-in filter rows
    els.collectionList.appendChild(
      createFilterRow("all", "All Links", getCollectionLinkCount("all"))
    );
    els.collectionList.appendChild(
      createFilterRow("uncategorized", "Uncategorized", getCollectionLinkCount("uncategorized"))
    );

    for (const collection of state.collections) {
      if (uiState.renamingCollectionId === collection.id) {
        const li = document.createElement("li");
        li.className = "collection-item is-active";

        const form = document.createElement("form");
        form.className = "collection-rename-form";
        form.noValidate = true;

        const label = document.createElement("label");
        label.className = "sr-only";
        label.htmlFor = `rename-input-${collection.id}`;
        label.textContent = `Rename collection ${collection.name}`;

        const input = document.createElement("input");
        input.id = `rename-input-${collection.id}`;
        input.type = "text";
        input.maxLength = 60;
        input.value = collection.name;

        const errorP = document.createElement("p");
        errorP.id = `rename-error-${collection.id}`;
        errorP.className = "field-error";
        errorP.setAttribute("role", "alert");
        errorP.hidden = true;

        const controls = document.createElement("div");
        controls.className = "collection-rename-controls";

        const saveBtn = document.createElement("button");
        saveBtn.type = "submit";
        saveBtn.className = "btn btn-primary btn-sm";
        saveBtn.textContent = "Save";

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "btn btn-secondary btn-sm";
        cancelBtn.textContent = "Cancel";
        cancelBtn.addEventListener("click", () => {
          uiState.renamingCollectionId = null;
          renderCollections();
        });

        input.addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            uiState.renamingCollectionId = null;
            renderCollections();
          }
        });

        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          saveBtn.disabled = true;
          saveBtn.textContent = "Saving...";
          setFieldError(input, errorP, "");

          try {
            const res = await postJson("/api/validate-collection", {
              name: input.value,
            });
            if (!res.ok || !res.data.valid) {
              setFieldError(
                input,
                errorP,
                res.data.message || "Enter a valid collection name."
              );
              input.focus();
              return;
            }

            const newName = res.data.normalized.name;
            if (isDuplicateCollectionName(newName, collection.id)) {
              setFieldError(input, errorP, "A collection with this name already exists.");
              input.focus();
              return;
            }

            collection.name = newName;
            uiState.renamingCollectionId = null;
            if (saveState()) {
              renderAll();
              showStatus("success", `Renamed collection to "${newName}".`);
            }
          } catch {
            setFieldError(input, errorP, "Could not reach validation server.");
          } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = "Save";
          }
        });

        controls.append(saveBtn, cancelBtn);
        form.append(label, input, errorP, controls);
        li.appendChild(form);
        els.collectionList.appendChild(li);

        // Focus rename input right after rendering
        queueMicrotask(() => {
          input.focus();
          input.select();
        });
        continue;
      }

      const li = createFilterRow(
        collection.id,
        collection.name,
        getCollectionLinkCount(collection.id)
      );
      const row = li.querySelector(".collection-row");

      const actions = document.createElement("div");
      actions.className = "collection-actions";

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "btn btn-ghost btn-sm";
      renameBtn.textContent = "Rename";
      renameBtn.setAttribute("aria-label", `Rename collection ${collection.name}`);
      renameBtn.addEventListener("click", () => {
        uiState.renamingCollectionId = collection.id;
        renderCollections();
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn-danger-ghost btn-sm";
      deleteBtn.textContent = "Delete";
      deleteBtn.setAttribute("aria-label", `Delete collection ${collection.name}`);
      deleteBtn.addEventListener("click", async () => {
        const count = getCollectionLinkCount(collection.id);
        const detail =
          count > 0
            ? ` Its ${count} ${count === 1 ? "link" : "links"} will be moved to Uncategorized.`
            : "";
        const confirmed = await confirmAction({
          title: "Delete collection",
          message: `Delete collection "${collection.name}"?${detail}`,
          confirmLabel: "Delete collection",
        });
        if (!confirmed) return;

        state.links = state.links.map((link) =>
          link.collectionId === collection.id ? { ...link, collectionId: null } : link
        );
        state.collections = state.collections.filter((c) => c.id !== collection.id);
        if (uiState.activeFilter === collection.id) {
          uiState.activeFilter = "all";
        }
        if (saveState()) {
          renderAll();
          showStatus("success", `Deleted collection "${collection.name}".`);
        }
      });

      actions.append(renameBtn, deleteBtn);
      row.appendChild(actions);
      els.collectionList.appendChild(li);
    }

    els.collectionsEmptyHint.hidden = state.collections.length > 0;
  }

  function renderLinks() {
    const filtered = getFilteredLinks();
    els.linksList.innerHTML = "";

    let filterLabel = "Showing all saved links";
    if (uiState.activeFilter === "uncategorized") {
      filterLabel = "Showing Uncategorized links";
    } else if (uiState.activeFilter !== "all") {
      const col = getCollectionById(uiState.activeFilter);
      filterLabel = col ? `Showing collection: ${col.name}` : "Showing all saved links";
    }
    if (uiState.searchQuery.trim()) {
      filterLabel += ` matching "${uiState.searchQuery.trim()}"`;
    }
    filterLabel += ` (${filtered.length})`;
    els.activeFilterSummary.textContent = filterLabel;

    const hasActiveFilters =
      uiState.activeFilter !== "all" || uiState.searchQuery.trim() !== "";
    els.clearFiltersBtn.hidden = !hasActiveFilters;

    if (state.links.length === 0) {
      els.linksEmptyNone.hidden = false;
      els.linksEmptyFiltered.hidden = true;
      return;
    }

    els.linksEmptyNone.hidden = true;
    if (filtered.length === 0) {
      els.linksEmptyFiltered.hidden = false;
      return;
    }
    els.linksEmptyFiltered.hidden = true;

    for (const link of filtered) {
      const li = document.createElement("li");
      li.className = "link-item";

      const main = document.createElement("div");
      main.className = "link-main";

      const titleRow = document.createElement("div");
      titleRow.className = "link-title-row";

      const titleLink = document.createElement("a");
      titleLink.className = "link-title";
      titleLink.href = link.url;
      titleLink.target = "_blank";
      titleLink.rel = "noopener noreferrer";
      titleLink.textContent = link.title;

      const hostBadge = document.createElement("span");
      hostBadge.className = "host-badge";
      hostBadge.textContent = link.host || new URL(link.url).hostname;

      titleRow.append(titleLink, hostBadge);

      const urlLink = document.createElement("a");
      urlLink.className = "link-url";
      urlLink.href = link.url;
      urlLink.target = "_blank";
      urlLink.rel = "noopener noreferrer";
      urlLink.textContent = link.url;

      main.append(titleRow, urlLink);

      const actions = document.createElement("div");
      actions.className = "link-actions";

      const selectLabel = document.createElement("label");
      selectLabel.className = "sr-only";
      selectLabel.htmlFor = `move-select-${link.id}`;
      selectLabel.textContent = `Collection for ${link.title}`;

      const moveSelect = document.createElement("select");
      moveSelect.id = `move-select-${link.id}`;
      moveSelect.className = "move-select";

      const uncatOption = document.createElement("option");
      uncatOption.value = "";
      uncatOption.textContent = "Uncategorized";
      moveSelect.appendChild(uncatOption);

      for (const col of state.collections) {
        const opt = document.createElement("option");
        opt.value = col.id;
        opt.textContent = col.name;
        moveSelect.appendChild(opt);
      }

      moveSelect.value = link.collectionId || "";
      moveSelect.addEventListener("change", () => {
        const targetId = moveSelect.value || null;
        link.collectionId = targetId;
        const targetName = targetId
          ? getCollectionById(targetId)?.name || "collection"
          : "Uncategorized";
        if (saveState()) {
          renderAll();
          showStatus("success", `Moved "${link.title}" to ${targetName}.`);
        }
      });

      const openBtn = document.createElement("a");
      openBtn.className = "btn btn-secondary btn-sm";
      openBtn.href = link.url;
      openBtn.target = "_blank";
      openBtn.rel = "noopener noreferrer";
      openBtn.textContent = "Open";
      openBtn.setAttribute("aria-label", `Open ${link.title} in a new tab`);

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn-danger-ghost btn-sm";
      deleteBtn.textContent = "Delete";
      deleteBtn.setAttribute("aria-label", `Delete link ${link.title}`);
      deleteBtn.addEventListener("click", async () => {
        const confirmed = await confirmAction({
          title: "Delete link",
          message: `Remove "${link.title}" from your saved links?`,
          confirmLabel: "Delete link",
        });
        if (!confirmed) return;

        state.links = state.links.filter((l) => l.id !== link.id);
        if (saveState()) {
          renderAll();
          showStatus("success", `Deleted "${link.title}".`);
        }
      });

      actions.append(selectLabel, moveSelect, openBtn, deleteBtn);
      li.append(main, actions);
      els.linksList.appendChild(li);
    }
  }

  function restoreSession(session) {
    const validLinks = session.links.filter((item) => isSafeHttpUrl(item.url));
    if (validLinks.length === 0) {
      showStatus("error", `Session "${session.name}" has no valid http/https links to restore.`);
      return;
    }

    let openedCount = 0;
    const blockedLinks = [];

    for (const item of validLinks) {
      // Open without "noopener" in features so browsers return a WindowProxy on success
      // and null when blocked by a popup blocker, then sever window.opener immediately.
      const win = window.open(item.url, "_blank");
      if (!win || win.closed || typeof win.closed === "undefined") {
        blockedLinks.push(item);
      } else {
        try {
          win.opener = null;
        } catch {
          // Ignore cross-origin opener cleanup errors
        }
        openedCount += 1;
      }
    }

    if (blockedLinks.length > 0) {
      const prefix =
        openedCount === 0
          ? `Your browser blocked opening all ${validLinks.length} tab(s) for "${session.name}".`
          : `Opened ${openedCount} of ${validLinks.length} tabs for "${session.name}". Your browser blocked ${blockedLinks.length} popup(s).`;
      showStatus("warning", prefix, blockedLinks);
    } else {
      showStatus(
        "success",
        `Restored ${openedCount} ${openedCount === 1 ? "tab" : "tabs"} from "${session.name}".`
      );
    }
  }

  function renderSessions() {
    els.sessionList.innerHTML = "";
    els.sessionsEmpty.hidden = state.sessions.length > 0;

    for (const session of state.sessions) {
      const li = document.createElement("li");
      li.className = "session-item";

      const top = document.createElement("div");
      top.className = "session-top";

      const info = document.createElement("div");
      const title = document.createElement("p");
      title.className = "session-title";
      title.textContent = session.name;

      const meta = document.createElement("p");
      meta.className = "session-meta";
      const tabWord = session.links.length === 1 ? "tab" : "tabs";
      const timeLabel = formatTimestamp(session.createdAt);
      meta.textContent = `${session.collectionName} · ${session.links.length} ${tabWord}${timeLabel ? ` · ${timeLabel}` : ""}`;

      info.append(title, meta);

      const actions = document.createElement("div");
      actions.className = "session-actions";

      const restoreBtn = document.createElement("button");
      restoreBtn.type = "button";
      restoreBtn.className = "btn btn-primary btn-sm";
      restoreBtn.textContent = "Restore";
      restoreBtn.setAttribute("aria-label", `Restore session ${session.name}`);
      restoreBtn.addEventListener("click", () => restoreSession(session));

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn-danger-ghost btn-sm";
      deleteBtn.textContent = "Delete";
      deleteBtn.setAttribute("aria-label", `Delete session ${session.name}`);
      deleteBtn.addEventListener("click", async () => {
        const confirmed = await confirmAction({
          title: "Delete saved session",
          message: `Delete saved session "${session.name}"? Your saved links will remain intact.`,
          confirmLabel: "Delete session",
        });
        if (!confirmed) return;

        state.sessions = state.sessions.filter((s) => s.id !== session.id);
        if (saveState()) {
          renderAll();
          showStatus("success", `Deleted session "${session.name}".`);
        }
      });

      actions.append(restoreBtn, deleteBtn);
      top.append(info, actions);

      const preview = document.createElement("details");
      preview.className = "session-links-preview";
      const summary = document.createElement("summary");
      summary.textContent = `View ${session.links.length} ${tabWord}`;
      const list = document.createElement("ul");
      for (const item of session.links) {
        if (!isSafeHttpUrl(item.url)) continue;
        const itemLi = document.createElement("li");
        const a = document.createElement("a");
        a.href = item.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = item.title;
        itemLi.appendChild(a);
        list.appendChild(itemLi);
      }
      preview.append(summary, list);

      li.append(top, preview);
      els.sessionList.appendChild(li);
    }
  }

  function renderAll() {
    renderStats();
    renderCollectionSelects();
    renderCollections();
    renderLinks();
    renderSessions();
  }

  // Event Listeners
  els.statusBannerClose.addEventListener("click", hideStatus);

  els.linkForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setFieldError(els.linkTitleInput, els.linkTitleError, "");
    setFieldError(els.linkUrlInput, els.linkUrlError, "");

    const rawTitle = els.linkTitleInput.value;
    const rawUrl = els.linkUrlInput.value;
    const collectionId = els.linkCollectionSelect.value || null;

    els.linkSubmitBtn.disabled = true;
    els.linkSubmitBtn.textContent = "Validating...";
    showStatus("loading", "Validating and normalizing link on the server...");

    try {
      const res = await postJson("/api/validate-link", {
        title: rawTitle,
        url: rawUrl,
      });

      showValidationJson(res.data);

      if (!res.ok || !res.data.valid) {
        const errors = res.data.errors || {};
        setFieldError(els.linkTitleInput, els.linkTitleError, errors.title || "");
        setFieldError(els.linkUrlInput, els.linkUrlError, errors.url || "");
        showStatus("error", res.data.message || "Could not validate link.");

        if (errors.title) {
          els.linkTitleInput.focus();
        } else if (errors.url) {
          els.linkUrlInput.focus();
        }
        return;
      }

      const { title, url, host } = res.data.normalized;
      const newLink = {
        id: generateId("link"),
        title,
        url,
        host,
        collectionId: getCollectionById(collectionId) ? collectionId : null,
        createdAt: new Date().toISOString(),
      };

      state.links.unshift(newLink);
      if (saveState()) {
        els.linkTitleInput.value = "";
        els.linkUrlInput.value = "";
        renderAll();
        showStatus("success", `Saved "${title}" (${url}).`);
        els.linkTitleInput.focus();
      }
    } catch {
      showStatus(
        "error",
        "Could not reach the Flask validation endpoint. Make sure the server is running."
      );
    } finally {
      els.linkSubmitBtn.disabled = false;
      els.linkSubmitBtn.textContent = "Save Link";
    }
  });

  els.collectionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setFieldError(els.collectionNameInput, els.collectionFormError, "");

    els.collectionSubmitBtn.disabled = true;
    els.collectionSubmitBtn.textContent = "Adding...";

    try {
      const res = await postJson("/api/validate-collection", {
        name: els.collectionNameInput.value,
      });

      if (!res.ok || !res.data.valid) {
        setFieldError(
          els.collectionNameInput,
          els.collectionFormError,
          res.data.message || "Enter a valid collection name."
        );
        els.collectionNameInput.focus();
        return;
      }

      const cleanName = res.data.normalized.name;
      if (isDuplicateCollectionName(cleanName)) {
        setFieldError(
          els.collectionNameInput,
          els.collectionFormError,
          "A collection with this name already exists."
        );
        els.collectionNameInput.focus();
        return;
      }

      const newCollection = {
        id: generateId("col"),
        name: cleanName,
        createdAt: new Date().toISOString(),
      };

      state.collections.push(newCollection);
      if (saveState()) {
        els.collectionNameInput.value = "";
        uiState.activeFilter = newCollection.id;
        renderAll();
        showStatus("success", `Created collection "${cleanName}".`);
      }
    } catch {
      setFieldError(
        els.collectionNameInput,
        els.collectionFormError,
        "Could not reach the Flask validation endpoint."
      );
    } finally {
      els.collectionSubmitBtn.disabled = false;
      els.collectionSubmitBtn.textContent = "Add";
    }
  });

  els.sessionForm.addEventListener("submit", (event) => {
    event.preventDefault();
    setFieldError(els.sessionCollectionSelect, els.sessionFormError, "");

    const collectionId = els.sessionCollectionSelect.value;
    const collection = getCollectionById(collectionId);
    if (!collection) {
      setFieldError(
        els.sessionCollectionSelect,
        els.sessionFormError,
        "Create a collection first before saving a session."
      );
      return;
    }

    const collectionLinks = state.links.filter((l) => l.collectionId === collection.id);
    if (collectionLinks.length === 0) {
      setFieldError(
        els.sessionCollectionSelect,
        els.sessionFormError,
        `"${collection.name}" has no links yet. Add at least one link before saving a session.`
      );
      return;
    }

    const customName = els.sessionNameInput.value.trim();
    const tabWord = collectionLinks.length === 1 ? "tab" : "tabs";
    const sessionName = customName || `${collection.name} (${collectionLinks.length} ${tabWord})`;

    const newSession = {
      id: generateId("ses"),
      name: sessionName,
      collectionId: collection.id,
      collectionName: collection.name,
      links: collectionLinks.map((l) => ({ title: l.title, url: l.url })),
      createdAt: new Date().toISOString(),
    };

    state.sessions.unshift(newSession);
    if (saveState()) {
      els.sessionNameInput.value = "";
      renderAll();
      showStatus(
        "success",
        `Saved session "${sessionName}" with ${collectionLinks.length} ${tabWord}.`
      );
    }
  });

  els.searchInput.addEventListener("input", () => {
    uiState.searchQuery = els.searchInput.value;
    renderLinks();
  });

  function resetFilters() {
    uiState.activeFilter = "all";
    uiState.searchQuery = "";
    els.searchInput.value = "";
    renderAll();
  }

  els.clearFiltersBtn.addEventListener("click", resetFilters);
  els.emptyResetFiltersBtn.addEventListener("click", resetFilters);

  renderAll();
})();
